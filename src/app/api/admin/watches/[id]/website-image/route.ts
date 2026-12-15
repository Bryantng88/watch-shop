import { NextRequest, NextResponse } from "next/server";
import { PERMISSIONS } from "@/constants/permissions";
import { requirePermissionApi } from "@/server/auth/requirePermissionApi";
import { copyWatchImageToWebsite } from "@/domains/storefront/media/copy-watch-image.service";
import { websiteImageUrl } from "@/domains/storefront/media/website-media";
export const maxDuration = 60;
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requirePermissionApi(PERMISSIONS.PRODUCT_UPDATE);
  if (auth instanceof Response) return auth;
  if (Number(req.headers.get("content-length") || 0) > 4096)
    return NextResponse.json(
      { error: "Yêu cầu không hợp lệ." },
      { status: 400 },
    );
  try {
    const body = await req.json();
    if (typeof body?.storageKey !== "string")
      throw new Error("Thiếu ảnh cần sao chép.");
    const { id } = await params;
    const copied = await copyWatchImageToWebsite(id, body.storageKey.trim());
    return NextResponse.json(
      { item: { ...copied, url: websiteImageUrl(copied.key) } },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error(
      "[website-image-copy]",
      error instanceof Error ? error.name : "unknown",
    );
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Chưa sao chép được ảnh.",
      },
      { status: 400 },
    );
  }
}
