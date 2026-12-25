import type { ChatConversation, ChatPerson } from "./chat.types";

/** Keep past correspondents readable without presenting them as active staff. */
export function chatRosterPeople(people: ChatPerson[], conversations: ChatConversation[], userId: string) {
  const roster = new Map<string, ChatPerson>();
  for (const conversation of conversations) {
    if (conversation.kind === "DIRECT" && conversation.other) {
      roster.set(conversation.other.id, conversation.other);
    }
  }
  // Current bootstrap staff metadata wins over a saved DM's counterpart metadata.
  for (const person of people) roster.set(person.id, person);
  const others = [...roster.values()].filter(person => person.id !== userId);
  const historical = others.filter(person => !person.active);
  const historicalIds = new Set(historical.map(person => person.id));
  return {
    active: others.filter(person => person.active),
    historical,
    historicalUnread: conversations.reduce((count, conversation) => count + (
      conversation.kind === "DIRECT" && conversation.other && historicalIds.has(conversation.other.id)
        ? conversation.unreadCount : 0
    ), 0),
    all: [...roster.values()],
  };
}
