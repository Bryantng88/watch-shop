import sharp from "sharp";
import { DEFAULT_COVER_IMAGE_ADJUSTMENT, type CoverImageAdjustment } from "../shared/cover-image-adjustment";
import { MediaRole } from "@prisma/client";
import { prepareWatchMediaSource, reuseWatchMediaDerivatives, storeWatchMediaDerivatives } from "@/domains/media/application";
import { mediaStorage } from "@/domains/media/storage";
import { rembgTrialConfig, segmentWithRembg } from "../server/rembg-trial";
import { composeBasicStorefrontCover } from "./process-watch-cover-with-sharp.application";

export async function processWatchCoverWithRembgApplication(input: { productId: string; storageKey: string; adjustment?: CoverImageAdjustment | null }) {
  const { modelSha } = rembgTrialConfig();
  const productId = input.productId.trim(), storageKey = input.storageKey.trim();
  if (!productId || !storageKey) throw new Error("Thiếu Watch hoặc ảnh nguồn.");
  // Preparation validates Watch ownership and already reads the canonical source.
  // Reuse those bytes instead of downloading the same photo a second time.
  const { watch, mediaObject, source } = await prepareWatchMediaSource({ productId, storageKey });
  if (source.bytes.length > 30 * 1024 * 1024) throw new Error("Ảnh nguồn vượt giới hạn 30 MB.");
  const recipe = { processor: "rembg-u2net-cpu", version: 1, modelSha256: modelSha, sourceStorageKey: mediaObject.storageKey, maxDimension: 2048 };
  const adjustment = input.adjustment ?? { ...DEFAULT_COVER_IMAGE_ADJUSTMENT, zoomPercent: 80, shadowMode: "soft" as const };
  const specs = [
    { variant: "cover-cutout", contentType: "image/png", role: MediaRole.THUMBNAIL, recipe: { ...recipe, output: "alpha" } },
    { variant: "cover-edit", contentType: "image/png", role: MediaRole.COVER, recipe: { ...recipe, output: "basic-sharp", shadowProfile: "sharp-adjustable-soft-v1", adjustment } },
  ];
  let outputs = await reuseWatchMediaDerivatives({ watch, sourceMediaObjectId: mediaObject.id, outputs: specs });
  const reused = outputs.length === specs.length;
  if (!reused) {
    // A shadow-only recipe change can reuse the existing alpha segmentation.
    const cachedCutouts = await reuseWatchMediaDerivatives({ watch, sourceMediaObjectId: mediaObject.id, outputs: [specs[0]] });
    const cutout = cachedCutouts[0]
      ? (await mediaStorage.read(cachedCutouts[0].key)).bytes
      : await segmentWithRembg(await sharp(source.bytes, { limitInputPixels: 20_000_000 }).rotate().resize({ width: 2048, height: 2048, fit: "inside", withoutEnlargement: true }).png().toBuffer());
    const metadata = await sharp(cutout, { limitInputPixels: 20_000_000 }).metadata();
    if (metadata.format !== "png" || !metadata.hasAlpha) throw new Error("rembg không trả về PNG trong suốt hợp lệ.");
    const alpha = await sharp(cutout).extractChannel("alpha").stats();
    if (!alpha.channels[0]?.max) throw new Error("rembg trả về ảnh trống. Chưa tạo Cover.");
    const cover = new Uint8Array(await composeBasicStorefrontCover(cutout, adjustment));
    outputs = await storeWatchMediaDerivatives({ watch, sourceMediaObjectId: mediaObject.id, outputs: specs.map(spec => ({ ...spec, bytes: spec.role === MediaRole.COVER ? cover : cutout })) });
  }
  const cover = outputs.find(item => item.role === MediaRole.COVER), cutout = outputs.find(item => item.role === MediaRole.THUMBNAIL);
  if (!cover || !cutout) throw new Error("Không tạo được derivative Cover rembg.");
  return { storageKey: cover.key, sourceStorageKey: mediaObject.storageKey, cutoutStorageKey: cutout.key, processingMode: "rembg-sharp", adjustment, reused };
}
