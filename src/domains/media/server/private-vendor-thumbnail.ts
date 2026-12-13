import { GetObjectCommand } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { s3, S3_BUCKET } from "@/server/s3";
export class PrivateVendorThumbnailError extends Error {
  constructor(
    message: string,
    public readonly status = 404,
  ) {
    super(message);
  }
}
let activeImages = 0;
const imageWaiters: Array<() => void> = [];
async function acquireImageSlot() {
  if (activeImages >= 2) {
    if (imageWaiters.length >= 8)
      throw new PrivateVendorThumbnailError(
        "Đang tải nhiều ảnh. Vui lòng thử lại.",
        429,
      );
    await new Promise<void>((resolve) => imageWaiters.push(resolve));
  } else activeImages++;
  return () => {
    const next = imageWaiters.shift();
    if (next) next();
    else activeImages--;
  };
}

/** Server-selected key only. No public URL fetch or storage credential forwarding. */
export async function readPrivateVendorThumbnail(
  key: string,
  maxDimension = 480,
) {
  if (key.startsWith("/api/media/sign?"))
    key = new URL(key, "https://local.invalid").searchParams.get("key") || "";
  if (/^https?:/.test(key)) {
    const url = new URL(key);
    const allowed = [process.env.S3_ENDPOINT, process.env.CDN_DOMAIN]
      .filter(Boolean)
      .map(
        (value) =>
          new URL(value!.includes("://") ? value! : "https://" + value).host,
      );
    if (!allowed.includes(url.host))
      throw new PrivateVendorThumbnailError("Chưa có ảnh phù hợp.", 404);
    key = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    if (key.startsWith(S3_BUCKET + "/")) key = key.slice(S3_BUCKET.length + 1);
  }
  key = key.replace(/^\/+/, "");
  if (!key || key.split("/").includes(".."))
    throw new PrivateVendorThumbnailError("Chưa có ảnh watch.", 404);
  const release = await acquireImageSlot();
  try {
    const file = await s3.send(
      new GetObjectCommand({ Bucket: S3_BUCKET, Key: key }),
      { abortSignal: AbortSignal.timeout(10000) },
    );
    if (!file.Body || (file.ContentLength || 0) > 12 * 1024 * 1024)
      throw new PrivateVendorThumbnailError("Ảnh chưa thể hiển thị.", 404);
    const chunks: Uint8Array[] = [];
    let bytes = 0;
    for await (const chunk of file.Body as AsyncIterable<Uint8Array>) {
      bytes += chunk.length;
      if (bytes > 12 * 1024 * 1024)
        throw new PrivateVendorThumbnailError("Ảnh quá lớn.", 413);
      chunks.push(chunk);
    }
    const source = Buffer.concat(chunks);
    const image = sharp(source, { limitInputPixels: 20000000 });
    const metadata = await image.metadata();
    if (
      !["jpeg", "png", "webp", "heif", "avif", "gif"].includes(
        metadata.format || "",
      )
    )
      throw new PrivateVendorThumbnailError("Định dạng ảnh chưa hỗ trợ.", 404);
    const result = await image
      .rotate()
      .resize(maxDimension, maxDimension, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 78 })
      .toBuffer();
    return result;
  } finally {
    release();
  }
}
