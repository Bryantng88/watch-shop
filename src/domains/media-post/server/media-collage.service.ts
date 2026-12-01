import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { registerExistingMediaObject } from "@/domains/media/application/media-ingest.service";
import { renderMediaCollage } from "@/domains/media/application/render-media-collage";
import { mediaPathPolicy } from "@/domains/media/core/media-path.policy";
import { assertNotWorkMediaKey } from "@/domains/media/core/work-media-privacy";
import { mediaStorage } from "@/domains/media/storage";
import { mediaCollageSchema, type MediaCollage } from "@/domains/media/shared/media-collage";
import { isMultiWatchThemePost } from "../shared/media-post-collage-eligibility";
import { findCollagePost } from "./media-collage.repo";

export class MediaCollageBusyError extends Error {}
export class MediaCollageUnavailableError extends Error {}
let activeRenders = 0;

/** Reuses the post derivative workspace; inputs are never ingested, moved or overwritten. */
export async function createMediaPostCollage(postId: string, input: MediaCollage, mode: "preview" | "download" | "save") {
  if (activeRenders >= 2) throw new MediaCollageBusyError("Đang xử lý ảnh. Vui lòng thử lại sau.");
  activeRenders++;
  try {
  const recipe = mediaCollageSchema.parse(input);
  const post = await findCollagePost(postId);
  if (!post) throw new Error("Không tìm thấy bài post.");
  if (!isMultiWatchThemePost(post.contentJson, post.watches)) throw new MediaCollageUnavailableError("Ghép ảnh chỉ dành cho bài theo chủ đề có nhiều đồng hồ.");
  const sources: Uint8Array[] = [];
  let totalBytes = 0;
  let actualBytes = 0;
  for (const cell of recipe.cells) {
    assertNotWorkMediaKey(cell.key);
    const metadata = await mediaStorage.stat(cell.key);
    if (!metadata || metadata.sizeBytes === null || metadata.sizeBytes > 20 * 1024 * 1024) throw new Error("Ảnh không còn trong kho hoặc vượt quá 20 MB.");
    totalBytes += metadata.sizeBytes;
    if (totalBytes > 90 * 1024 * 1024) throw new Error("Tổng ảnh nguồn vượt quá 90 MB. Hãy chọn ảnh nhẹ hơn.");
    const source = await mediaStorage.read(cell.key);
    if (source.bytes.byteLength > 20 * 1024 * 1024) throw new Error("Ảnh nguồn vượt quá 20 MB.");
    actualBytes += source.bytes.byteLength;
    if (actualBytes > 90 * 1024 * 1024) throw new Error("Tổng ảnh nguồn vượt quá 90 MB.");
    sources.push(source.bytes);
  }
  const logo = await readFile(join(process.cwd(), "public", "vintic-v.svg"));
  const bytes = await renderMediaCollage(recipe, sources, logo);
  if (mode === "preview") return { bytes: await sharp(bytes).resize(540).jpeg({ quality: 85 }).toBuffer() };
  if (mode === "download") return { bytes };
  // Content-addressed result makes retries/repeated saves reuse the same object.
  // A collage has multiple inputs: do not pretend the first source is its sole parent.
  const hash = createHash("sha256").update(bytes).digest("hex");
  const key = mediaPathPolicy.postDerivative({ postId, mediaObjectId: hash.slice(0, 32), variant: `collage-v1-${hash}`, extension: "jpg" });
  if (!await mediaStorage.stat(key)) await mediaStorage.write({ key, bytes, contentType: "image/jpeg" });
  const object = await registerExistingMediaObject({ storageKey: key, derivativeVariant: "media-post-collage-v1", derivativeRecipeHash: hash });
  return { storageKey: object.storageKey };
  } finally { activeRenders--; }
}
