import { after } from "next/server";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { updateVendorTechnicalReport } from "@/domains/service/server/vendor-portal/vendor-technical.service";
import { vendorRequestUser, assertVendorMutationOrigin, vendorPortalResponseError } from "@/domains/service/server/vendor-portal/vendor-portal-http";
import { VendorPortalError } from "@/domains/service/server/vendor-portal/vendor-portal-access";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertVendorMutationOrigin(request);
    const user = await vendorRequestUser();
    const { id } = await params;
    if (!id || id.length > 100) throw new VendorPortalError("Không tìm thấy phiếu được giao.", 404);
    const result = await updateVendorTechnicalReport({ userId: user.id, issueId: id, command: await request.json(), deferConsumers: work => after(work) });
    revalidatePath("/vendor/technical");
    revalidatePath("/admin/services/technician");
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return vendorPortalResponseError(error); }
}
