import { ZodError } from "zod";
import { getVendorReconciliationImage } from "@/domains/contacts/server/vendor-reconciliation-image.service";
import {
  vendorRequestUser,
  vendorPortalResponseError,
} from "@/domains/service/server/vendor-portal/vendor-portal-http";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ kind: string; id: string; itemId: string }> },
) {
  try {
    const user = await vendorRequestUser();
    const bytes = await getVendorReconciliationImage(user.id, await params);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof ZodError) return new Response(null, { status: 404 });
    return vendorPortalResponseError(error);
  }
}
