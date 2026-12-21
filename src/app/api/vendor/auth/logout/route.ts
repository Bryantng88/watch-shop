import {cookies} from "next/headers";
import {revokePresentedDevice,clearSessionCookies} from "@/server/auth/device-session";
import { NextResponse } from "next/server";
import { assertVendorMutationOrigin, vendorPortalResponseError } from "@/domains/service/server/vendor-portal/vendor-portal-http";
export async function POST(request: Request) {
  try {
    assertVendorMutationOrigin(request);
    await revokePresentedDevice(await cookies(),"VENDOR");
    const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    clearSessionCookies(response.cookies,"VENDOR");
    return response;
  } catch (error) { return vendorPortalResponseError(error); }
}
