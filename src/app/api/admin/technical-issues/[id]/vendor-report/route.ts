import { NextResponse, after } from "next/server";
import { revalidatePath } from "next/cache";
import { requirePermissionApi } from "@/server/auth/requirePermissionApi";
import { getStaffVendorReport, reviewVendorTechnicalReport } from "@/domains/service/server/vendor-portal/vendor-review.service";
import { assertVendorMutationOrigin, vendorPortalResponseError } from "@/domains/service/server/vendor-portal/vendor-portal-http";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermissionApi("SERVICE_UPDATE");
    if (actor instanceof Response) return actor;
    return NextResponse.json(await getStaffVendorReport(actor.id, (await params).id), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return vendorPortalResponseError(error); }
}
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertVendorMutationOrigin(request);
    const actor = await requirePermissionApi("SERVICE_UPDATE");
    if (actor instanceof Response) return actor;
    const result = await reviewVendorTechnicalReport({ actorId: actor.id, actorName: actor.name, issueId: (await params).id, command: await request.json(), deferConsumers: work => after(work) });
    revalidatePath("/vendor/technical"); revalidatePath("/admin/services/technician"); revalidatePath("/admin/services/vendor-reports");
    return NextResponse.json(result);
  } catch (error) { return vendorPortalResponseError(error); }
}
