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
  let canvas: HTMLCanvasElement | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Không đọc được ảnh. Hãy chọn ảnh JPEG, PNG hoặc WebP khác."));
      image.src = url;
    });
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 50_000_000)
      throw new Error("Kích thước ảnh quá lớn. Hãy chọn ảnh nhỏ hơn.");
    canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Không chuẩn bị được ảnh. Hãy thử lại.");
    let previousSize = "";
    let webpSupported = true;
    let opaque: boolean | undefined = file.type === "image/jpeg" ? true : undefined;
    const encode = (type: string, quality?: number) => new Promise<Blob | null>(resolve => {
      try { canvas!.toBlob(resolve, type, quality); } catch { resolve(null); }
    });
    const prepared = (blob: Blob) => new File([blob], file.name, { type: blob.type, lastModified: file.lastModified });
    for (const edge of [2048, 1600, 1280, 1024, 800, 640, 512, 400]) {
      const scale = Math.min(1, edge / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const size = `${canvas.width}:${canvas.height}`;
      if (size === previousSize) continue;
      previousSize = size;
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      // Camera JPEGs are opaque: avoid an expensive WebP encode before the
      // server performs its mandatory WebP normalization anyway.
      if (file.type === "image/jpeg") {
        const blob = await encode("image/jpeg", 0.85);
        if (blob?.type === "image/jpeg" && blob.size && blob.size <= WORK_IMAGE_UPLOAD_BYTES) return prepared(blob);
      }
      let fallbackPng: Blob | null = null;
      if (webpSupported) for (const quality of [0.9, 0.8, 0.7]) {
        const blob = await encode("image/webp", quality);
        if (blob?.size && blob.size <= WORK_IMAGE_UPLOAD_BYTES && ["image/webp", "image/png", "image/jpeg"].includes(blob.type)) return prepared(blob);
        // Unsupported canvas output silently falls back to PNG. PNG ignores
        // quality, so repeating WebP qualities cannot make that fallback smaller.
        if (!blob || blob.type !== "image/webp") {
          webpSupported = false;
          if (blob?.type === "image/png") fallbackPng = blob;
          break;
        }
      }
      if (opaque === undefined) {
        try {
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
          opaque = true;
          for (let alpha = 3; alpha < pixels.length; alpha += 4) if (pixels[alpha] !== 255) { opaque = false; break; }
        } catch { opaque = false; }
      }
      if (opaque) for (const quality of [0.9, 0.8, 0.7]) {
        const blob = await encode("image/jpeg", quality);
        if (blob?.type === "image/jpeg" && blob.size && blob.size <= WORK_IMAGE_UPLOAD_BYTES) return prepared(blob);
        if (!blob || blob.type !== "image/jpeg") break;
      }
      if (!webpSupported && !opaque) {
        const blob = fallbackPng || await encode("image/png");
        if (blob?.type === "image/png" && blob.size && blob.size <= WORK_IMAGE_UPLOAD_BYTES) return prepared(blob);
      }
    }
    throw new Error("Chưa tối ưu được ảnh để tải lên. Hãy chọn ảnh nhỏ hơn.");
  } finally {
    image.onload = null;
    image.onerror = null;
    image.removeAttribute("src");
    if (canvas) { canvas.width = 0; canvas.height = 0; }
    URL.revokeObjectURL(url);
  }
}
