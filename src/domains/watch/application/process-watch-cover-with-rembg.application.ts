import sharp from "sharp";
import { MediaRole } from "@prisma/client";
import { getWatchMediaOwner, prepareWatchMediaSource, reuseWatchMediaDerivatives, storeWatchMediaDerivatives } from "@/domains/media/application";
import { mediaStorage } from "@/domains/media/storage";
import { rembgTrialConfig, segmentWithRembg } from "../server/rembg-trial";
import { composeBasicStorefrontCover } from "./process-watch-cover-with-photoroom.application";

export async function processWatchCoverWithRembgApplication(input: { productId: string; storageKey: string }) {
  const { modelSha } = rembgTrialConfig();
  const productId = input.productId.trim(), storageKey = input.storageKey.trim();
  if (!productId || !storageKey) throw new Error("Thiếu Watch hoặc ảnh nguồn.");
  await getWatchMediaOwner(productId);
  const source = await mediaStorage.read(storageKey);
  if (source.bytes.length > 30 * 1024 * 1024) throw new Error("Ảnh nguồn vượt giới hạn 30 MB.");
  const { watch, mediaObject } = await prepareWatchMediaSource({ productId, storageKey });
  const recipe = { processor: "rembg-u2net-cpu", version: 1, modelSha256: modelSha, sourceStorageKey: mediaObject.storageKey, maxDimension: 2048 };
  const specs = [
    { variant: "cover-cutout", contentType: "image/png", role: MediaRole.THUMBNAIL, recipe: { ...recipe, output: "alpha" } },
    { variant: "cover-edit", contentType: "image/png", role: MediaRole.COVER, recipe: { ...recipe, output: "basic-sharp" } },
  ];
  let outputs = await reuseWatchMediaDerivatives({ watch, sourceMediaObjectId: mediaObject.id, outputs: specs });
  const reused = outputs.length === specs.length;
  if (!reused) {
    const prepared = await sharp(source.bytes, { limitInputPixels: 20_000_000 }).rotate().resize({ width: 2048, height: 2048, fit: "inside", withoutEnlargement: true }).png().toBuffer();
    const cutout = await segmentWithRembg(prepared);
    const metadata = await sharp(cutout, { limitInputPixels: 20_000_000 }).metadata();
    if (metadata.format !== "png" || !metadata.hasAlpha) throw new Error("rembg không trả về PNG trong suốt hợp lệ.");
    const alpha = await sharp(cutout).extractChannel("alpha").stats();
    if (!alpha.channels[0]?.max) throw new Error("rembg trả về ảnh trống. Chưa tạo Cover.");
    const cover = new Uint8Array(await composeBasicStorefrontCover(cutout));
    outputs = await storeWatchMediaDerivatives({ watch, sourceMediaObjectId: mediaObject.id, outputs: specs.map(spec => ({ ...spec, bytes: spec.role === MediaRole.COVER ? cover : cutout })) });
  }
  const cover = outputs.find(item => item.role === MediaRole.COVER), cutout = outputs.find(item => item.role === MediaRole.THUMBNAIL);
  if (!cover || !cutout) throw new Error("Không tạo được derivative Cover rembg.");
  return { storageKey: cover.key, sourceStorageKey: mediaObject.storageKey, cutoutStorageKey: cutout.key, processingMode: "rembg-sharp", adjustment: null, reused };
}
