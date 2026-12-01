import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { PERMISSIONS } from "@/constants/permissions";
import { requirePermissionApi } from "@/server/auth/requirePermissionApi";
import { collageLayout, mediaCollageSchema } from "@/domains/media/shared/media-collage";
import { createMediaPostCollage, MediaCollageBusyError, MediaCollageUnavailableError } from "@/domains/media-post/server/media-collage.service";

export const runtime = "nodejs";
export const maxDuration = 120;
const requestSchema = z.object({ recipe: mediaCollageSchema, mode: z.enum(["preview", "download", "save"]) }).strict();
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requirePermissionApi(PERMISSIONS.PRODUCT_UPDATE);
  if (auth instanceof Response) return auth;
  const body = requestSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Chọn 4, 6 hoặc 9 ảnh hợp lệ và kiểm tra phần căn chỉnh." }, { status: 400 });
  try {
    const { id } = await params;
    const result = await createMediaPostCollage(id, body.data.recipe, body.data.mode);
    if (result.bytes) return new NextResponse(new Uint8Array(result.bytes), { headers: { "content-type": "image/jpeg", "cache-control": "private, no-store", ...(body.data.mode === "download" ? { "content-disposition": `attachment; filename="vintic-collage-${collageLayout(body.data.recipe.cells.length)!.columns}x${collageLayout(body.data.recipe.cells.length)!.rows}.jpg"` } : {}) } });
    return NextResponse.json({ storageKey: result.storageKey }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    if (error instanceof MediaCollageUnavailableError) return NextResponse.json({ error: error.message }, { status: 403, headers: { "cache-control": "private, no-store" } });
    if (error instanceof MediaCollageBusyError) return NextResponse.json({ error: "Đang xử lý ảnh, vui lòng thử lại." }, { status: 503, headers: { "retry-after": "1", "cache-control": "private, no-store" } });
    return NextResponse.json({ error: "Không thể ghép ảnh. Kiểm tra ảnh nguồn còn trong kho, là JPEG/PNG/WebP, tối đa 20 MB/ảnh và tổng 90 MB rồi thử lại." }, { status: 422 });
  }
}
