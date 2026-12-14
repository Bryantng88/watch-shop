import { NextRequest, NextResponse } from "next/server";
import { PERMISSIONS } from "@/constants/permissions";
import { requirePermissionApi } from "@/server/auth/requirePermissionApi";
import { rembgAvailable, RembgUnavailableError } from "@/domains/watch/server/rembg-trial";
import { processWatchCoverWithRembgApplication } from "@/domains/watch/application/process-watch-cover-with-rembg.application";
import { parseCoverImageAdjustment } from "@/domains/watch/shared/parse-cover-image-adjustment";
export const maxDuration = 120;
export async function GET() {
  const auth = await requirePermissionApi(PERMISSIONS.PRODUCT_UPDATE);
  if (auth instanceof Response) return auth;
  return NextResponse.json({ rembg: rembgAvailable() }, { headers: { "Cache-Control": "no-store" } });
}
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requirePermissionApi(PERMISSIONS.PRODUCT_UPDATE);
  if (auth instanceof Response) return auth;
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    if (typeof body?.storageKey !== "string" || !body.storageKey.trim()) return NextResponse.json({ error: "Chọn ảnh trước khi xóa phông." }, { status: 400 });
    const data = await processWatchCoverWithRembgApplication({ productId: id, storageKey: body.storageKey, adjustment: parseCoverImageAdjustment(body.adjustment) });
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Không thể xóa phông. Vui lòng thử lại." }, { status: error instanceof RembgUnavailableError ? 503 : 502 });
  }
}
