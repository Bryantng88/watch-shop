import { after, NextRequest, NextResponse } from "next/server";

import { PERMISSIONS } from "@/constants/permissions";
import { recreateWatchCoverWithSharpApplication } from "@/domains/watch/application";
import {
  DEFAULT_COVER_IMAGE_ADJUSTMENT,
  type CoverImageAdjustment,
} from "@/domains/watch/shared/cover-image-adjustment";
import { requirePermissionApi } from "@/server/auth/requirePermissionApi";

export const maxDuration = 120;

function parseAdjustment(value: unknown): CoverImageAdjustment | null {
  if (!value || typeof value !== "object") return null;
  const input = value as Record<string, unknown>;
  const pick = <T extends string>(candidate: unknown, allowed: readonly T[], fallback: T): T =>
    allowed.includes(candidate as T) ? candidate as T : fallback;
  const orientation = Number(input.orientationDegrees);
  const rotation = Number(input.rotationDegrees);
  const rawZoom = Number(input.zoomPercent);
  const offsetPercent = (numeric: unknown, legacy: unknown) => {
    const parsed = Number(numeric);
    if (Number.isFinite(parsed)) return Math.max(-20, Math.min(20, Math.round(parsed)));
    return legacy === "negative" ? -6 : legacy === "positive" ? 6 : 0;
  };
  return {
    horizontalAlignment: pick(input.horizontalAlignment, ["left", "center", "right"], DEFAULT_COVER_IMAGE_ADJUSTMENT.horizontalAlignment),
    verticalAlignment: pick(input.verticalAlignment, ["top", "center", "bottom"], DEFAULT_COVER_IMAGE_ADJUSTMENT.verticalAlignment),
    subjectSize: pick(input.subjectSize, ["small", "default", "large", "xlarge"], DEFAULT_COVER_IMAGE_ADJUSTMENT.subjectSize),
    zoomPercent: Number.isFinite(rawZoom)
      ? Math.max(40, Math.min(200, Math.round(rawZoom)))
      : DEFAULT_COVER_IMAGE_ADJUSTMENT.zoomPercent,
    horizontalOffsetPercent: offsetPercent(input.horizontalOffsetPercent, input.horizontalOffset),
    verticalOffsetPercent: offsetPercent(input.verticalOffsetPercent, input.verticalOffset),
    shadowMode: pick(input.shadowMode, ["none", "soft", "hard", "floating"], DEFAULT_COVER_IMAGE_ADJUSTMENT.shadowMode),
    backgroundMode: pick(input.backgroundMode, ["white", "transparent"], DEFAULT_COVER_IMAGE_ADJUSTMENT.backgroundMode),
    enhanceMetal: input.enhanceMetal === true,
    flipHorizontal: input.flipHorizontal === true,
    orientationDegrees: [-90, 0, 90, 180].includes(orientation)
      ? orientation as CoverImageAdjustment["orientationDegrees"]
      : DEFAULT_COVER_IMAGE_ADJUSTMENT.orientationDegrees,
    rotationDegrees: Number.isFinite(rotation) ? Math.max(-15, Math.min(15, Math.round(rotation))) : 0,
  };
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requirePermissionApi(PERMISSIONS.PRODUCT_UPDATE);
  if (auth instanceof Response) return auth;

  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const result = await recreateWatchCoverWithSharpApplication({
      productId: id,
      storageKey: String(body?.storageKey ?? "").trim(),
      adjustment: parseAdjustment(body?.adjustment),
      baseAdjustment: parseAdjustment(body?.baseAdjustment),
      actorUserId: auth.id,
      deferConsumers: (work) => after(work),
    });
    return NextResponse.json({ ok: true, data: result });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Không thể tạo lại ảnh bằng Sharp.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
