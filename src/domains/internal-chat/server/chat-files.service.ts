import { createHash } from "node:crypto";
import sharp from "sharp";
import { prepareWorkImage } from "@/domains/work-media/server/work-image-processing";
import { prisma } from "@/server/db/client";
import { mediaStorage } from "@/domains/media/storage";
import { prepareWorkDocument } from "@/domains/work-media/server/work-document-processing";
import {
  assertChatConversation,
  assertChatStaff,
  ChatError,
  type ChatActor,
} from "./chat-access";
export const CHAT_FILE_MAX_BYTES = 10 * 1024 * 1024;
async function verify(bytes: Uint8Array, mime: string, name: string) {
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
const dto = (a: {
  id: string;
  name: string;
  mimeType: string;
  size: number;
}) => ({
  ...a,
  url: `/api/admin/internal-chat/files/${encodeURIComponent(a.id)}`,
});
export async function uploadChatFile(
  conversationId: string,
  actor: ChatActor,
  input: { id: string; name: string; mimeType: string; bytes: Uint8Array },
) {
  await assertChatConversation(prisma, conversationId, actor);
  const name =
    input.name.replace(/[\x00-\x1f\x7f]/g, "").slice(0, 180) || "Tệp đính kèm";
  const verified = await verify(input.bytes, input.mimeType, name),
    checksum = createHash("sha256").update(verified.bytes).digest("hex");
  // Existing private-work namespace rejects public signing, browsing and website copy.
  // Chat owns its own subdirectory and authorizes every read; no media bindings change.
  const key = `media/work/internal-chat/${conversationId}/${input.id}`;
  const reservation = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`chat-upload:${actor.id}`},0))`;
    const access=await assertChatConversation(tx, conversationId, actor);
    const previous = await tx.internalChatAttachment.findUnique({
      where: { id: input.id },
    });
    if (previous) {
      if (
        previous.uploaderId !== actor.id ||
        previous.conversationId !== conversationId ||
        previous.checksum !== checksum ||
        previous.name !== name ||
        previous.mimeType !== verified.mime
      )
        throw new ChatError("Lần tải đã thay đổi. Hãy chọn tệp lại.", 409);
      if(access.activeMembership?.historyPolicy==="FROM_JOIN"&&previous.uploadMembershipId!==access.activeMembership.id)throw new ChatError("Tệp nháp thuộc lần tham gia trước. Hãy tải lại.",409);
      if(previous.deletionQueuedAt)throw new ChatError("Tệp nháp đã hết hạn. Hãy tải lại.",409);
      return previous.ready ? previous : tx.internalChatAttachment.update({where:{id:previous.id},data:{uploadLeaseUntil:new Date(Date.now()+15*60000)}});
    }
    if (
      (await tx.internalChatAttachment.count({
        where: { conversationId, uploaderId: actor.id, messageId: null, boundAt:null },
      })) >= 16
    )
      throw new ChatError(
        "Bạn đang có nhiều tệp chưa gửi. Hãy bỏ bớt tệp trong bản nháp.",
        409,
      );
    const pending=await tx.internalChatAttachment.aggregate({where:{uploaderId:actor.id,messageId:null,boundAt:null},_sum:{size:true}});
    if((pending._sum.size||0)+verified.bytes.length>64*1024*1024)throw new ChatError("Tệp nháp của bạn vượt 64 MB. Hãy gửi hoặc bỏ bớt tệp.",409);
    return tx.internalChatAttachment.create({
      data: {
        id: input.id,
        conversationId,
        uploaderId: actor.id,
        fileKey: key,
        uploadMembershipId:access.activeMembership?.id||null,
        uploadLeaseUntil:new Date(Date.now()+15*60000),
        checksum,
        name,
        mimeType: verified.mime,
        size: verified.bytes.length,
      },
    });
  });
  if (!reservation.ready) {
    await mediaStorage.write({
      key,
      bytes: verified.bytes,
      contentType: verified.mime,
      cacheControl: "private, no-store",
    });
    const stored = await mediaStorage.stat(key);
    if (stored?.sizeBytes !== verified.bytes.length)
      throw new ChatError("Tệp chưa tải đầy đủ. Vui lòng thử lại.", 503);
    await prisma.$transaction(async (tx) => {
      await assertChatConversation(tx, conversationId, actor);
      const row = await tx.internalChatAttachment.findUnique({
        where: { id: input.id },
      });
      if (!row || row.deletionQueuedAt || row.checksum !== checksum)
        throw new ChatError("Lần tải không còn khả dụng.", 409);
      await tx.internalChatAttachment.update({
        where: { id: input.id },
        data: { ready: true, uploadLeaseUntil:null },
      });
    });
  }
  return dto({
    id: reservation.id,
    name: reservation.name,
    mimeType: reservation.mimeType,
    size: reservation.size,
  });
}
export async function readChatFile(id: string, actor: ChatActor) {
  await assertChatStaff(prisma, actor);
  const row = await prisma.internalChatAttachment.findUnique({ where: { id } });
  if (!row || !row.ready || row.deletionQueuedAt) throw new ChatError("Không tìm thấy tệp.", 404);
  const access=await assertChatConversation(prisma, row.conversationId, actor);
  if(row.messageId&&!await prisma.internalChatMessage.findFirst({where:{id:row.messageId,conversationId:row.conversationId,sequence:{gt:access.visibleAfterSequence}},select:{id:true}}))throw new ChatError("Không tìm thấy tệp.",404);
  if(!row.messageId&&access.activeMembership?.historyPolicy==="FROM_JOIN"&&row.uploadMembershipId!==access.activeMembership.id)throw new ChatError("Không tìm thấy tệp.",404);
  if (!row.messageId && row.uploaderId !== actor.id)
    throw new ChatError("Không tìm thấy tệp.", 404);
  if (
    row.fileKey !== `media/work/internal-chat/${row.conversationId}/${row.id}`
  )
    throw new ChatError("Tệp không còn khả dụng.", 404);
  return { row, stored: await mediaStorage.read(row.fileKey) };
}
export async function removeChatFile(id: string, actor: ChatActor) {
  await assertChatStaff(prisma, actor);
  const row = await prisma.internalChatAttachment.findUnique({ where: { id } });
  if (!row) return { ok: true };
  await assertChatConversation(prisma, row.conversationId, actor);
  if (row.uploaderId !== actor.id || row.messageId || row.boundAt)
    throw new ChatError("Chỉ có thể bỏ tệp chưa gửi của bạn.", 403);
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "InternalChatConversation" WHERE "id"=${row.conversationId} FOR UPDATE`;
    await assertChatConversation(tx, row.conversationId, actor);
    const current=await tx.internalChatAttachment.findFirst({where:{id,uploaderId:actor.id,messageId:null}});
    if(!current)return false;
    await tx.internalChatAttachment.update({where:{id},data:{deletionQueuedAt:new Date(),ready:false}});
    await tx.internalChatStorageDeletion.upsert({where:{attachmentId:id},create:{attachmentId:id,fileKey:row.fileKey},update:{}});
    return true;
  });


  return { ok: true };
}
