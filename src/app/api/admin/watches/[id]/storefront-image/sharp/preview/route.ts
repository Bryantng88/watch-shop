import { NextRequest, NextResponse } from "next/server";

import { PERMISSIONS } from "@/constants/permissions";
import { previewWatchCoverWithSharpApplication } from "@/domains/watch/application";
import { parseCoverImageAdjustment } from "@/domains/watch/shared/parse-cover-image-adjustment";
import { requirePermissionApi } from "@/server/auth/requirePermissionApi";

export const maxDuration = 30;


export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requirePermissionApi(PERMISSIONS.PRODUCT_UPDATE);
  if (auth instanceof Response) return auth;
  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const bytes = await previewWatchCoverWithSharpApplication({
      productId: id,
      storageKey: String(body?.storageKey ?? "").trim(),
      adjustment: parseCoverImageAdjustment(body?.adjustment),
      baseAdjustment: parseCoverImageAdjustment(body?.baseAdjustment),
    });
    return new NextResponse(new Uint8Array(bytes), {
      headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Không thể tạo preview Sharp." }, { status: 502 });
  }
}
