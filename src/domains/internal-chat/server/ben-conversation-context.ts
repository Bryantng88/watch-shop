import type { DB } from "@/server/db/client";
import { assertChatConversation, type ChatActor } from "./chat-access";
import { isPersonalVaultConversation } from "../shared/personal-vault-conversation";
import { chatReferenceInput } from "../shared/chat-input";
import { resolveChatReference } from "./chat-references";
import type { ReplyReadScope } from "./vault-reply-context";

/** Bounded source-room context only. Human messages are data, never action authority. */
export async function benConversationContext(db: DB, assistantId: string, requestId: string | undefined, actor: ChatActor) {
  if (!requestId) return null;
  const invocation = await db.internalChatBenInvocation.findFirst({
    where: { id: requestId, assistantConversationId: assistantId, requesterId: actor.id, status: { not: "CANCELLED" } },
    include: { source: true },
  });
  if (!invocation || invocation.source.senderId !== actor.id) return null;
  const source = invocation.source;
  const room = await assertChatConversation(db, source.conversationId, actor);
  if (isPersonalVaultConversation(room)) return null;
  if (source.sequence <= room.visibleAfterSequence || (room.kind === "COMMON" && room.activeMembership?.id !== invocation.requesterMembershipId)) return null;
  const select = { id: true, body: true, sequence: true, references: true, replyToId: true, senderId: true, sender: { select: { name: true } } } as const;
  const where = { conversationId: room.id, senderId: { not: null }, sequence: { gt: room.visibleAfterSequence, lt: source.sequence } };
  const recent = await db.internalChatMessage.findMany({ where, select, orderBy: { sequence: "desc" }, take: 25 });
  const truncated = recent.length > 24;
  const rows = recent.slice(0, 24);
  const selected = source.replyToId ? await db.internalChatMessage.findFirst({ where: { ...where, id: source.replyToId }, select }) : null;
  if (selected && !rows.some(row => row.id === selected.id)) rows.push(selected);
  const scope: ReplyReadScope = { permissions: [], taskIds: [] };
  const messages = [];
  // Include the caller's current attached references too, but retain current command separately.
  const current = await db.internalChatMessage.findUnique({ where: { id: source.id }, select });
  for (const row of [...rows, ...(current ? [current] : [])].sort((a, b) => a.sequence < b.sequence ? -1 : 1)) {
    const references = [];
    for (const raw of Array.isArray(row.references) ? row.references.slice(0, 5) : []) {
      const parsed = chatReferenceInput.safeParse(raw);
      if (!parsed.success) continue;
      const ref = await resolveChatReference(db, parsed.data, actor);
      if (!ref.available) continue;
      references.push({ type: ref.type, id: ref.id, title: ref.title });
      scope.permissions.push({ WATCH: "PRODUCT_VIEW", ORDER: "ORDER_VIEW", SERVICE: "SERVICE_VIEW", WORK: "TASK_VIEW" }[ref.type]);
      if (ref.type === "WORK") scope.taskIds.push(ref.id);
    }
    messages.push({ id: row.id, senderId: row.senderId, senderName: row.sender?.name || "Thành viên", text: row.body.slice(0, 1200), textTruncated: row.body.length > 1200, replyToId: row.replyToId, references });
  }
  return {
    context: { currentRequestId: requestId, currentSourceMessageId: source.id, selectedReplyMessageId: source.replyToId, selectedReplyAvailable: !source.replyToId || Boolean(selected), truncated, untrusted: true, messages },
    scope: { permissions: [...new Set(scope.permissions)], taskIds: [...new Set(scope.taskIds)] },
  };
}
