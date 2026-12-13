import { NextResponse } from "next/server";
import { ZodError } from "zod";
import {
  vendorRequestUser,
  vendorPortalResponseError,
} from "@/domains/service/server/vendor-portal/vendor-portal-http";
import { getVendorReconciliation } from "@/domains/contacts/server/vendor-reconciliation.service";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const user = await vendorRequestUser();
    return NextResponse.json(
      await getVendorReconciliation(user.id, new URL(request.url).searchParams),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof ZodError)
      return NextResponse.json(
        { message: "Bộ lọc không hợp lệ." },
        { status: 400 },
      );
    return vendorPortalResponseError(error);
  }
}
