import { NextResponse } from "next/server";
import { assertVendorMutationOrigin, vendorPortalResponseError } from "@/domains/service/server/vendor-portal/vendor-portal-http";
export async function POST(request: Request) {
  try {
    assertVendorMutationOrigin(request);
    const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set("vendor_auth_token", "", { path: "/", maxAge: 0, httpOnly: true, sameSite: "lax" });
    return response;
  } catch (error) { return vendorPortalResponseError(error); }
}
