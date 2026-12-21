import { findUserById } from "@/app/(admin)/admin/auth/_server/auth.repo";
import { vendorPortalCapabilities } from "@/domains/vendor/shared/vendor-portal-capabilities";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  resolveAuthSession,
  assertSessionOrigin,
  writeDeviceCookie,
  SESSION_HEADERS,
  type SessionScope,
} from "./device-session";
export async function refreshDeviceSession(
  request: Request,
  scope: SessionScope,
) {
  try {
    assertSessionOrigin(request);
  } catch {
    return NextResponse.json(
      { error: "Nguồn yêu cầu không hợp lệ." },
      { status: 403, headers: SESSION_HEADERS },
    );
  }
  const identity = await resolveAuthSession(await cookies(), scope, {
    touch: true,
  });
  let valid = Boolean(identity);
  if (identity?.kind === "legacy") {
    const user = await findUserById(identity.userId);
    const access = vendorPortalCapabilities(
      user?.vendorTechnicalAccount,
      user?.roles ?? [],
      user?.isActive ?? false,
    );
    valid = Boolean(
      user?.isActive &&
        (scope === "STAFF"
          ? !user.vendorTechnicalAccount
          : access.technical || access.reconciliation),
    );
  }
  if (!identity || !valid)
    return NextResponse.json(
      { authenticated: false },
      { status: 401, headers: SESSION_HEADERS },
    );
  const response = NextResponse.json(
    { authenticated: true, remembered: identity.kind === "device" },
    { headers: SESSION_HEADERS },
  );
  if (identity.renewal) writeDeviceCookie(response.cookies, identity.renewal);
  return response;
}
