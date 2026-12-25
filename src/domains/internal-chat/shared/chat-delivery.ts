import type { ChatMessage } from "./chat.types";

export const CHAT_RECEIPT_BATCH_LIMIT = 30;

/** One compact marker per author's latest confirmed message keeps group threads readable. */
export function latestDeliveryMessages(messages: readonly ChatMessage[], userId: string, group: boolean) {
  const authors = new Set<string>(), result: ChatMessage[] = [];
  for (let index = messages.length - 1; index >= 0 && result.length < CHAT_RECEIPT_BATCH_LIMIT; index--) {
    const message = messages[index], sender = message.sender?.id;
    if (!sender || message.ben || message.pending || message.error || message.sequence === "0" || message.recipientSnapshotKnown === false || (!group && sender !== userId) || authors.has(sender)) continue;
    authors.add(sender); result.push(message);
  }
  return result.reverse();
}
