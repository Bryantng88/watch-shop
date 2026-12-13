import { isContinuousWork } from "../shared/continuous-work";
import { GoogleCalendarConnectionError, calendarRefreshFailure } from "./google-calendar-error";
import {personalEventTiming} from "../shared/personal-event";
import { googleCalendarReadiness, requireGoogleCalendarRedirectUri } from "./google-calendar-config";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "@/server/db/client";
import { decryptCalendarToken, encryptCalendarToken } from "./google-calendar-crypto";
import { personalWorkEditAccessWhere } from "./personal-work-access";
import { validateGoogleEventEdit, type GoogleEventEditInput } from "../shared/google-event-edit";
import type { PersonalCalendarEvent } from "../shared/personal-work.types";
import { scheduleDayCount } from "../shared/personal-work-schedule";
import { googleTaskEventId, writeGoogleTaskEvent, googleTaskScheduleHash, shouldImportGoogleTaskSchedule } from "./google-task-event";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_CALENDAR_API = "https://www.googleapis.com/calendar/v3";
const GOOGLE_CALENDAR_EVENT_SCOPE = "https://www.googleapis.com/auth/calendar.events";

type GoogleCalendarEvent = {
  id?: string;
  etag?: string;
  locked?: boolean;
  eventType?: string;
  organizer?: { self?: boolean };
  guestsCanModify?: boolean;
  recurringEventId?: string;
  extendedProperties?: { private?: Record<string, string> };
  summary?: string;
  description?: string;
  htmlLink?: string;
  location?: string;
  status?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
};

function bangkokDateKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function addCalendarDays(dateKey: string, days: number) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function calendarDayCount(startDate: string, exclusiveEndDate?: string) {
  if (!exclusiveEndDate) return 1;
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${exclusiveEndDate}T00:00:00Z`);
  return Math.max(1, Math.min(365, Math.round((end - start) / 86_400_000)));
}

function calendarDateToStoredDate(dateKey: string) {
  return new Date(`${dateKey}T00:00:00+07:00`);
}

async function googleApiError(response: Response, operation: string) {
  let message = `${operation} failed (${response.status})`;
  try {
    const body = await response.json() as {
      error?: { message?: string; errors?: Array<{ reason?: string }> };
    };
    const reason = body.error?.errors?.find((item) => item.reason)?.reason;
    const detail = body.error?.message?.trim();
    if (detail) message = `${operation} failed (${response.status}): ${detail}`;
    if (reason && !message.includes(reason)) message += ` [${reason}]`;
  } catch {
    // Google may return an empty/non-JSON response. Keep the status-only error.
  }
  return new Error(message);
}

function config() {
  return {
    clientId: process.env.GOOGLE_CALENDAR_CLIENT_ID?.trim() || "",
    clientSecret: process.env.GOOGLE_CALENDAR_CLIENT_SECRET?.trim() || "",
    appUrl: (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, ""),
    stateSecret: process.env.AUTH_SECRET || "watch-shop-local-calendar-state",
  };
}

export function isGoogleCalendarConfigured() {
  return googleCalendarReadiness().ready;
}

export function createGoogleCalendarState(userId: string) {
  const expiresAt = Math.floor(Date.now() / 1000) + 10 * 60;
  const payload = `${userId}.${expiresAt}`;
  const signature = createHmac("sha256", config().stateSecret).update(payload).digest("base64url");
  return Buffer.from(`${payload}.${signature}`).toString("base64url");
}

export function verifyGoogleCalendarState(state: string) {
  const decoded = Buffer.from(state, "base64url").toString("utf8");
  const [userId, expiresText, signature] = decoded.split(".");
  const expiresAt = Number(expiresText);
  if (!userId || !signature || !Number.isSafeInteger(expiresAt) || expiresAt < Date.now() / 1000) return null;
  const expected = createHmac("sha256", config().stateSecret).update(`${userId}.${expiresText}`).digest("base64url");
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length || !timingSafeEqual(actualBuffer, expectedBuffer)) return null;
  return userId;
}

export function googleCalendarAuthorizationUrl(userId: string) {
  const value = config();
  if (!value.clientId) throw new Error("Google Calendar OAuth chưa được cấu hình");
  const url = new URL(GOOGLE_AUTH_URL);
  url.searchParams.set("client_id", value.clientId);
  url.searchParams.set("redirect_uri", requireGoogleCalendarRedirectUri());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("scope", `openid email ${GOOGLE_CALENDAR_EVENT_SCOPE}`);
  url.searchParams.set("state", createGoogleCalendarState(userId));
  return url.toString();
}

export async function exchangeGoogleCalendarCode(userId: string, code: string) {
  const value = config();
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: value.clientId,
      client_secret: value.clientSecret,
      redirect_uri: requireGoogleCalendarRedirectUri(),
      grant_type: "authorization_code",
    }),
    cache: "no-store",
  });
  if (!response.ok) {
    const failure = await response.json().catch(() => null) as { error?: string; error_description?: string } | null;
    const detail = [failure?.error, failure?.error_description].filter(Boolean).join(": ");
    throw new Error(`Google OAuth token exchange failed (${response.status})${detail ? `: ${detail}` : ""}`);
  }
  const token = await response.json() as { access_token: string; refresh_token?: string; expires_in?: number; scope?: string; id_token?: string };
  const grantedScopes = new Set((token.scope || "").split(/\s+/).filter(Boolean));
  if (!grantedScopes.has(GOOGLE_CALENDAR_EVENT_SCOPE)) {
    throw new Error("Google Calendar chưa cấp quyền quản lý sự kiện; vui lòng kiểm tra Data Access và kết nối lại");
  }
  let email: string | null = null;
  if (token.id_token) {
    try { email = JSON.parse(Buffer.from(token.id_token.split(".")[1], "base64url").toString("utf8")).email ?? null; } catch { email = null; }
  }
  await prisma.googleCalendarConnection.upsert({
    where: { userId },
    update: {
      googleAccountEmail: email,
      accessTokenCipher: encryptCalendarToken(token.access_token),
      ...(token.refresh_token ? { refreshTokenCipher: encryptCalendarToken(token.refresh_token) } : {}),
      tokenExpiresAt: token.expires_in ? new Date(Date.now() + token.expires_in * 1000) : null,
      scope: token.scope || null,
      connectedAt: new Date(),
    },
    create: {
      userId,
      googleAccountEmail: email,
      accessTokenCipher: encryptCalendarToken(token.access_token),
      refreshTokenCipher: token.refresh_token ? encryptCalendarToken(token.refresh_token) : null,
      tokenExpiresAt: token.expires_in ? new Date(Date.now() + token.expires_in * 1000) : null,
      scope: token.scope || null,
    },
  });
}

function readConnectionToken(cipher: string) {
  try { return decryptCalendarToken(cipher); }
  catch { throw new GoogleCalendarConnectionError("RECONNECT_REQUIRED"); }
}

async function accessToken(userId: string, forceRefresh = false) {
  const connection = await prisma.googleCalendarConnection.findUnique({ where: { userId } });
  if (!connection) throw new GoogleCalendarConnectionError("RECONNECT_REQUIRED");
  if (!forceRefresh && (!connection.tokenExpiresAt || connection.tokenExpiresAt.getTime() > Date.now() + 60_000)) {
    return { connection, token: readConnectionToken(connection.accessTokenCipher) };
  }
  if (!connection.refreshTokenCipher) throw new GoogleCalendarConnectionError("RECONNECT_REQUIRED");
  const value = config();
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: value.clientId,
      client_secret: value.clientSecret,
      refresh_token: readConnectionToken(connection.refreshTokenCipher),
      grant_type: "refresh_token",
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw await calendarRefreshFailure(response);
  const refreshed = await response.json() as { access_token: string; expires_in?: number };
  const next = await prisma.googleCalendarConnection.update({
    where: { id: connection.id },
    data: {
      accessTokenCipher: encryptCalendarToken(refreshed.access_token),
      tokenExpiresAt: refreshed.expires_in ? new Date(Date.now() + refreshed.expires_in * 1000) : null,
    },
  });
  return { connection: next, token: refreshed.access_token };
}

async function fetchGoogleWithTokenRetry(
  userId: string,
  input: string | URL,
  init: RequestInit = {},
) {
  let auth = await accessToken(userId);
  const request = (token: string) => fetch(input, {
    ...init,
    headers: { ...init.headers, authorization: `Bearer ${token}` },
  });
  let response = await request(auth.token);
  if (response.status === 401 && auth.connection.refreshTokenCipher) {
    auth = await accessToken(userId, true);
    response = await request(auth.token);
  }
  if (response.status === 401) throw new GoogleCalendarConnectionError("RECONNECT_REQUIRED", 401);
  return { auth, response };
}

export async function syncPersonalTaskToGoogle(userId: string, taskItemId: string) {
  const item = await prisma.taskItem.findFirst({
    where: {
      id: taskItemId,
      ...personalWorkEditAccessWhere(userId),
    },
    include: { task: { select: { id: true, title: true } } },
  });
  if (!item) throw new Error("Không tìm thấy công việc cá nhân");
  if(item.status==="CANCELLED")throw Error("Công việc đã hủy không đồng bộ thành sự kiện Google.");
  if(isContinuousWork(item.workTypeId))throw Error("Việc duy trì không đồng bộ thành sự kiện Google.");
  const auth = await accessToken(userId);
  // Reserve the link under the same parent lock used by merge, before writing Google.
  // A concurrent merge either sees this reservation and refuses, or wins and blocks sync.
  const existing = await prisma.$transaction(async tx=>{
    await tx.$queryRaw`SELECT "id" FROM "TaskItem" WHERE "id"=${taskItemId} FOR UPDATE`;
    if(!await tx.taskItem.findFirst({where:{id:taskItemId,status:{not:"CANCELLED"},...personalWorkEditAccessWhere(userId)},select:{id:true}}))throw new Error("Công việc đã thay đổi hoặc đã gộp; hãy tải lại.");
    return tx.personalTaskCalendarLink.upsert({where:{userId_taskItemId:{userId,taskItemId}},update:{},create:{userId,taskItemId,connectionId:auth.connection.id,calendarId:auth.connection.calendarId,eventId:googleTaskEventId(userId,taskItemId,auth.connection.calendarId),syncHash:"RESERVATION"}});
  });
  const startDate = bangkokDateKey(item.dueAt || new Date());
  const estimatedDays = Math.max(1, Math.min(365, item.estimatedDays || 1));
  const endDate = addCalendarDays(startDate, estimatedDays);
  const timing=personalEventTiming(item);
  const start = timing.timed && item.dueAt ? { dateTime: item.dueAt.toISOString(), timeZone: "Asia/Bangkok" } : { date: startDate };
  const end = timing.end ? { dateTime: timing.end.toISOString(), timeZone: "Asia/Bangkok" } : { date: endDate };
  const payload = {
    summary: item.title,
    description: item.note || "Đồng bộ từ Watch Shop Admin",
    start,
    end,
    status: "confirmed",
    extendedProperties: { private: { watchShopTaskItemId: item.id, source: "WATCH_SHOP_PERSONAL_WORK", pointInTime:timing.point?"1":"0", estimatedDays: String(estimatedDays), watchShopTaskVersion: item.updatedAt.toISOString(), watchShopScheduleHash: googleTaskScheduleHash({ start, end }) } },
  };
  const syncHash = createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  if (existing?.syncHash === syncHash) return existing;
  const endpoint = `${GOOGLE_CALENDAR_API}/calendars/${encodeURIComponent(auth.connection.calendarId)}/events`;
  const response = await writeGoogleTaskEvent({
    existingId: existing.syncHash === "RESERVATION" ? undefined : existing.eventId,
    stableId: googleTaskEventId(userId, item.id, auth.connection.calendarId),
    taskItemId: item.id,
    payload,
    request: async (suffix, init) => (await fetchGoogleWithTokenRetry(userId, endpoint + suffix, {
      ...init,
      signal: AbortSignal.timeout(15000),
      headers: { "content-type": "application/json" },
      cache: "no-store",
    })).response,
  });
  if (!response.ok) throw await googleApiError(response, "Google Calendar sync");
  const event = await response.json() as { id: string; htmlLink?: string };
  const link = await prisma.$transaction(async tx=>{
    await tx.$queryRaw`SELECT "id" FROM "TaskItem" WHERE "id"=${taskItemId} FOR UPDATE`;
    const current=await tx.taskItem.findUniqueOrThrow({where:{id:taskItemId},select:{status:true}});
    const finalHash=current.status==="CANCELLED"?"CANCELLED_PENDING_DELETE":syncHash;
    return tx.personalTaskCalendarLink.upsert({
    where: { userId_taskItemId: { userId, taskItemId } },
    update: { eventId: event.id, eventHtmlLink: event.htmlLink || null, lastSyncedAt: new Date(), syncHash:finalHash },
    create: { userId, taskItemId, connectionId: auth.connection.id, calendarId: auth.connection.calendarId, eventId: event.id, eventHtmlLink: event.htmlLink || null, syncHash:finalHash },
  });
  });
  if(link.syncHash==="CANCELLED_PENDING_DELETE"){await deletePersonalTaskFromGoogle(userId,taskItemId);throw Error("Công việc đã hủy trong lúc đồng bộ lịch.");}
  await prisma.googleCalendarConnection.update({ where: { id: auth.connection.id }, data: { lastSyncedAt: new Date() } });
  return link;
}

export async function syncPersonalTaskToGoogleIfLinked(userId: string, taskItemId: string) {
  const link = await prisma.personalTaskCalendarLink.findUnique({
    where: { userId_taskItemId: { userId, taskItemId } },
    select: { id: true },
  });
  if (!link) return false;
  await syncPersonalTaskToGoogle(userId, taskItemId);
  return true;
}

export async function deletePersonalTaskFromGoogle(userId: string, taskItemId: string) {
  const link = await prisma.personalTaskCalendarLink.findUnique({
    where: { userId_taskItemId: { userId, taskItemId } },
  });
  if (!link) return;
  const auth = await accessToken(userId);
  const endpoint = `${GOOGLE_CALENDAR_API}/calendars/${encodeURIComponent(link.calendarId)}/events/${encodeURIComponent(link.eventId)}`;
  const { response } = await fetchGoogleWithTokenRetry(userId, endpoint, { method: "DELETE", cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (!response.ok && response.status !== 404 && response.status !== 410) {
    throw await googleApiError(response, "Google Calendar delete");
  }
  await prisma.personalTaskCalendarLink.delete({ where: { id: link.id } });
  await prisma.googleCalendarConnection.update({ where: { id: auth.connection.id }, data: { lastSyncedAt: new Date() } });
}

export async function listPersonalGoogleCalendarEvents(userId: string) {
  const syncStartedAt = new Date();
  let auth = await accessToken(userId);
  const cancelledLinks=await prisma.personalTaskCalendarLink.findMany({where:{userId,syncHash:"CANCELLED_PENDING_DELETE",taskItem:{status:"CANCELLED"}},select:{taskItemId:true},take:5});
  for(const link of cancelledLinks){try{await deletePersonalTaskFromGoogle(userId,link.taskItemId);}catch{break; /* Keep the marker and retry after reconnect. */}}

  const from = new Date();
  from.setFullYear(from.getFullYear() - 1);
  from.setHours(0, 0, 0, 0);
  const to = new Date();
  to.setFullYear(to.getFullYear() + 1);
  to.setHours(23, 59, 59, 999);

  const events: GoogleCalendarEvent[] = [];
  let pageToken: string | undefined;
  do {
    const url = new URL(`${GOOGLE_CALENDAR_API}/calendars/${encodeURIComponent(auth.connection.calendarId)}/events`);
    url.searchParams.set("singleEvents", "true");
    url.searchParams.set("orderBy", "startTime");
    url.searchParams.set("showDeleted", "false");
    url.searchParams.set("maxResults", "250");
    url.searchParams.set("timeMin", from.toISOString());
    url.searchParams.set("timeMax", to.toISOString());
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const result = await fetchGoogleWithTokenRetry(userId, url, {
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    const response = result.response;
    auth = result.auth;
    if (!response.ok) throw await googleApiError(response, "Google Calendar load");
    const body = await response.json() as { items?: GoogleCalendarEvent[]; nextPageToken?: string };
    events.push(...(body.items || []));
    pageToken = body.nextPageToken;
  } while (pageToken && events.length < 2_000);

  const visibleEvents = events.filter((event) => event.id && event.status !== "cancelled" && (event.start?.dateTime || event.start?.date));
  const eventIds = visibleEvents.map((event) => event.id!);
  const links = eventIds.length
    ? await prisma.personalTaskCalendarLink.findMany({
        where: {
          userId,
          calendarId: auth.connection.calendarId,
          eventId: { in: eventIds },
          // Defend legacy links as well as the action boundary: importing a
          // Google date is a task edit, not a view operation.
          taskItem: personalWorkEditAccessWhere(userId),
        },
        select: { eventId: true, taskItemId: true,taskItem:{select:{workTypeId:true,updatedAt:true}} },
      })
    : [];
  const linkMap = new Map(links.map((link) => [link.eventId, link.taskItemId]));
  const linkedEvents = visibleEvents.filter(event => {
    const link = links.find(row => row.eventId === event.id);
    return link && shouldImportGoogleTaskSchedule(event, link.taskItem.updatedAt);
  });
  if (linkedEvents.length) {
    await prisma.$transaction(linkedEvents.map((event) => {
      const startDate = event.start?.date || bangkokDateKey(new Date(event.start!.dateTime!));
      const dueAt = event.start?.dateTime ? new Date(event.start.dateTime) : calendarDateToStoredDate(startDate);
      const point=event.extendedProperties?.private?.pointInTime==="1"&&!!event.start?.dateTime&&!!event.end?.dateTime&&Date.parse(event.end.dateTime)-Date.parse(event.start.dateTime)===60000;
      const scheduledEndAt = event.start?.dateTime&&!point
        ? new Date(event.end?.dateTime || new Date(dueAt.getTime() + 3600000).toISOString()) : null;
      const estimatedDays = event.start?.date
        ? calendarDayCount(startDate, event.end?.date)
        : scheduledEndAt ? scheduleDayCount(dueAt, scheduledEndAt) : 1;
      return prisma.taskItem.updateMany({
        where: {
          id: linkMap.get(event.id!)!,
          checklists:{none:{}},
          status: { not: "CANCELLED" },
          updatedAt: {
            lte: syncStartedAt,
            ...(event.extendedProperties?.private?.watchShopTaskVersion
              ? { equals: new Date(event.extendedProperties.private.watchShopTaskVersion) } : {}),
          },
          AND: [personalWorkEditAccessWhere(userId), { OR: [{ dueAt: { not: dueAt } }, { dueAt: null }, { estimatedDays: { not: estimatedDays } }, { scheduledEndAt: { not: scheduledEndAt } }, ...(scheduledEndAt ? [{ scheduledEndAt: null }] : [])] }],
        },
        data: { dueAt, scheduledEndAt, estimatedDays },
      });
    }));
  }
  await prisma.googleCalendarConnection.update({ where: { id: auth.connection.id }, data: { lastSyncedAt: new Date() } });
  return visibleEvents.map(event => calendarEventDto(event, linkMap.get(event.id!) || null));
}

function canEditGoogleEvent(event: GoogleCalendarEvent) {
  return event.status !== "cancelled" && !event.locked && (!event.eventType || event.eventType === "default") &&
    (event.organizer?.self === true || event.guestsCanModify === true);
}

function calendarEventDto(event: GoogleCalendarEvent, linkedTaskItemId: string | null = null): PersonalCalendarEvent {
  return {
    id: event.id!, etag: event.etag,
    canEdit: !linkedTaskItemId && !event.extendedProperties?.private?.watchShopTaskItemId && canEditGoogleEvent(event),
    recurring: Boolean(event.recurringEventId),
    title: event.summary?.trim() || "(Không có tiêu đề)",
    description: event.description || null,
    startAt: event.start?.dateTime || event.start?.date || "",
    endAt: event.end?.dateTime || event.end?.date || null,
    allDay: Boolean(event.start?.date && !event.start?.dateTime),
    htmlLink: event.htmlLink || null,
    location: event.location || null,
    linkedTaskItemId,
  };
}

export async function updatePersonalGoogleCalendarEvent(userId: string, input: GoogleEventEditInput) {
  const payload = validateGoogleEventEdit(input);
  const auth = await accessToken(userId);
  // Resolve the calendar exclusively from the authenticated user's connection.
  const endpoint = `${GOOGLE_CALENDAR_API}/calendars/${encodeURIComponent(auth.connection.calendarId)}/events/${encodeURIComponent(input.id)}`;
  const link = await prisma.personalTaskCalendarLink.findFirst({
    where: { userId, calendarId: auth.connection.calendarId, eventId: input.id }, select: { id: true },
  });
  if (link) throw new Error("Hãy chỉnh sửa sự kiện này trong công việc đã liên kết");
  const currentResponse = await fetchGoogleWithTokenRetry(userId, endpoint, { cache: "no-store", signal: AbortSignal.timeout(10000) });
  if (currentResponse.response.status === 404 || currentResponse.response.status === 410) throw new Error("Sự kiện không còn tồn tại. Vui lòng tải lại lịch");
  if (!currentResponse.response.ok) throw await googleApiError(currentResponse.response, "Google Calendar load");
  const current = await currentResponse.response.json() as GoogleCalendarEvent;
  if (!canEditGoogleEvent(current) || current.extendedProperties?.private?.watchShopTaskItemId) throw new Error("Bạn không có quyền chỉnh sửa sự kiện này tại đây");
  if (!current.etag || current.etag !== input.etag) throw new Error("Sự kiện đã thay đổi trên Google. Hãy tải lại lịch trước khi sửa");
  const { response } = await fetchGoogleWithTokenRetry(userId, endpoint, {
    method: "PATCH", headers: { "content-type": "application/json", "If-Match": current.etag },
    body: JSON.stringify(payload), cache: "no-store", signal: AbortSignal.timeout(10000),
  });
  if (response.status === 412) throw new Error("Sự kiện vừa được thay đổi. Hãy tải lại lịch trước khi sửa");
  if (response.status === 403) throw new Error("Google không cho phép chỉnh sửa sự kiện này");
  if (!response.ok) throw await googleApiError(response, "Google Calendar update");
  return calendarEventDto(await response.json() as GoogleCalendarEvent);
}
