import type { DB } from "@/server/db/client";
import { participantCanRead, staffWhere, historyFloor } from "./chat-access";

/** Exact chat recipients only: never copy private messages to work administrators. */
export async function queueChatNotifications(
  db: DB,
  input: {
    recipients: Array<{ userId: string; mentioned: boolean }>;
    actorId: string;
    actorName: string;
    messageId: string;
    sequence: string;
    conversationId: string;
    common: boolean;
    groupName?: string;
    body: string;
  },
) {
  if (!input.recipients.length) return;
  const route = `/admin/personal-work?chat=${encodeURIComponent(input.conversationId)}&chatMessage=${encodeURIComponent(input.messageId)}`;
  const rows = input.recipients.map((recipient) => ({
    dedupeKey: `chat:${input.messageId}:${recipient.userId}`,
    userId: recipient.userId,
    type: recipient.mentioned
      ? "INTERNAL_CHAT_MENTION"
      : "INTERNAL_CHAT_MESSAGE",
    title: recipient.mentioned
      ? `${input.actorName} đã nhắc đến bạn`
      : input.common
        ? `Tin nhắn mới trong ${input.groupName || "Vintic"}`
        : `${input.actorName} nhắn riêng cho bạn`,
    message: input.body.slice(0, 180) || "Đã gửi tệp hoặc nghiệp vụ",
    metadata: {
      route,
      internalChatId: input.conversationId,
      chatMessageId: input.messageId,
      chatSequence: input.sequence,
      actorId: input.actorId,
    },
  }));
  await db.notification.createMany({ data: rows, skipDuplicates: true });
  const subscriptions = await db.benPushSubscription.findMany({
    where: { userId: { in: input.recipients.map((r) => r.userId) } },
    select: { userId: true, endpoint: true, updatedAt: true },
  });
  if (subscriptions.length)
    await db.workPushDelivery.createMany({
      data: subscriptions.map((s) => ({
        notificationKey: `chat:${input.messageId}:${s.userId}`,
        userId: s.userId,
        kind: "INTERNAL_CHAT",
        route,
        endpoint: s.endpoint,
        subscriptionVersion: s.updatedAt,
      })),
      skipDuplicates: true,
    });
}

export async function chatNotificationAccess(
  db: DB,
  userId: string,
  conversationId: string,
  messageId?: string,
) {
  const [user, conversation] = await Promise.all([
    db.user.findFirst({
      where: { ...staffWhere, id: userId },
      select: { id: true },
    }),
    db.internalChatConversation.findUnique({ where: { id: conversationId }, include: { memberships: { where: {leftAt:null} } } }),
  ]);
  if(!user||!conversation||!participantCanRead(conversation,userId))return false;
  if(!messageId)return true;
  return Boolean(await db.internalChatMessage.findFirst({where:{id:messageId,conversationId,sequence:{gt:historyFloor(conversation,userId)}},select:{id:true}}));
}
export async function chatPushPresentation(
  db: DB,
  userId: string,
  notification: {
    metadata: unknown;
    title: string;
    message: string;
    isRead: boolean;
  } | null,
) {
  if (!notification || notification.isRead) return null;
  const meta = notification.metadata as {
    internalChatId?: string;
    chatMessageId?: string;
    actorId?: string;
  } | null;
  if (
    !meta?.internalChatId || !meta.chatMessageId ||
    !(await chatNotificationAccess(db, userId, meta.internalChatId, meta.chatMessageId))
  )
    return null;
  const state = await db.internalChatState.findUnique({
    where: {
      conversationId_userId: { conversationId: meta.internalChatId, userId },
    },
    select: { muted: true },
  });
  if (state?.muted) return null;
  return {
    title: notification.title.slice(0, 110),
    body: notification.message.slice(0, 220),
    actor: "",
  };
}

export async function chatNotificationAccessMap(db:DB,userId:string,metas:Array<{internalChatId?:unknown;chatMessageId?:unknown}>) {
 const user=await db.user.findFirst({where:{...staffWhere,id:userId},select:{id:true}});
 const result=new Map<string,boolean>();if(!user)return result;
 const conversationIds=[...new Set(metas.flatMap(m=>typeof m.internalChatId==="string"?[m.internalChatId]:[]))];
 const messageIds=[...new Set(metas.flatMap(m=>typeof m.chatMessageId==="string"?[m.chatMessageId]:[]))];
 const [conversations,messages]=await Promise.all([
  db.internalChatConversation.findMany({where:{id:{in:conversationIds}},include:{memberships:{where:{leftAt:null}}}}),
  db.internalChatMessage.findMany({where:{id:{in:messageIds}},select:{id:true,conversationId:true,sequence:true}}),
 ]);
 for(const meta of metas){const c=conversations.find(c=>c.id===meta.internalChatId),m=messages.find(m=>m.id===meta.chatMessageId);result.set(String(meta.internalChatId)+":"+String(meta.chatMessageId||""),Boolean(c&&m&&m.conversationId===c.id&&participantCanRead(c,userId)&&m.sequence>historyFloor(c,userId)));}
 return result;
}
