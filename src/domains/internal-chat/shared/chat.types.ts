export type ChatPerson = {
  id: string;
  name: string;
  avatarUrl: string | null;
  active: boolean;
};
export type ChatReferenceInput = {
  type: "WORK" | "WATCH" | "ORDER" | "SERVICE";
  id: string;
};
export type ChatReference = ChatReferenceInput & {
  title: string;
  href: string | null;
  available: boolean;
};
export type ChatAttachment = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  url: string;
};
export type ChatMessage = {
  id: string;
  sequence: string;
  conversationId: string;
  sender: ChatPerson | null;
  requestId: string;
  body: string;
  createdAt: string;
  mentionedUserIds: string[];
  references: ChatReference[];
  replyTo: { id: string; body: string; senderName: string } | null;
  attachments: ChatAttachment[];
  pending?: boolean;
  error?: string;
};
export type ChatConversation = {
  memberIds?: string[];
  id: string;
  kind: "COMMON" | "DIRECT";
  name: string;
  other: ChatPerson | null;
  latestSequence: string;
  lastReadSequence: string;
  muted: boolean;
  unreadCount: number;
  lastMessage: { senderName: string; body: string; createdAt: string } | null;
};
export type ChatGroupSettings = { id: string; name: string; memberIds: string[]; version: number };
export type ChatBootstrap = {
  managedGroup?: ChatGroupSettings | null;
  userId: string;
  people: ChatPerson[];
  conversations: ChatConversation[];
};
export type ChatReadState = {
  userId: string;
  sequence: string;
  readAt: string | null;
};
export type ChatMessagePage = {
  items: ChatMessage[];
  hasOlder: boolean;
  hasNewer: boolean;
  readStates: ChatReadState[];
  recipientIds: string[];
};
export type ChatReceipt = {
  person: ChatPerson;
  readAt: string | null;
  seen: boolean;
};
export type ChatDraft = {
  body: string;
  mentions: string[];
  references: ChatReferenceInput[];
  attachments: ChatAttachment[];
  replyTo: ChatMessage["replyTo"];
};
export const emptyChatDraft = (): ChatDraft => ({
  body: "",
  mentions: [],
  references: [],
  attachments: [],
  replyTo: null,
});

export type ChatReferenceSearchResult = ChatReferenceInput & { title: string; code: string | null };
