import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { prisma, type DB } from "@/server/db/client";
import {
  verifyAuthToken,
  verifyVendorAuthToken,
  AUTH_REMEMBER_MAX_AGE,
} from "./auth-token";
import { isAuthCookieSecure } from "./auth-cookie";
import { vendorPortalCapabilities } from "@/domains/vendor/shared/vendor-portal-capabilities";

export type SessionScope = "STAFF" | "VENDOR";
export type SessionCookies = {
  get: (name: string) => { value: string } | undefined;
};
type CookieWriter = {
  set: (
    name: string,
    value: string,
    options: {
      path: string;
      httpOnly: boolean;
      sameSite: "lax";
      secure: boolean;
      maxAge: number;
    },
  ) => unknown;
};
export type AuthIdentity = {
  userId: string;
  kind: "legacy" | "device";
  sessionId?: string;
  renewal?: { scope: SessionScope; value: string; expiresAt: Date };
};
export const SESSION_HEADERS = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie",
  "X-Watchshop-Session": "1",
};
export const sessionCookie = (scope: SessionScope) =>
  scope === "STAFF" ? "auth_device" : "vendor_auth_device";
const legacyCookie = (scope: SessionScope) =>
  scope === "STAFF" ? "auth_token" : "vendor_auth_token";
const TOUCH_MS = 5 * 60000;
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const cookieOptions = (maxAge: number) => ({
  path: "/",
  httpOnly: true,
  sameSite: "lax" as const,
  secure: isAuthCookieSecure(),
  maxAge,
});
function parse(value: string | undefined) {
  if (!value || value.length > 150) return null;
  const parts = value.split(".");
  return parts.length === 2 &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
      parts[0],
    ) &&
    /^[A-Za-z0-9_-]{43}$/.test(parts[1])
    ? { id: parts[0], secret: parts[1] }
    : null;
}
function matches(value: string, expected: string) {
  const actual = Buffer.from(hash(value), "hex"),
    stored = Buffer.from(expected, "hex");
  return actual.length === stored.length && timingSafeEqual(actual, stored);
}
export function deviceLabel(agent: string | undefined) {
  if (!agent) return "Thiết bị đã ghi nhớ";
  const ua = agent.slice(0, 512),
    platform = /iPhone|iPad/i.test(ua)
      ? "iPhone/iPad"
      : /Android/i.test(ua)
        ? "Android"
        : /Windows/i.test(ua)
          ? "Windows"
          : /Macintosh|Mac OS/i.test(ua)
            ? "Mac"
            : "Thiết bị";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Firefox|FxiOS/.test(ua)
      ? "Firefox"
      : /Chrome|CriOS/.test(ua)
        ? "Chrome"
        : /Safari/.test(ua)
          ? "Safari"
          : "Trình duyệt";
  return `${browser} · ${platform}`;
}
export async function issueDeviceSession(
  user: { id: string; passwordHash: string | null },
  scope: SessionScope,
  agent?: string,
  db: DB = prisma,
  now = new Date(),
) {
  if (!user.passwordHash) throw new Error("Không thể ghi nhớ thiết bị.");
  const id = randomUUID(),
    secret = randomBytes(32).toString("base64url"),
    expiresAt = new Date(now.getTime() + AUTH_REMEMBER_MAX_AGE * 1000);
  await db.authDeviceSession.create({
    data: {
      id,
      userId: user.id,
      scope,
      secretHash: hash(secret),
      credentialStamp: hash(user.passwordHash),
      label: deviceLabel(agent),
      createdAt: now,
      lastUsedAt: now,
      expiresAt,
    },
  });
  return { scope, value: `${id}.${secret}`, expiresAt };
}
export function writeDeviceCookie(
  writer: CookieWriter,
  renewal: { scope: SessionScope; value: string; expiresAt: Date },
  now = Date.now(),
) {
  writer.set(
    sessionCookie(renewal.scope),
    renewal.value,
    cookieOptions(
      Math.max(0, Math.floor((renewal.expiresAt.getTime() - now) / 1000)),
    ),
  );
}
export function clearSessionCookies(writer: CookieWriter, scope: SessionScope) {
  for (const name of [sessionCookie(scope), legacyCookie(scope)])
    writer.set(name, "", cookieOptions(0));
}
export async function revokePresentedDevice(
  cookies: SessionCookies,
  scope: SessionScope,
  db: DB = prisma,
  now = new Date(),
) {
  const token = parse(cookies.get(sessionCookie(scope))?.value);
  if (!token) return;
  const row = await db.authDeviceSession.findUnique({
    where: { id: token.id },
  });
  if (row?.scope === scope && matches(token.secret, row.secretHash))
    await db.authDeviceSession.updateMany({
      where: { id: row.id, revokedAt: null },
      data: { revokedAt: now },
    });
}
/** Every remembered request checks live server state, including after cookie expiry/refresh. */
export async function resolveAuthSession(
  cookies: SessionCookies,
  scope: SessionScope,
  {
    touch = false,
    db = prisma,
    now = new Date(),
  }: { touch?: boolean; db?: DB; now?: Date } = {},
): Promise<AuthIdentity | null> {
  const value = cookies.get(sessionCookie(scope))?.value;
  if (value === undefined) {
    const legacy = (
      scope === "STAFF" ? verifyAuthToken : verifyVendorAuthToken
    )(cookies.get(legacyCookie(scope))?.value, now.getTime());
    return legacy ? { userId: legacy.userId, kind: "legacy" } : null;
  }
  const token = parse(value);
  if (!token) return null;
  const query = {
    where: { id: token.id },
    include: {
      user: {
        include: {
          roles: { include: { permissions: true } },
          vendorTechnicalAccount: { include: { vendor: true } },
        },
      },
    },
  } as const;
  let row = await db.authDeviceSession.findUnique(query);
  if (!row || row.scope !== scope || !matches(token.secret, row.secretHash))
    return null;
  const valid = (record: NonNullable<typeof row>) => {
    if (
      record.revokedAt ||
      record.expiresAt <= now ||
      !record.user.isActive ||
      !record.user.passwordHash ||
      !matches(record.user.passwordHash, record.credentialStamp)
    )
      return false;
    if (scope === "STAFF") return !record.user.vendorTechnicalAccount;
    const access = vendorPortalCapabilities(
      record.user.vendorTechnicalAccount,
      record.user.roles,
      record.user.isActive,
    );
    return access.technical || access.reconciliation;
  };
  if (!valid(row)) return null;
  let renewal: AuthIdentity["renewal"];
  if (touch && now.getTime() - row.lastUsedAt.getTime() >= TOUCH_MS) {
    const expiresAt = new Date(now.getTime() + AUTH_REMEMBER_MAX_AGE * 1000);
    const updated = await db.authDeviceSession.updateMany({
      where: {
        id: row.id,
        scope,
        secretHash: row.secretHash,
        revokedAt: null,
        expiresAt: { gt: now },
        lastUsedAt: row.lastUsedAt,
      },
      data: { lastUsedAt: now, expiresAt },
    });
    // A concurrent logout/revoke must win over renewal; a concurrent renewal is harmless.
    row = await db.authDeviceSession.findUnique(query);
    if (!row || !valid(row)) return null;
    if (updated.count || row.expiresAt > expiresAt)
      renewal = { scope, value, expiresAt: row.expiresAt };
  }
  return {
    userId: row.userId,
    kind: "device",
    sessionId: row.id,
    ...(renewal ? { renewal } : {}),
  };
}
export function assertSessionOrigin(request: Request) {
  try {
    const origin = new URL(request.headers.get("origin") || "");
    const allowed = new Set([new URL(request.url).origin]);
    if (process.env.APP_URL) allowed.add(new URL(process.env.APP_URL).origin);
    // Next may expose an internal request URL behind the trusted ingress. The
    // ingress preserves Host; never trust an arbitrary X-Forwarded-Host here.
    const host = request.headers.get("host");
    const sameHost = Boolean(
      host && origin.host.toLowerCase() === host.toLowerCase(),
    );
    if (
      !["http:", "https:"].includes(origin.protocol) ||
      ["cross-site", "same-site"].includes(
        request.headers.get("sec-fetch-site") || "",
      ) ||
      (!allowed.has(origin.origin) && !sameHost)
    )
      throw new Error();
  } catch {
    throw new Error("Nguồn yêu cầu không hợp lệ.");
  }
}
