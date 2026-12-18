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
  id: true,
  name: true,
  avatarUrl: true,
  isActive: true,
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
    firstUserId: string | null;
    secondUserId: string | null;
  },
  userId: string,
) {
  return (
    (conversation.kind === "COMMON" &&
      Boolean(conversation.memberIds?.includes(userId))) ||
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
  });
  if (!conversation || !participantCanRead(conversation, actor.id))
    throw new ChatError("Không tìm thấy cuộc hội thoại.", 404);
  return conversation;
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
