import type { ChatAttachment, ChatReference } from "./chat.types";

export type ChatReplyPreview = { text: string; imageUrl?: string };
type ReplySource = {
  body: string;
  references?: readonly Pick<ChatReference, "type" | "title" | "available" | "imageUrl">[];
  attachments?: readonly Pick<ChatAttachment, "name" | "mimeType" | "url">[];
};
const labels = { WORK: "Công việc", WATCH: "Đồng hồ", ORDER: "Đơn hàng", SERVICE: "Phiếu dịch vụ" };

/** A preview URL is presentation only; canonical file/reference access remains server-owned. */
export function chatReplyImage(value: unknown): string | undefined {
  if (typeof value !== "string" || !value || value.length > 4096) return;
  if (/^\/(?!\/)[^\s\\]*$/.test(value)) return value;
  try { if (["https:", "http:"].includes(new URL(value).protocol)) return value; } catch { /* No image for malformed or non-web sources. */ }
}

/** Readable preview from already-authorized data. It never resolves or guesses business records. */
export function chatReplyPreview(source?: ReplySource | null): ChatReplyPreview {
  if (!source) return { text: "Tin nhắn gốc" };
  const references = (source.references || []).slice(0, 5), attachments = source.attachments || [];
  const context = references.map(ref => ref.available
    ? `${labels[ref.type]}: ${ref.title.trim() || labels[ref.type]}`
    : `${labels[ref.type]} không khả dụng`);
  context.push(...attachments.slice(0, 2).map(file => `${file.mimeType.startsWith("image/") ? "Ảnh" : "Tệp"}: ${file.name.trim() || "Không có tên"}`));
  if (attachments.length > 2) context.push(`+${attachments.length - 2} tệp`);
  const text = [context.join(" · "), source.body.trim() ? source.body : ""].filter(Boolean).join("\n").slice(0, 300)
    || "Tin nhắn không còn nội dung";
  const photo = attachments.find(file => file.mimeType.startsWith("image/") && chatReplyImage(file.url));
  const imageUrl = photo ? chatReplyImage(`${photo.url}${photo.url.includes("?") ? "&" : "?"}inline=1`)
    : chatReplyImage(references.find(ref => ref.available && ref.imageUrl)?.imageUrl);
  return { text, ...(imageUrl ? { imageUrl } : {}) };
}
