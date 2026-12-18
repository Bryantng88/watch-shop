import type { z } from "zod";
import { prisma } from "@/server/db/client";
import { chatGroupInput } from "../shared/chat-input";
import { assertChatStaff, chatRoster, ChatError, type ChatActor } from "./chat-access";

export async function ensureCommonChat() {
  const common = await prisma.internalChatConversation.upsert({ where: { key: "COMMON" }, update: {}, create: { key: "COMMON", kind: "COMMON", name: "Vintic" } }).catch(error => {
    if ((error as { code?: string }).code !== "P2002") throw error;
    return prisma.internalChatConversation.findUniqueOrThrow({where:{key:"COMMON"}});
  });
  if (!common.membershipConfigured) {
    const people = await chatRoster(prisma);
    await prisma.internalChatConversation.updateMany({ where: { id: common.id, membershipConfigured: false }, data: { membershipConfigured: true, memberIds: people.map(p => p.id), name: common.name || "Vintic" } });
    return prisma.internalChatConversation.findUniqueOrThrow({ where: { id: common.id } });
  }
  return common;
}
export async function updateChatGroup(input: z.infer<typeof chatGroupInput>, actor: ChatActor) {
  return prisma.$transaction(async tx => {
    await assertChatStaff(tx, actor);
    // Check current role membership, not a client flag or an old session role.
    const admin = await tx.user.findFirst({ where: { id: actor.id, isActive: true, roles: { some: { name: "ADMIN" } } }, select: { id: true } });
    if (!admin) throw new ChatError("Chỉ admin được quản lý nhóm.", 403);
    await tx.$queryRaw`SELECT "id" FROM "InternalChatConversation" WHERE "id"=${input.conversationId} FOR UPDATE`;
    const group = await tx.internalChatConversation.findUnique({ where: { id: input.conversationId } });
    if (!group || group.kind !== "COMMON") throw new ChatError("Không tìm thấy nhóm.", 404);
    if (group.settingsVersion !== input.version) throw new ChatError("Nhóm vừa được cập nhật. Hãy tải lại trước khi sửa.", 409);
    const ids = [...new Set(input.memberIds)];
    const people = await chatRoster(tx);
    if (ids.some(id => !people.some(p => p.id === id))) throw new ChatError("Chỉ thêm nhân sự đang hoạt động vào nhóm.");
    if (!ids.includes(actor.id)) throw new ChatError("Admin đang quản lý cần ở lại nhóm.");
    await tx.internalChatConversation.update({ where: { id: group.id }, data: { name: input.name, memberIds: ids, membershipConfigured: true, settingsVersion: { increment: 1 } } });
    return { id: group.id };
  });
}
