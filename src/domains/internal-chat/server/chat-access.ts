import type { DB } from "@/server/db/client";
import type { Prisma } from "@prisma/client";
export class ChatError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export type ChatActor = { id: string; roles: string[]; permissions: string[] };
export const staffWhere = {
  isActive: true,
  customer: { is: null },
  vendorTechnicalAccount: { is: null },
  OR: [
    { roles: { some: { name: "ADMIN" } } },
    { roles: { some: { permissions: { some: {} } } } },
  ],
} satisfies Prisma.UserWhereInput;
export const personSelect = {
  roles: {select:{name:true}},
  id: true,
  name: true,
  avatarUrl: true,
  isActive: true,
  lastActiveAt: true,
} as const;
export async function assertChatStaff(db: DB, actor: ChatActor) {
  const user = await db.user.findFirst({
    where: { ...staffWhere, id: actor.id },
    select: personSelect,
  });
  if (!user)
    throw new ChatError(
      "Chat nội bộ chỉ dành cho nhân sự đang hoạt động.",
      403,
    );
  return user;
}
export function participantCanRead(
  conversation: {
    kind: string;
    membershipConfigured?: boolean;
    memberIds?: string[];
    memberships?: Array<{userId:string;leftAt:Date|null;visibleAfterSequence:bigint;id:string}>;
    firstUserId: string | null;
    secondUserId: string | null;
  },
  userId: string,
) {
  return (
    (conversation.kind === "COMMON" &&
      Boolean(conversation.memberships?.some(m => m.userId === userId && !m.leftAt))) ||
    (conversation.kind === "DIRECT" &&
      (conversation.firstUserId === userId ||
        conversation.secondUserId === userId))
  );
}
export async function assertChatConversation(
  db: DB,
  id: string,
  actor: ChatActor,
) {
  await assertChatStaff(db, actor);
  const conversation = await db.internalChatConversation.findUnique({
    where: { id },
    include: { memberships: { where: { leftAt: null } } },
  });
  if (!conversation || !participantCanRead(conversation, actor.id))
    throw new ChatError("Không tìm thấy cuộc hội thoại.", 404);
  return { ...conversation, activeMembership: conversation.memberships.find(m=>m.userId===actor.id)||null, visibleAfterSequence: historyFloor(conversation, actor.id), accessRevision: conversation.kind === "DIRECT" ? "direct" : `${conversation.memberships.find(m=>m.userId===actor.id)!.id}:${historyFloor(conversation,actor.id)}` };
}
export async function chatRoster(db: DB) {
  const rows = await db.user.findMany({
    where: staffWhere,
    select: personSelect,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: 501,
  });
  if (rows.length > 500)
    throw new ChatError("Danh sách nhân sự quá lớn để tải trong một lần.", 503);
  return rows;
}
export function directChatKey(a: string, b: string) {
  if (a === b) throw new ChatError("Chọn một người khác để nhắn riêng.");
  const pair = [a, b].sort();
  return {
    key: `DIRECT:${pair[0]}:${pair[1]}`,
    firstUserId: pair[0],
    secondUserId: pair[1],
  };
}

export function historyFloor(conversation: {kind:string; memberships?: Array<{userId:string;visibleAfterSequence:bigint;leftAt:Date|null}>}, userId:string) {
 return conversation.kind === "DIRECT" ? BigInt(0) : conversation.memberships?.find(m=>m.userId===userId&&!m.leftAt)?.visibleAfterSequence ?? BigInt("9223372036854775807");
}
export async function assertChatAdmin(db:DB,actor:ChatActor) {
 const person=await assertChatStaff(db,actor);
 if(!await db.user.findFirst({where:{id:actor.id,isActive:true,roles:{some:{name:"ADMIN"}}},select:{id:true}})) throw new ChatError("Chỉ admin được quản lý nhóm và lưu trữ.",403);
 return person;
}

