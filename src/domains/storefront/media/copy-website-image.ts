import { createHash } from "node:crypto";
import sharp from "sharp";
import type { MediaStorage } from "@/domains/media/storage/media-storage.port";

export const MAX_WEBSITE_COPY_BYTES = 20 * 1024 * 1024;
type CopyStorage = Pick<MediaStorage, "stat" | "read" | "write">;
/** Website-only write port: intentionally has no move/delete or operational media commands. */
export async function copyWebsiteImage(
  sourceKey: string,
  storage: CopyStorage,
) {
  const metadata = await storage.stat(sourceKey);
  if (!metadata) throw new Error("Không tìm thấy ảnh nguồn.");
  if (!metadata.sizeBytes || metadata.sizeBytes > MAX_WEBSITE_COPY_BYTES)
    throw new Error(
      "Ảnh sao chép tối đa 20 MB. Hệ thống không tự giảm chất lượng ảnh.",
    );
  const source = await storage.read(sourceKey);
  if (
    !source.bytes.length ||
    source.bytes.length > MAX_WEBSITE_COPY_BYTES ||
    source.bytes.length !== metadata.sizeBytes
  )
    throw new Error(
      "Ảnh nguồn đã thay đổi hoặc vượt giới hạn. Vui lòng thử lại.",
    );
  const image = await sharp(source.bytes, {
    limitInputPixels: 50000000,
  }).metadata();
  const formats = {
    jpeg: { extension: "jpg", contentType: "image/jpeg" },
    png: { extension: "png", contentType: "image/png" },
    webp: { extension: "webp", contentType: "image/webp" },
  };
  const format = formats[image.format as keyof typeof formats];
  if (!format || !image.width || !image.height || (image.pages ?? 1) > 1)
    throw new Error("Chỉ sao chép ảnh JPEG, PNG hoặc WebP tĩnh hợp lệ.");
  const digest = createHash("sha256").update(source.bytes).digest("hex");
  const key = `storefront/editorial/${digest}.${format.extension}`;
  const existing = await storage.stat(key);
  if (!existing)
    await storage.write({
      key,
      bytes: source.bytes,
      contentType: format.contentType,
    });
  const copied = await storage.read(key);
  if (
    copied.bytes.length !== source.bytes.length ||
    createHash("sha256").update(copied.bytes).digest("hex") !== digest
  )
    throw new Error("Bản sao chưa được xác minh. Vui lòng thử lại.");
  return {
    key,
    width: image.width,
    height: image.height,
    sizeBytes: source.bytes.length,
    alreadyCopied: Boolean(existing),
    qualityNotice:
      Math.max(image.width, image.height) < 1200
        ? "Ảnh nguồn có độ phân giải nhỏ. Bản sao giữ nguyên chất lượng; nên chọn ảnh lớn hơn nếu dùng làm banner."
        : null,
  };
}
