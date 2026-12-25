import type { ChatConversation } from "./chat.types";

export type ChatSoundEvent = { id: string; sequence: string; messageId?: string };
export function chatSequence(value: string) {
  return /^\d{1,30}$/.test(value) ? BigInt(value) : BigInt(0);
}

/** First load and reconnect backlogs stay silent; sequence watermarks never regress. */
export class ChatSoundTracker {
  private initialized = false;
  private sequences = new Map<string, bigint>();

  reset() { this.initialized = false; this.sequences.clear(); }

  observe(rooms: ChatConversation[], userId: string, now: number): ChatSoundEvent[] {
    const events: ChatSoundEvent[] = [];
    for (const room of rooms) {
      const latest = chatSequence(room.latestSequence);
      const previous = this.sequences.get(room.id) ?? BigInt(0);
      if (latest > previous) this.sequences.set(room.id, latest);
      if (!this.initialized || latest <= previous) continue;
      const message = room.lastMessage;
      if (!message || !message.senderId || message.senderId === userId || message.isBen || room.isVault || room.muted || room.unreadCount <= 0) continue;
      const age = now - Date.parse(message.createdAt);
      if (!Number.isFinite(age) || age < -5000 || age > 60000) continue;
      events.push({ id: room.id, sequence: room.latestSequence, messageId: message.id });
    }
    this.initialized = true;
    return events;
  }
}
