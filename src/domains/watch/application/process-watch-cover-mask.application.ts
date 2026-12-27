import sharp from "sharp";
import { MediaRole } from "@prisma/client";
import { getWatchCoverMaskInputs, reuseWatchMediaDerivatives, storeWatchMediaDerivatives } from "@/domains/media/application";
import { mediaStorage } from "@/domains/media/storage";
import { CoverMaskInputError, parseCoverMaskStrokes, replayCoverMask, type CoverMaskStroke } from "../shared/cover-mask";
import type { CoverImageAdjustment } from "../shared/cover-image-adjustment";
import { composeAdjustedStorefrontCover, composeBasicStorefrontCover } from "./process-watch-cover-with-sharp.application";

type Input = { productId: string; sourceStorageKey: string; cutoutStorageKey: string };
const maxBytes = 30 * 1024 * 1024;
async function canonicalSource(bytes: Uint8Array) {
  if (!bytes.length || bytes.length > maxBytes) throw new CoverMaskInputError("Ảnh gốc vượt giới hạn 30 MB.");
  return sharp(bytes, { limitInputPixels: 20_000_000 }).rotate()
    .resize({ width: 2048, height: 2048, fit: "inside", withoutEnlargement: true }).removeAlpha().png().toBuffer();
}
async function validateCutout(bytes: Uint8Array) {
  if (!bytes.length || bytes.length > maxBytes) throw new CoverMaskInputError("Ảnh tách nền vượt giới hạn.");
  const meta = await sharp(bytes, { limitInputPixels: 2048 * 2048 }).metadata();
  if (meta.format !== "png" || !meta.hasAlpha || !meta.width || !meta.height || meta.width > 2048 || meta.height > 2048)
    throw new CoverMaskInputError("Ảnh tách nền chưa hợp lệ. Hãy xóa phông lại.");
}

/** Same-origin opaque original/alpha PNGs for the brush; never ingest or publish. */
export async function readWatchCoverMaskImage(input: Input & { image: "source" | "cutout" }) {
  const inputs = await getWatchCoverMaskInputs(input);
  const object = input.image === "source" ? inputs.sourceObject : inputs.cutoutObject;
  const stored = await mediaStorage.read(object.storageKey);
  if (input.image === "source") return canonicalSource(stored.bytes);
  await validateCutout(stored.bytes);
  return stored.bytes;
}

export async function paintWatchCoverMaskBytes(source: Uint8Array, cutout: Uint8Array, strokes: CoverMaskStroke[]) {
  await validateCutout(cutout);
  const original = await canonicalSource(source);
  const rgba = await sharp(original).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const alpha = await sharp(cutout).extractChannel("alpha").raw().toBuffer({ resolveWithObject: true });
  if (rgba.info.width !== alpha.info.width || rgba.info.height !== alpha.info.height)
    throw new CoverMaskInputError("Ảnh gốc và vùng tách nền không khớp kích thước. Hãy xóa phông lại.");
  replayCoverMask({ data: alpha.data, width: alpha.info.width, height: alpha.info.height }, strokes);
  for (let pixel = 0; pixel < alpha.data.length; pixel++) rgba.data[pixel * 4 + 3] = alpha.data[pixel];
  if (!alpha.data.some(value => value > 0)) throw new CoverMaskInputError("Ảnh đã bị xóa hết. Hãy hoàn tác nét cọ trước khi áp dụng.");
  return sharp(rgba.data, { raw: { width: rgba.info.width, height: rgba.info.height, channels: 4 } }).png().toBuffer();
}

export async function processWatchCoverMask(input: Input & { action: "preview" | "apply"; strokes: CoverMaskStroke[]; adjustment: CoverImageAdjustment }) {
  const strokes = parseCoverMaskStrokes(input.strokes);
  if (!strokes.length) throw new CoverMaskInputError("Chưa có nét cọ để áp dụng.");
  const { watch, sourceObject, cutoutObject } = await getWatchCoverMaskInputs(input);
  const recipe = { processor: "cover-mask", version: 1, sourceStorageKey: sourceObject.storageKey, baseCutoutStorageKey: cutoutObject.storageKey, strokes };
  const outputs = [
    { variant: "cover-cutout-mask", contentType: "image/png", role: MediaRole.THUMBNAIL, recipe: { ...recipe, output: "alpha" } },
    { variant: "cover-edit", contentType: "image/png", role: MediaRole.COVER, recipe: { ...recipe, output: "sharp-v7", adjustment: input.adjustment } },
  ];
  if (input.action === "apply") {
    const cached = await reuseWatchMediaDerivatives({ watch, sourceMediaObjectId: sourceObject.id, outputs });
    if (cached.length === 2) return { storageKey: cached[1].key, cutoutStorageKey: cached[0].key, sourceStorageKey: sourceObject.storageKey, adjustment: input.adjustment, reused: true };
  }
  const [source, cutout] = await Promise.all([mediaStorage.read(sourceObject.storageKey), mediaStorage.read(cutoutObject.storageKey)]);
  const edited = await paintWatchCoverMaskBytes(source.bytes, cutout.bytes, strokes);
  if (input.action === "preview") return composeAdjustedStorefrontCover(edited, input.adjustment,
    input.adjustment.orientationDegrees + input.adjustment.rotationDegrees, input.adjustment.flipHorizontal, true, 80, true, { width: 320, height: 600 });
  const cover = await composeBasicStorefrontCover(edited, input.adjustment);
  const stored = await storeWatchMediaDerivatives({
    watch, sourceMediaObjectId: sourceObject.id, retainedMediaObjectIds: [cutoutObject.id],
    outputs: outputs.map(output => ({ ...output, bytes: output.role === MediaRole.COVER ? cover : edited })),
  });
  return { storageKey: stored[1].key, cutoutStorageKey: stored[0].key, sourceStorageKey: sourceObject.storageKey, adjustment: input.adjustment, reused: false };
}
