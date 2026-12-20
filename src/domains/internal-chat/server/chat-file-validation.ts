import sharp from "sharp";
import { prepareWorkImage } from "@/domains/work-media/server/work-image-processing";
import { prepareWorkDocument } from "@/domains/work-media/server/work-document-processing";
import { ChatError } from "./chat-access";
export const CHAT_FILE_MAX_BYTES = 10 * 1024 * 1024;
export async function verifyChatFile(bytes: Uint8Array, mime: string, name: string) {
  if (!bytes.length || bytes.length > CHAT_FILE_MAX_BYTES)
    throw new ChatError("Tệp đính kèm tối đa 10 MB.", 413);
  if (["image/jpeg", "image/png", "image/webp"].includes(mime)) {
    try {
      const meta = await sharp(bytes, {
        limitInputPixels: 40000000,
      }).metadata();
      const actual = {
        jpeg: "image/jpeg",
        png: "image/png",
        webp: "image/webp",
      }[meta.format as "jpeg" | "png" | "webp"];
      if (actual !== mime || !meta.width || !meta.height) throw Error();
      return { bytes: await prepareWorkImage(bytes,mime), mime: "image/webp" };
    } catch {
      throw new ChatError("Ảnh không hợp lệ hoặc quá lớn.");
    }
  }
  try {
    const doc = prepareWorkDocument(bytes, mime, name);
    return { bytes: doc.bytes, mime: doc.mimeType };
  } catch {
    throw new ChatError(
      "Chọn ảnh JPEG/PNG/WebP hoặc tài liệu PDF/DOCX/XLSX tối đa 10 MB.",
    );
  }
}
