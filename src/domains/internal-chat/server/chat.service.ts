import {chatMentionIds} from "../shared/chat-mentions";
import { CHAT_RECEIPT_BATCH_LIMIT } from "../shared/chat-delivery";
import { CHAT_ATTACHMENT_LIMIT } from "../shared/chat-limits";
import { chatReplyPreview } from "../shared/chat-reply-preview";
import { recordChatActivity } from "./chat-presence.service";
import {chatTypingPeople} from "./chat-typing.service";
import {waitingVaultBenConversation} from "./vault-ben-continuation";
import {ensurePersonalVaultConversation} from "./personal-vault.service";
import {isPersonalVaultConversation} from "../shared/personal-vault-conversation";
import { benChatCommand } from "../shared/ben-mention";
import { projectChatBenReplies } from "./chat-ben.service";
import { ensureCommonChat } from "./chat-group.service";
import { chatGroupRights } from "./chat-group-access";
import { searchChatReferences } from "./chat-reference-search";
import { chatPosition } from "../shared/chat-presentation";
import { createHash } from "node:crypto";
import type { z } from "zod";
import { prisma } from "@/server/db/client";
import { chatReferenceInput, sendChatInput } from "../shared/chat-input";
import type {
  ChatBootstrap,
  ChatMessagePage,
  ChatPerson,
  ChatReceiptBatch,
  ChatReferenceInput,
} from "../shared/chat.types";
import {
  assertChatConversation,
  assertChatStaff,
  chatRoster,
  ChatError,
  directChatKey,
  personSelect,
  participantCanRead,
  historyFloor,
  type ChatActor,
} from "./chat-access";
import { resolveChatReference } from "./chat-references";
import { queueChatNotifications } from "./chat-notifications";

async function ensureConversation(data: {
  key: string;
  kind: "COMMON" | "DIRECT";
  firstUserId?: string;
  secondUserId?: string;
}) {
  try {
    return await prisma.internalChatConversation.upsert({
      where: { key: data.key },
      update: {},
      create: data,
    });
  } catch (error) {
    if ((error as { code?: string }).code !== "P2002") throw error;
    return prisma.internalChatConversation.findUniqueOrThrow({
      where: { key: data.key },
    });
  }
}

export const chatPerson = (user: {
  roles?: Array<{name:string}>;
  id: string;
  name: string | null;
  avatarUrl: string | null;
  isActive: boolean;
  lastActiveAt?: Date | null;
}): ChatPerson => ({
  id: user.id,
  name: user.name || "Thành viên",
  avatarUrl: user.avatarUrl,
  active: user.isActive,
  lastActiveAt: user.lastActiveAt?.toISOString() ?? null,
  ...(user.roles?.length?{position:chatPosition(user.roles)}:{}),
});
export async function chatBootstrap(actor: ChatActor): Promise<ChatBootstrap> {
  await assertChatStaff(prisma, actor);
  const common = await ensureCommonChat();
  await ensurePersonalVaultConversation(actor);
  const rights=await chatGroupRights(prisma,actor);
  const manageable=rights.canCreate?await prisma.internalChatConversation.findMany({where:{kind:"COMMON",...(rights.admin?{}:{createdByUserId:actor.id})},include:{memberships:{where:{leftAt:null}}},orderBy:{createdAt:"desc"},take:500}):[];
  const conversations = await prisma.internalChatConversation.findMany({
    where: {
      OR: [
        { kind:"COMMON", memberships: { some: { userId: actor.id, leftAt: null } } },
        { firstUserId: actor.id },
        { secondUserId: actor.id },
      ],
    },
    include: {
      memberships: { where: { leftAt: null } },
      states: { where: { userId: actor.id } },
      messages: {
        orderBy: { sequence: "desc" },
        take: 1,
        select: {
          id: true,
          sequence: true,
          senderId: true,
          benReply: {select:{id:true}},
          body: true,
          createdAt: true,
          sender: { select: { name: true } },
        },
      },
    },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    take: 501,
  });
  const ids = conversations
    .map((c) => (c.firstUserId === actor.id ? c.secondUserId : c.firstUserId))
    .filter((id): id is string => Boolean(id));
  const directPreviews = conversations.flatMap(c => {
    const message = c.messages[0];
    const otherId = c.firstUserId === actor.id ? c.secondUserId : c.firstUserId;
    return c.kind === "DIRECT" && !isPersonalVaultConversation(c) && otherId && otherId !== actor.id &&
      message && message.senderId === actor.id && !message.benReply && message.sequence > historyFloor(c, actor.id)
      ? [{ messageId: message.id, userId: otherId }] : [];
  });
  const [people, others, counts, previewReceipts] = await Promise.all([
    chatRoster(prisma),
    prisma.user.findMany({ where: { id: { in: ids } }, select: personSelect }),
    prisma.internalChatMessage.groupBy({
      by: ["conversationId"],
      where: {
        AND: [
          { OR: [{ senderId: null }, { senderId: { not: actor.id } }] },
          {
            OR: conversations.map((c) => ({
              conversationId: c.id,
              sequence: { gt: (c.states[0]?.lastReadSequence ?? BigInt(0)) > historyFloor(c,actor.id) ? c.states[0]!.lastReadSequence : historyFloor(c,actor.id) },
            })),
          },
        ],
      },
      _count: { _all: true },
    }),
    directPreviews.length ? prisma.internalChatRecipient.findMany({
      where: { OR: directPreviews, readAt: { not: null } },
      select: { messageId: true, userId: true, readAt: true },
      take: 501,
    }) : Promise.resolve([]),
  ]);
  const previewReads = new Map(previewReceipts.map(row => [`${row.messageId}:${row.userId}`, row.readAt]));
  const users = new Map(others.map((u) => [u.id, u])),
    unread = new Map(counts.map((c) => [c.conversationId, c._count._all]));
  return {
    userId: actor.id,
    canCreateGroup:rights.canCreate,
    isChatAdmin:rights.admin,
    managedGroups:manageable.map(group=>({id:group.id,name:group.name||"Nhóm",canGrantHistory:rights.admin,memberIds:group.memberships.map(m=>m.userId),members:group.memberships.map(m=>({userId:m.userId,historyPolicy:m.historyPolicy as "FULL"|"FROM_JOIN",joinedAt:m.joinedAt.toISOString(),source:m.source})),version:group.settingsVersion})),
    managedGroup: rights.admin ? { id: common.id, name: common.name || "Vintic", memberIds: common.memberships.map(m=>m.userId), members: common.memberships.map(m=>({userId:m.userId,historyPolicy:m.historyPolicy as "FULL"|"FROM_JOIN",joinedAt:m.joinedAt.toISOString(),source:m.source})), version: common.settingsVersion } : null,
    people: people.map(chatPerson),
    conversations: conversations.map((c) => {
      const otherId =
        c.firstUserId === actor.id ? c.secondUserId : c.firstUserId;
      const other = otherId ? users.get(otherId) : null;
      const message = c.messages[0]?.sequence > historyFloor(c,actor.id) ? c.messages[0] : undefined;
      return {
        id: c.id,
        isVault: isPersonalVaultConversation(c),
        kind: c.kind,
        memberIds: c.kind === "COMMON" ? c.memberships.map(m=>m.userId) : undefined,
        accessRevision: c.kind === "DIRECT" ? "direct" : `${c.memberships.find(m=>m.userId===actor.id)!.id}:${historyFloor(c,actor.id)}`,
        historyPolicy: c.kind === "DIRECT" ? "FULL" : c.memberships.find(m=>m.userId===actor.id)!.historyPolicy as "FULL"|"FROM_JOIN",
        name: isPersonalVaultConversation(c) ? "Kho riêng" : c.kind === "COMMON" ? c.name || "Vintic" : other?.name || "Thành viên",
        other: other
          ? {
              ...chatPerson(other),
              active: people.some((person) => person.id === other.id),
            }
          : null,
        latestSequence: String(c.latestSequence),
        lastReadSequence: String((c.states[0]?.lastReadSequence ?? BigInt(0)) > historyFloor(c,actor.id) ? c.states[0]!.lastReadSequence : historyFloor(c,actor.id)),
        muted: c.states[0]?.muted ?? false,
        unreadCount: unread.get(c.id) || 0,
        lastMessage: message
          ? {
              id: message.id,
              body: message.body.slice(0, 180),
              senderId: message.senderId,
              seenByOtherAt: previewReads.get(`${message.id}:${otherId}`)?.toISOString(),
              isBen: Boolean(message.benReply),
              senderName: message.benReply ? "Ben" : message.sender?.name || "Thành viên",
              createdAt: message.createdAt.toISOString(),
            }
          : null,
      };
    }),
  };
}
export async function openDirectChat(userId: string, actor: ChatActor) {
  await assertChatStaff(prisma, actor);
  await assertChatStaff(prisma, { ...actor, id: userId });
  const pair = directChatKey(actor.id, userId);
  const conversation = await ensureConversation({ ...pair, kind: "DIRECT" });
  return { id: conversation.id };
}
function parseSequence(value: string | undefined) {
  if (!value) return undefined;
  if (!/^\d{1,19}$/.test(value))
    throw new ChatError("Mốc tin nhắn không hợp lệ.");
  const n = BigInt(value);
  if (n > BigInt("9223372036854775807"))
    throw new ChatError("Mốc tin nhắn không hợp lệ.");
  return n;
}
export async function chatMessages(
  id: string,
  actor: ChatActor,
  options: { before?: string; after?: string; around?: string } = {},
): Promise<ChatMessagePage> {
  const conversation = await assertChatConversation(prisma, id, actor);
  if (options.before && options.after)
    throw new ChatError("Chọn một mốc tải tin nhắn.");
  let before = parseSequence(options.before);
  const after = parseSequence(options.after);
  if (options.around) {
    if (options.before || options.after)
      throw new ChatError("Mốc tin nhắn không hợp lệ.");
    const target = await prisma.internalChatMessage.findFirst({
      where: { id: options.around, conversationId: id, sequence: { gt: conversation.visibleAfterSequence } },
      select: { sequence: true },
    });
    if (!target) throw new ChatError("Không tìm thấy tin nhắn.", 404);
    before = target.sequence + BigInt(1);
  }
  const rows = await prisma.internalChatMessage.findMany({
    where: {
      conversationId: id,
      AND: [{ sequence: { gt: conversation.visibleAfterSequence } }],
      ...(before !== undefined
        ? { sequence: { lt: before } }
        : after !== undefined
          ? { sequence: { gt: after } }
          : {}),
    },
    include: {
      sender: { select: personSelect },
      attachments: { where: { ready: true, deletionQueuedAt: null } },
      replyTo: {
        select: {
          id: true,
          conversationId: true,
          sequence: true,
          body: true,
          references: true,
          attachments: {
            where: { ready: true, deletionQueuedAt: null },
            select: { id: true, name: true, mimeType: true },
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            take: CHAT_ATTACHMENT_LIMIT,
          },
          sender: { select: { name: true } },
        },
      },
    },
    orderBy: { sequence: after !== undefined ? "asc" : "desc" },
    take: 31,
  });
  const page = rows.slice(0, 30);
  if (after === undefined) page.reverse();
  const participants =
    conversation.kind === "COMMON"
      ? (await chatRoster(prisma)).filter(p => participantCanRead(conversation, p.id))
      : await prisma.user.findMany({
          where: {
            id: { in: [conversation.firstUserId!, conversation.secondUserId!] },
          },
          select: personSelect,
        });
  const recipientIds = participants.map((p) => p.id);
  const states = await prisma.internalChatState.findMany({
    where: { conversationId: id, userId: { in: recipientIds } },
    select: { userId: true, lastReadSequence: true, lastReadAt: true },
  });
  const referenceMap = new Map<
    string,
    ReturnType<typeof resolveChatReference>
  >();
  const references = (raw: unknown) => {
    const parsed = chatReferenceInput.array().max(5).safeParse(raw);
    return parsed.success ? parsed.data : [];
  };
  for (const row of page) {
    const quote = row.replyTo?.conversationId === id && row.replyTo.sequence > conversation.visibleAfterSequence ? row.replyTo : null;
    for (const source of quote ? [row, quote] : [row]) for (const ref of references(source.references)) {
      const key = ref.type + ":" + ref.id;
      if (!referenceMap.has(key))
        referenceMap.set(key, resolveChatReference(prisma, ref, actor));
    }
  }
  const [benReplies,benRequest,typing]=await Promise.all([projectChatBenReplies(page.map(m=>m.id),conversation,actor),prisma.internalChatBenInvocation.findFirst({
    where:{requesterId:actor.id,status:{in:["PENDING","STARTED"]},source:{conversationId:id,senderId:actor.id,sequence:{gt:conversation.visibleAfterSequence}},...(conversation.kind==="COMMON"?{requesterMembershipId:conversation.activeMembership?.id||null}:{})},
    select:{status:true,assistantConversationId:true},orderBy:{source:{sequence:"desc"}},
  }),chatTypingPeople(conversation,actor)]);
  const benRunning=benRequest?.assistantConversationId?await prisma.customerAssistantConversation.findFirst({where:{id:benRequest.assistantConversationId,ownerId:actor.id,status:"RUNNING"},select:{id:true}}):null;
  return {
    typing,
    benActivity:benRunning?"PROCESSING":benRequest?"QUEUED":null,
    readStates: states.map((s) => ({
      userId: s.userId,
      sequence: String(s.lastReadSequence),
      readAt: s.lastReadAt?.toISOString() || null,
    })),
    recipientIds,
    items: await Promise.all(
      page.map(async (m) => {
        const quote = m.replyTo?.conversationId === id && m.replyTo.sequence > conversation.visibleAfterSequence ? m.replyTo : null;
        const preview = quote ? chatReplyPreview({
          body: quote.body,
          references: await Promise.all(references(quote.references).map(ref => referenceMap.get(ref.type + ":" + ref.id)!)),
          attachments: quote.attachments.map(file => ({ ...file, url: `/api/admin/internal-chat/files/${encodeURIComponent(file.id)}` })),
        }) : null;
        return {
          id: m.id,
          sequence: String(m.sequence),
          conversationId: id,
          requestId: m.requestId,
          recipientSnapshotKnown: m.recipientSnapshotKnown,
          sender: m.sender ? chatPerson(m.sender) : null,
          body: benReplies.get(m.id)?.body ?? m.body,
          ben: benReplies.get(m.id)?.ben,
          createdAt: m.createdAt.toISOString(),
          mentionedUserIds: m.mentionedUserIds,
          references: await Promise.all(
            references(m.references).map(
              (ref) => referenceMap.get(ref.type + ":" + ref.id)!,
            ),
          ),
          replyTo:
            quote && preview
              ? {
                  id: quote.id,
                  body: preview.text,
                  senderName: quote.sender?.name || "Thành viên",
                  ...(preview.imageUrl ? { imageUrl: preview.imageUrl } : {}),
                }
              : null,
          attachments: m.attachments.map((a) => ({
            id: a.id,
            name: a.name,
            mimeType: a.mimeType,
            size: a.size,
            url: `/api/admin/internal-chat/files/${encodeURIComponent(a.id)}`,
          })),
        };
      }),
    ),
    hasOlder: after === undefined && rows.length > 30,
    hasNewer: options.around
      ? Boolean(
          page.at(-1) && page.at(-1)!.sequence < conversation.latestSequence,
        )
      : after !== undefined && rows.length > 30,
  };
}
export async function sendChat(
  raw: z.input<typeof sendChatInput>,
  actor: ChatActor,
) {
  const input = sendChatInput.parse(raw);
  const normalized = {
    ...input,
    mentions: [...new Set(input.mentions)].sort(),
    attachmentIds: [...new Set(input.attachmentIds)].sort(),
    replyToId: input.replyToId || null,
  };
  const hash = createHash("sha256")
    .update(JSON.stringify(normalized))
    .digest("hex");
  await assertChatConversation(prisma, input.conversationId, actor);
  return prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "InternalChatConversation" WHERE "id"=${input.conversationId} FOR UPDATE`;
      const conversation = await assertChatConversation(
          tx,
          input.conversationId,
          actor,
        ),
        sender = await assertChatStaff(tx, actor);
      await recordChatActivity(tx, actor);
      const previous = await tx.internalChatMessage.findUnique({
        where: {
          senderId_requestId: {
            senderId: actor.id,
            requestId: input.requestId,
          },
        },
      });
      if (previous) {
        if (
          previous.requestHash !== hash ||
          previous.conversationId !== input.conversationId
        )
          throw new ChatError("Mã gửi đã được sử dụng cho nội dung khác.", 409);
        return { id: previous.id, sequence: String(previous.sequence) };
      }
      const privateVault=isPersonalVaultConversation(conversation);
      const continuationId=privateVault?await waitingVaultBenConversation(tx,conversation.id,actor.id):null;
      const benCommand=benChatCommand(input.body,privateVault);
      if(benCommand!==null&&benCommand.length>4000)throw new ChatError("Câu lệnh cho Ben tối đa 4.000 ký tự.");
      if(privateVault&&(input.references.length||input.mentions.length))throw new ChatError("Kho riêng chỉ dành cho bạn và Ben; không gắn nghiệp vụ hay nhắc người khác.");
      const resolved = await Promise.all(
        input.references.map((ref) => resolveChatReference(tx, ref, actor)),
      );
      if (resolved.some((ref) => !ref.available))
        throw new ChatError(
          "Có nghiệp vụ bạn không còn quyền xem. Hãy bỏ thẻ đó trước khi gửi.",
          403,
        );
      if (
        (await tx.internalChatMessage.count({
          where: {
            senderId: actor.id,
            createdAt: { gte: new Date(Date.now() - 60000) },
          },
        })) >= 60
      )
        throw new ChatError("Bạn gửi hơi nhanh. Thử lại sau một chút.", 429);
      const roster = await chatRoster(tx),
        participants =
          conversation.kind === "COMMON"
            ? roster.filter(p => participantCanRead(conversation, p.id))
            : roster.filter(
                (u) =>
                  u.id === conversation.firstUserId ||
                  u.id === conversation.secondUserId,
              );
      if (conversation.kind === "DIRECT" && participants.length !== (privateVault?1:2))
        throw new ChatError(
          "Người nhận hiện không còn hoạt động. Cuộc hội thoại chỉ được xem.",
          409,
        );
      if (
        normalized.mentions.some((id) => !participants.some((p) => p.id === id))
      )
        throw new ChatError("Chỉ nhắc người trong cuộc hội thoại.");
      if (
        input.replyToId &&
        !(await tx.internalChatMessage.findFirst({
          where: { id: input.replyToId, conversationId: conversation.id, sequence: { gt: conversation.visibleAfterSequence } },
          select: { id: true },
        }))
      )
        throw new ChatError(
          "Tin nhắn được trả lời không thuộc cuộc hội thoại.",
        );
      const mentions = privateVault ? [] : chatMentionIds(input.body, participants, normalized.mentions);
      const attachments = await tx.internalChatAttachment.findMany({
        where: {
          id: { in: normalized.attachmentIds },
          conversationId: conversation.id,
          uploaderId: actor.id,
          messageId: null,
          boundAt: null,
          ready: true,
          deletionQueuedAt: null,
          ...(conversation.activeMembership?.historyPolicy === "FROM_JOIN" ? { uploadMembershipId: conversation.activeMembership.id } : {}),
        },
      });
      if (attachments.length !== normalized.attachmentIds.length)
        throw new ChatError(
          "Tệp đính kèm chưa sẵn sàng hoặc thuộc cuộc hội thoại khác.",
        );
      const message = await tx.internalChatMessage.create({
        data: {
          conversationId: conversation.id,
          senderId: actor.id,
          requestId: input.requestId,
          requestHash: hash,
          recipientSnapshotKnown: true,
          body: input.body,
          mentionedUserIds: mentions,
          references: input.references,
          replyToId: input.replyToId || null,
        },
      });
      if(benCommand!==null||continuationId)await tx.internalChatBenInvocation.create({data:{sourceMessageId:message.id,requesterId:actor.id,requesterMembershipId:conversation.activeMembership?.id||null,...(continuationId?{assistantConversationId:continuationId}:{})}});
      await tx.internalChatRecipient.createMany({data:participants.filter(p=>p.id!==actor.id).map(p=>({messageId:message.id,userId:p.id,nameSnapshot:p.name||"Thành viên"}))});
      if (attachments.length)
        await tx.internalChatAttachment.updateMany({
          where: { id: { in: normalized.attachmentIds }, messageId: null },
          data: { messageId: message.id, boundAt: new Date() },
        });
      await tx.internalChatConversation.update({
        where: { id: conversation.id },
        data: { latestSequence: message.sequence },
      });
      const muted = await tx.internalChatState.findMany({
          where: { conversationId: conversation.id, muted: true },
          select: { userId: true },
        }),
        silent = new Set(muted.map((s) => s.userId));
      await queueChatNotifications(tx, {
        recipients: participants
          .filter((p) => p.id !== actor.id && !silent.has(p.id))
          .map((p) => ({
            userId: p.id,
            mentioned: mentions.includes(p.id),
          })),
        actorId: actor.id,
        actorName: sender.name || "Thành viên",
        messageId: message.id,
        sequence: String(message.sequence),
        conversationId: conversation.id,
        common: conversation.kind === "COMMON",
        groupName: conversation.name || "Vintic",
        body: input.body,
      });
      await tx.internalChatState.updateMany({where:{conversationId:conversation.id,userId:actor.id},data:{typingUntil:null,typingSessionId:null,typingMembershipId:null}});
      return { id: message.id, sequence: String(message.sequence) };
    },
    { timeout: 30000 },
  );
}
export async function markChatRead(
  conversationId: string,
  messageId: string,
  actor: ChatActor,
) {
  return prisma.$transaction(async (tx) => {
    const access = await assertChatConversation(tx, conversationId, actor);
    const message = await tx.internalChatMessage.findFirst({
      where: { id: messageId, conversationId, sequence: { gt: access.visibleAfterSequence } },
      select: { sequence: true },
    });
    if (!message) throw new ChatError("Không tìm thấy tin nhắn.", 404);
    await recordChatActivity(tx, actor);
    await tx.internalChatState.createMany({
      data: [{ conversationId, userId: actor.id }],
      skipDuplicates: true,
    });
    await tx.internalChatState.updateMany({
      where: {
        conversationId,
        userId: actor.id,
        lastReadSequence: { lte: message.sequence },
      },
      data: { lastReadSequence: message.sequence, lastReadAt: new Date() },
    });
    await tx.internalChatRecipient.updateMany({where:{userId:actor.id,readAt:null,message:{conversationId,sequence:{gt:access.visibleAfterSequence,lte:message.sequence}}},data:{readAt:new Date()}});
    const notifications = await tx.notification.findMany({
      where: {
        userId: actor.id,
        isRead: false,
        type: { in: ["INTERNAL_CHAT_MESSAGE", "INTERNAL_CHAT_MENTION"] },
        metadata: { path: ["internalChatId"], equals: conversationId },
      },
      select: { id: true, metadata: true },
      orderBy: { createdAt: "asc" },
      take: 1000,
    });
    const ids = notifications
      .filter((n) => {
        const m = n.metadata as { chatSequence?: string } | null;
        return Boolean(
          m?.chatSequence &&
            /^\d+$/.test(m.chatSequence) &&
            BigInt(m.chatSequence) <= message.sequence,
        );
      })
      .map((n) => n.id);
    if (ids.length)
      await tx.notification.updateMany({
        where: { id: { in: ids }, userId: actor.id },
        data: { isRead: true },
      });
    return { sequence: String(message.sequence) };
  });
}
export async function muteChat(
  conversationId: string,
  muted: boolean,
  actor: ChatActor,
) {
  await prisma.$transaction(async (tx) => {
    await assertChatConversation(tx, conversationId, actor);
    await tx.internalChatState.createMany({
      data: [{ conversationId, userId: actor.id }],
      skipDuplicates: true,
    });
    await tx.internalChatState.update({
      where: { conversationId_userId: { conversationId, userId: actor.id } },
      data: { muted },
    });
  });
  return { muted };
}
export async function chatReceipts(
  conversationId: string,
  messageId: string,
  actor: ChatActor,
) {
  const batch = await chatReceiptBatch(conversationId, [messageId], actor);
  if (!Object.prototype.hasOwnProperty.call(batch, messageId)) throw new ChatError("Không tìm thấy tin nhắn.", 404);
  return batch[messageId];
}

export async function chatReceiptBatch(conversationId: string, messageIds: string[], actor: ChatActor): Promise<ChatReceiptBatch> {
  if (!messageIds.length || messageIds.length > CHAT_RECEIPT_BATCH_LIMIT) throw new ChatError(`Chỉ tải trạng thái đọc của tối đa ${CHAT_RECEIPT_BATCH_LIMIT} tin nhắn một lần.`);
  const conversation = await assertChatConversation(prisma, conversationId, actor);
  const messages = await prisma.internalChatMessage.findMany({
    where: { conversationId, id: { in: [...new Set(messageIds)] }, sequence: { gt: conversation.visibleAfterSequence } },
    select: { id: true },
  });
  const result: ChatReceiptBatch = Object.fromEntries(messages.map(message => [message.id, []]));
  if (!messages.length) return result;
  const snapshots = await prisma.internalChatRecipient.findMany({
    where: { messageId: { in: messages.map(message => message.id) } },
    orderBy: [{ messageId: "asc" }, { userId: "asc" }],
  });
  const users = snapshots.length ? await prisma.user.findMany({ where: { id: { in: [...new Set(snapshots.map(row => row.userId))] } }, select: personSelect }) : [];
  const people = new Map(users.map(user => [user.id, user]));
  for (const row of snapshots) {
    const person = people.get(row.userId);
    result[row.messageId]?.push({
      person: person ? chatPerson(person) : { id: row.userId, name: row.nameSnapshot, avatarUrl: null, active: false },
      seen: Boolean(row.readAt), readAt: row.readAt?.toISOString() || null,
    });
  }
  return result;
}
export async function chatReferenceLookup(
  input: ChatReferenceInput,
  actor: ChatActor,
) {
  await assertChatStaff(prisma, actor);
  return resolveChatReference(prisma, input, actor);
}

export async function chatNotifications(actor: ChatActor) {
  await assertChatStaff(prisma, actor);
  const rows = await prisma.notification.findMany({
    where: {
      userId: actor.id,
      isRead: false,
      type: { in: ["INTERNAL_CHAT_MESSAGE", "INTERNAL_CHAT_MENTION"] },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
    select: {
      id: true,
      title: true,
      message: true,
      metadata: true,
      createdAt: true,
    },
  });
  const ids = rows.flatMap((row) => {
    const m = row.metadata as { internalChatId?: string } | null;
    return m?.internalChatId ? [m.internalChatId] : [];
  });
  const conversations = await prisma.internalChatConversation.findMany({
      where: {
        id: { in: ids },
        OR: [
          { kind: "COMMON", memberships: { some: { userId: actor.id, leftAt: null } } },
          { firstUserId: actor.id },
          { secondUserId: actor.id },
        ],
      },
      include: { memberships: { where: { leftAt: null } } },
    });
  const notificationMessages=await prisma.internalChatMessage.findMany({where:{id:{in:rows.flatMap(r=>{const m=r.metadata as {chatMessageId?:string}|null;return m?.chatMessageId?[m.chatMessageId]:[];})}},select:{id:true,conversationId:true,sequence:true}});
  const visible=new Set(notificationMessages.filter(m=>{const c=conversations.find(c=>c.id===m.conversationId);return c&&m.sequence>historyFloor(c,actor.id);}).map(m=>m.id));
  return rows.flatMap((row) => {
    const meta = row.metadata as {
      internalChatId?: string;
      chatMessageId?: string;
    } | null;
    return meta?.internalChatId &&
      meta.chatMessageId &&
      visible.has(meta.chatMessageId)
      ? [
          {
            id: row.id,
            title: row.title,
            body: row.message,
            conversationId: meta.internalChatId,
            messageId: meta.chatMessageId,
            createdAt: row.createdAt?.toISOString() || null,
          },
        ]
      : [];
  });
}

export async function chatReferenceSearch(query: string, actor: ChatActor, kind?: ChatReferenceInput["type"]) {
  return searchChatReferences(prisma, actor, query, kind);
}

