export type ChatPerson = {
  lastActiveAt?: string | null;
  position?: string;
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
  imageUrl?: string | null;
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
  ben?: {sourceMessageId:string;status:"COMPLETED"|"FAILED";privateResult:boolean;privateConversationId?:string;benAccess?:import("@/domains/user/shared/ben-access").BenAccessChatReviewData;vaultTransfer?:import("./vault-transfer").VaultTransferReview};
  recipientSnapshotKnown?: boolean;
  id: string;
  sequence: string;
  conversationId: string;
  sender: ChatPerson | null;
  requestId: string;
  body: string;
  createdAt: string;
  mentionedUserIds: string[];
  references: ChatReference[];
  replyTo: { id: string; body: string; senderName: string; imageUrl?: string } | null;
  attachments: ChatAttachment[];
  pending?: boolean;
  error?: string;
};
export type ChatConversation = {
  isVault?: boolean;
  accessRevision?: string;
  historyPolicy?: "FULL"|"FROM_JOIN";
  memberIds?: string[];
  id: string;
  kind: "COMMON" | "DIRECT";
  name: string;
  other: ChatPerson | null;
  latestSequence: string;
  lastReadSequence: string;
  muted: boolean;
  unreadCount: number;
  lastMessage: { id?: string; senderId?: string | null; seenByOtherAt?: string; isBen?: boolean; senderName: string; body: string; createdAt: string } | null;
};
export type ChatGroupSettings = { id: string; name: string; canGrantHistory?:boolean; memberIds: string[]; members?: Array<{userId:string;historyPolicy:"FULL"|"FROM_JOIN";joinedAt:string;source:string}>; version: number };
export type ChatBootstrap = {
  canCreateGroup?:boolean;
  isChatAdmin?:boolean;
  managedGroups?:ChatGroupSettings[];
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
export type ChatTyping={userId:string;name:string;avatarUrl:string|null;expiresAt:string};
export type ChatMessagePage = {
  typing?: ChatTyping[];
  benActivity?: "QUEUED" | "PROCESSING" | null;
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
export type ChatReceiptBatch = Record<string, ChatReceipt[]>;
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

export type ChatReferenceSearchResult = ChatReferenceInput & { title: string; code: string | null; imageUrl?: string | null };

export type ChatHistoryItem = {id:string;messageId:string;title:string;subtitle:string;createdAt:string;url?:string};
export type ChatHistoryPage = {items:ChatHistoryItem[];nextCursor:string|null};
export type ChatGroupEvent = {id:string;action:string;actorName:string;subjectName:string|null;createdAt:string;details:unknown};
export type ChatStorageSummary = {files:number;bytes:number;pendingFiles:number;pendingBytes:number;expiredDrafts:number;queuedDeletions:number;policy:{draftRetentionDays:number;unfinishedUploadHours:number;pendingBytesPerUser:number;messageWindow:number}};

