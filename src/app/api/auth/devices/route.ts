import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/server/db/client";
import { getCurrentUser } from "@/server/auth/getCurrentUser";
import {
  resolveAuthSession,
  clearSessionCookies,
  assertSessionOrigin,
  SESSION_HEADERS,
} from "@/server/auth/device-session";
export const runtime = "nodejs";
export async function GET() {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json(
      { error: "Phiên đăng nhập đã hết hạn." },
      { status: 401, headers: SESSION_HEADERS },
    );
  const current = await resolveAuthSession(await cookies(), "STAFF");
  const rows = await prisma.authDeviceSession.findMany({
    where: {
      userId: user.id,
      scope: "STAFF",
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { lastUsedAt: "desc" },
    take: 50,
    select: {
      id: true,
      label: true,
      createdAt: true,
      lastUsedAt: true,
      expiresAt: true,
    },
  });
  return NextResponse.json(
    {
      devices: rows.map((row) => ({
        ...row,
        current: row.id === current?.sessionId,
      })),
    },
    { headers: SESSION_HEADERS },
  );
}
export async function POST(request: Request) {
  try {
    assertSessionOrigin(request);
  } catch {
    return NextResponse.json(
      { error: "Nguồn yêu cầu không hợp lệ." },
      { status: 403, headers: SESSION_HEADERS },
    );
  }
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json(
      { error: "Phiên đăng nhập đã hết hạn." },
      { status: 401, headers: SESSION_HEADERS },
    );
  if (Number(request.headers.get("content-length") || 0) > 1024)
    return NextResponse.json(
      { error: "Dữ liệu quá lớn." },
      { status: 413, headers: SESSION_HEADERS },
    );
  const reader = request.body?.getReader();
  let body = "",
    size = 0;
  if (reader) {
    const decoder = new TextDecoder();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 1024) {
          await reader.cancel();
          return NextResponse.json(
            { error: "Dữ liệu quá lớn." },
            { status: 413, headers: SESSION_HEADERS },
          );
        }
        body += decoder.decode(value, { stream: true });
      }
      body += decoder.decode();
    } catch {
      return NextResponse.json(
        { error: "Dữ liệu không hợp lệ." },
        { status: 400, headers: SESSION_HEADERS },
      );
    } finally {
      reader.releaseLock();
    }
  }
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    json = null;
  }
  const input = z.object({ id: z.string().uuid() }).strict().safeParse(json);
  if (!input.success)
    return NextResponse.json(
      { error: "Thiết bị không hợp lệ." },
      { status: 400, headers: SESSION_HEADERS },
    );
  const jar = await cookies(),
    identity = await resolveAuthSession(jar, "STAFF"),
    current = identity?.sessionId === input.data.id;
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.authDeviceSession.updateMany({
      where: { id: input.data.id, userId: user.id, scope: "STAFF" },
      data: { revokedAt: new Date() },
    });
    const endpoint = jar.get("ben_push_endpoint")?.value;
    if (current && updated.count && endpoint)
      await tx.benPushSubscription.deleteMany({
        where: { userId: user.id, endpoint },
      });
    return updated.count;
  });
  if (!result)
    return NextResponse.json(
      { error: "Không tìm thấy thiết bị." },
      { status: 404, headers: SESSION_HEADERS },
    );
  const response = NextResponse.json(
    { ok: true, current },
    { headers: SESSION_HEADERS },
  );
  if (current) {
    clearSessionCookies(response.cookies, "STAFF");
    response.cookies.set("ben_push_endpoint", "", { path: "/", maxAge: 0 });
  }
  return response;
}
