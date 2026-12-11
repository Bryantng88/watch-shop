import { WORK_IMAGE_MAX_BYTES } from "../shared/work-media";

// Leave room for multipart headers below a common 1 MiB ingress limit.
export const WORK_IMAGE_UPLOAD_BYTES = 900 * 1024;
/** Optimize large images locally; server validation, authorization and final Sharp processing remain mandatory. */
export async function prepareWorkImageUpload(file: File): Promise<File> {
  if (!file.size || file.size > WORK_IMAGE_MAX_BYTES || !["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error("Chọn ảnh JPEG, PNG hoặc WebP tối đa 10 MB mỗi ảnh.");
  if (file.size <= WORK_IMAGE_UPLOAD_BYTES) return file;
  // Do not turn an animated source into a static file that evades the server's policy.
  if (file.type === "image/webp") {
    const header = new Uint8Array(await file.slice(0, 32).arrayBuffer());
    if (String.fromCharCode(...header.slice(12, 16)) === "VP8X" && (header[20] & 2))
      throw new Error("Chỉ nhận ảnh tĩnh JPEG, PNG hoặc WebP.");
  }
  if (file.type === "image/png") {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const view = new DataView(bytes.buffer);
    for (let offset = 8; offset + 12 <= bytes.length;) {
      const type = String.fromCharCode(...bytes.slice(offset + 4, offset + 8));
      if (type === "acTL") throw new Error("Chỉ nhận ảnh tĩnh JPEG, PNG hoặc WebP.");
      if (type === "IDAT") break;
      const length = view.getUint32(offset);
      if (length > bytes.length - offset - 12) break;
      offset += length + 12;
    }
  }
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    await image.decode().catch(() => { throw new Error("Không đọc được ảnh. Hãy chọn ảnh JPEG, PNG hoặc WebP khác."); });
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 50_000_000)
      throw new Error("Kích thước ảnh quá lớn. Hãy chọn ảnh nhỏ hơn.");
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Không chuẩn bị được ảnh. Hãy thử lại.");
    let previousSize = "";
    for (const edge of [2048, 1600, 1280, 1024, 800]) {
      const scale = Math.min(1, edge / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const size = `${canvas.width}:${canvas.height}`;
      if (size === previousSize) continue;
      previousSize = size;
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.9, 0.8, 0.7]) {
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", quality));
        if (blob && blob.size <= WORK_IMAGE_UPLOAD_BYTES)
          return new File([blob], file.name, { type: blob.type, lastModified: file.lastModified });
      }
    }
    throw new Error("Chưa tối ưu được ảnh để tải lên. Hãy chọn ảnh nhỏ hơn.");
  } finally { URL.revokeObjectURL(url); }
}
