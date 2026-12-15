import { applyCoverImageTone } from "./cover-image-tone";
import type { CoverImageTone } from "../shared/cover-image-tone";
import { resolveSharpShadowSettings, SHARP_SHADOW_COLOR } from "../shared/sharp-shadow";
import { MediaRole } from "@prisma/client";
import sharp, { type OverlayOptions } from "sharp";

import {
  prepareWatchMediaSource,
  getWatchMediaOwner,
  storeWatchMediaDerivatives,
} from "@/domains/media/application";
import { mediaStorage } from "@/domains/media/storage";
import {
  DEFAULT_COVER_IMAGE_ADJUSTMENT,
  isRenderedSharpCoverKey,
  isTransparentSharpCoverKey,
  type CoverImageAdjustment,
} from "@/domains/watch/shared/cover-image-adjustment";
import { prisma } from "@/server/db/client";

const COVER_WIDTH = 2048;
const COVER_HEIGHT = 3840;

function normalizedZoom(adjustment: CoverImageAdjustment) {
  return Math.max(40, Math.min(200, adjustment.zoomPercent ?? 100));
}

async function createSoftShadow(input: Buffer, options: {
  width: number;
  height: number;
  padding: number;
  blur: number;
  opacity: number;
  color: { r: number; g: number; b: number };
}) {
  const width = options.width + options.padding * 2;
  const height = options.height + options.padding * 2;
  // Blur the materialized silhouette. Sharp runs blur before composite, so
  // compositing onto an empty canvas in this pipeline would ignore blur changes.
  const { data: alpha, info } = await sharp(input)
    .extend({ top: options.padding, bottom: options.padding, left: options.padding, right: options.padding, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .blur(options.blur)
    .extractChannel("alpha")
    .raw().toBuffer({ resolveWithObject: true });
  if (info.channels !== 1) throw new Error("Invalid shadow alpha channel.");
  // Scale the materialized alpha, not RGB before Sharp's deferred extraction.
  for (let index = 0; index < alpha.length; index++) alpha[index] = Math.round(alpha[index] * options.opacity);
  return sharp({ create: { width, height, channels: 3, background: options.color } })
    .joinChannel(alpha, { raw: { width, height, channels: 1 } })
    .png().toBuffer();
}

export async function composeBasicStorefrontCover(cutoutBytes: Uint8Array, adjustment: CoverImageAdjustment = {
  ...DEFAULT_COVER_IMAGE_ADJUSTMENT, zoomPercent: 80, shadowMode: "soft",
}) {
  return composeAdjustedStorefrontCover(cutoutBytes, adjustment,
    adjustment.orientationDegrees + adjustment.rotationDegrees, adjustment.flipHorizontal, true, 80, true);
}

export async function composeAdjustedStorefrontCover(
  cutoutBytes: Uint8Array,
  adjustment: CoverImageAdjustment,
  rotationDelta: number,
  flipHorizontalDelta = false,
  sourceHasTransparentBackground = true,
  baseZoomPercent = 100,
  renderAlphaShadow = false,
  canvas = { width: COVER_WIDTH, height: COVER_HEIGHT },
  baseTone?: CoverImageTone,
) {
  const canvasWidth = canvas.width, canvasHeight = canvas.height;
  const sizeScale = sourceHasTransparentBackground
    ? normalizedZoom(adjustment) / 100
    : normalizedZoom(adjustment) / Math.max(40, baseZoomPercent);
  // Materialize opaque-background extraction before applying the transform
  // pipeline. Keeping both trims in one Sharp pipeline can leave the original
  // white canvas intact, so a 100% layout merely preserves a tiny subject.
  const subjectBytes = sourceHasTransparentBackground
    ? Buffer.from(cutoutBytes)
    : await sharp(cutoutBytes).trim({
      background: { r: 255, g: 255, b: 255, alpha: 1 },
      threshold: 12,
    }).png().toBuffer();
  const subjectSource = sharp(subjectBytes);
  const orientedSource = flipHorizontalDelta ? subjectSource.flop() : subjectSource;
  const rotated = await orientedSource
    .rotate(rotationDelta, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .trim({ background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer({ resolveWithObject: true });
  const resized = await sharp(rotated.data)
    .resize({
      // `zoomPercent: 100` is the public layout contract for "fit subject in
      // frame". Opaque rendered results are trimmed to their subject
      // above, so they must use the cover box as the sizing basis too. Using
      // their old pixel bounds here preserved the whitespace of the previous
      // canvas and made the Watch appear tiny when reopening Sharp.
      width: Math.max(1, Math.floor(canvasWidth * sizeScale)),
      height: Math.max(1, Math.floor(canvasHeight * sizeScale)),
      fit: "inside",
      withoutEnlargement: false,
    })
    .png()
    .toBuffer({ resolveWithObject: true });
  resized.data = await applyCoverImageTone(resized.data, adjustment.tone, baseTone);
  const rawWidth = resized.info.width;
  const rawHeight = resized.info.height;
  const overflowX = Math.max(0, rawWidth - canvasWidth);
  const overflowY = Math.max(0, rawHeight - canvasHeight);
  const offsetX = Math.round(canvasWidth * adjustment.horizontalOffsetPercent / 100);
  const offsetY = Math.round(canvasHeight * adjustment.verticalOffsetPercent / 100);
  const cropLeft = Math.max(0, Math.min(overflowX,
    (adjustment.horizontalAlignment === "left" ? 0 : adjustment.horizontalAlignment === "right" ? overflowX : Math.round(overflowX / 2)) - offsetX,
  ));
  const cropTop = Math.max(0, Math.min(overflowY,
    (adjustment.verticalAlignment === "top" ? 0 : adjustment.verticalAlignment === "bottom" ? overflowY : Math.round(overflowY / 2)) - offsetY,
  ));
  const subject = overflowX || overflowY
    ? await sharp(resized.data).extract({
      left: cropLeft,
      top: cropTop,
      width: Math.min(rawWidth, canvasWidth),
      height: Math.min(rawHeight, canvasHeight),
    }).png().toBuffer({ resolveWithObject: true })
    : resized;
  const subjectWidth = subject.info.width;
  const subjectHeight = subject.info.height;
  const availableX = Math.max(0, canvasWidth - subjectWidth);
  const availableY = Math.max(0, canvasHeight - subjectHeight);
  const alignedLeft = adjustment.horizontalAlignment === "left"
    ? 0
    : adjustment.horizontalAlignment === "right"
      ? availableX
      : Math.round(availableX / 2);
  const alignedTop = adjustment.verticalAlignment === "top"
    ? 0
    : adjustment.verticalAlignment === "bottom"
      ? availableY
      : Math.round(availableY / 2);
  const left = Math.max(0, Math.min(availableX, alignedLeft + offsetX));
  const top = Math.max(0, Math.min(availableY, alignedTop + offsetY));
  const layers: OverlayOptions[] = [];
  if (renderAlphaShadow && adjustment.shadowMode !== "none") {
    const settings = resolveSharpShadowSettings(adjustment);
    const scale = canvasWidth / 2048;
    const offsetX = Math.round(settings.ambientOffsetX * scale), offsetY = Math.round(settings.ambientOffsetY * scale);
    // Render from the transformed silhouette on a bounded canvas: even subjects
    // touching the edge or zoomed beyond the frame cannot create oversized overlays.
    const silhouette = await sharp({ create: { width: canvasWidth, height: canvasHeight, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: subject.data, left, top }]).png().toBuffer();
    const shadow = await createSoftShadow(silhouette, {
      width: canvasWidth, height: canvasHeight, padding: 0,
      blur: Math.max(0.3, settings.ambientBlur * scale), opacity: settings.ambientOpacity,
      color: SHARP_SHADOW_COLOR,
    });
    const clipped = await sharp(shadow).extract({
      left: 0, top: 0,
      width: canvasWidth - offsetX,
      height: canvasHeight - offsetY,
    }).png().toBuffer();
    layers.push({ input: clipped, left: offsetX, top: offsetY });
  }
  layers.push({ input: subject.data, left, top });
  return sharp({
    create: {
      width: canvasWidth,
      height: canvasHeight,
      channels: 4,
      background: adjustment.backgroundMode === "transparent"
        ? { r: 255, g: 255, b: 255, alpha: 0 }
        : { r: 255, g: 255, b: 255, alpha: 1 },
    },
  }).composite(layers)
    .png({ compressionLevel: 9 })
    .toBuffer();
}

export async function recreateWatchCoverWithSharpApplication(input: {
  productId: string;
  storageKey: string;
  adjustment?: CoverImageAdjustment | null;
  baseAdjustment?: CoverImageAdjustment | null;
  actorUserId?: string | null;
  deferConsumers?: (work: () => Promise<void>) => void;
}) {
  const productId = String(input.productId ?? "").trim();
  const sourceKey = String(input.storageKey ?? "").trim();
  if (!productId || !sourceKey) throw new Error("Thiếu Watch hoặc ảnh nguồn.");
  // A previously rendered Sharp cover is a complete 2048x3840 editing canvas.
  // Treat it as geometry-ready so reopening the editor at 100% preserves the
  // exact current composition instead of trimming the watch and fitting it again.
  const isTransparentCutout = isTransparentSharpCoverKey(sourceKey)
    || isRenderedSharpCoverKey(sourceKey);

  await getWatchMediaOwner(productId);
  const source = await mediaStorage.read(sourceKey);
  const cutout = source.bytes;
  const adjustment = input.adjustment ?? DEFAULT_COVER_IMAGE_ADJUSTMENT;
  const baseAdjustment = input.baseAdjustment ?? DEFAULT_COVER_IMAGE_ADJUSTMENT;
  const baseRotation = baseAdjustment.orientationDegrees + baseAdjustment.rotationDegrees;
  const nextRotation = adjustment.orientationDegrees + adjustment.rotationDegrees;
  const resultBytes = new Uint8Array(await composeAdjustedStorefrontCover(
    cutout,
    adjustment,
    nextRotation - baseRotation,
    adjustment.flipHorizontal !== baseAdjustment.flipHorizontal,
    isTransparentCutout,
    normalizedZoom(baseAdjustment),
    isTransparentSharpCoverKey(sourceKey),
    undefined,
    baseAdjustment.tone,
  ));
  const { watch, mediaObject } = await prepareWatchMediaSource({ productId, storageKey: sourceKey });
  const [output] = await storeWatchMediaDerivatives({
    watch,
    sourceMediaObjectId: mediaObject.id,
    outputs: [{
      variant: "cover-sharp",
      bytes: resultBytes,
      contentType: "image/png",
      role: MediaRole.COVER,
      recipe: {
        processor: "sharp-cover",
        version: 7,
        sourceStorageKey: mediaObject.storageKey,
        adjustment,
        baseAdjustment,
      },
    }],
  });
  return { storageKey: output.key, sourceStorageKey: mediaObject.storageKey, processingMode: "sharp" };
}

export async function previewWatchCoverWithSharpApplication(input: {
  productId: string;
  storageKey: string;
  adjustment?: CoverImageAdjustment | null;
  baseAdjustment?: CoverImageAdjustment | null;
}) {
  const productId = String(input.productId ?? "").trim();
  const sourceKey = String(input.storageKey ?? "").trim();
  if (!productId || !sourceKey) throw new Error("Thiếu Watch hoặc ảnh nguồn.");
  const isTransparentCutout = isTransparentSharpCoverKey(sourceKey)
    || isRenderedSharpCoverKey(sourceKey);
  const watchExists = await prisma.watch.findFirst({
    where: { productId },
    select: { id: true },
  });
  if (!watchExists) throw new Error("Không tìm thấy Watch.");
  const source = await mediaStorage.read(sourceKey);
  const adjustment = input.adjustment ?? DEFAULT_COVER_IMAGE_ADJUSTMENT;
  const baseAdjustment = input.baseAdjustment ?? DEFAULT_COVER_IMAGE_ADJUSTMENT;
  const result = await composeAdjustedStorefrontCover(
    source.bytes,
    adjustment,
    adjustment.orientationDegrees + adjustment.rotationDegrees
      - baseAdjustment.orientationDegrees - baseAdjustment.rotationDegrees,
    adjustment.flipHorizontal !== baseAdjustment.flipHorizontal,
    isTransparentCutout,
    normalizedZoom(baseAdjustment),
    isTransparentSharpCoverKey(sourceKey),
    { width: 320, height: 600 },
    baseAdjustment.tone,
  );
  return sharp(result)
    .resize({ width: 320, height: 600, fit: "fill" })
    .png({ compressionLevel: 7 })
    .toBuffer();
}
