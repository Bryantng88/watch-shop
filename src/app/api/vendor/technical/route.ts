import { NextResponse } from "next/server";
import { getVendorTechnicalPage } from "@/domains/service/server/vendor-portal/vendor-technical.query";
import { vendorRequestUser, vendorPortalResponseError } from "@/domains/service/server/vendor-portal/vendor-portal-http";

export async function GET(request: Request) {
  try {
    const user = await vendorRequestUser();
    return NextResponse.json(await getVendorTechnicalPage(user.id, new URL(request.url).searchParams), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return vendorPortalResponseError(error); }
}
