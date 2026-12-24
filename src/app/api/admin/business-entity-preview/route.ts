import { NextRequest, NextResponse } from "next/server";

import type { BusinessEntityType } from "@/domains/shared/business/business-entity.types";
import { getBusinessEntityPreviewAction } from "@/domains/shared/business/business-entity-preview.actions";

const BUSINESS_ENTITY_TYPES = new Set<BusinessEntityType>([
  "WATCH",
  "ORDER",
  "SHIPMENT",
  "SERVICE",
  "TECHNICAL_ISSUE",
  "PAYMENT",
  "ACQUISITION",
]);

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: NextRequest) {
  const type = request.nextUrl.searchParams.get("type") as BusinessEntityType | null;
  const id = request.nextUrl.searchParams.get("id")?.trim() ?? "";
  if (!type || !BUSINESS_ENTITY_TYPES.has(type) || !id) {
    return NextResponse.json({ error: "Ngữ cảnh xem nhanh không hợp lệ." }, { status: 400 });
  }

  try {
    const started = performance.now();
    if (request.nextUrl.searchParams.get("activityOnly") === "1") {
      return NextResponse.json({ error: "Bình luận nghiệp vụ đã ngừng sử dụng. Vui lòng dùng Trao đổi." }, { status: 410 });
    }
    const preview = await getBusinessEntityPreviewAction({ type, id });
    return NextResponse.json({ preview }, { headers: { "Server-Timing": `preview;dur=${(performance.now() - started).toFixed(1)}` } });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Không thể tải xem nhanh." },
      { status: 400 },
    );
  }
}

export async function POST() {
  return NextResponse.json({ error: "Bình luận nghiệp vụ đã ngừng sử dụng. Vui lòng dùng Trao đổi." }, { status: 410 });
}
