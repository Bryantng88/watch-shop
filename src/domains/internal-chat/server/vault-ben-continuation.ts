import type { DB } from "@/server/db/client";
import { ChatError } from "./chat-access";
/** Called under the source room lock. Only the owner's vault may resume a run. */
export async function waitingVaultBenConversation(db: DB, conversationId: string, ownerId: string) {
  const previous = await db.internalChatBenInvocation.findFirst({
    where: { requesterId: ownerId, source: { conversationId, senderId: ownerId } },
    orderBy: { source: { sequence: "desc" } },
    select: { status: true, assistantConversationId: true, replyMessageId: true },
  });
  if (!previous) return null;
  if (["PENDING", "STARTED"].includes(previous.status))
    throw new ChatError("Ben đang xử lý tin trước. Bạn đợi câu trả lời rồi gửi tiếp nhé.", 409);
  if (previous.status !== "COMPLETED" || !previous.replyMessageId || !previous.assistantConversationId) return null;
  const session = await db.customerAssistantConversation.findFirst({
    where: { id: previous.assistantConversationId, ownerId, status: "NEEDS_INFO" },
    select: { id: true },
  });
  return session?.id ?? null;
}
