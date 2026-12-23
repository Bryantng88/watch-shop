import { z } from "zod";
import { CHAT_ATTACHMENT_LIMIT } from "./chat-limits";
import {reviewBindingSchema} from "../../ai-assistant/review-approval";
export const chatId = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[\w-]+$/);
export const chatReferenceInput = z
  .object({ type: z.enum(["WORK", "WATCH", "ORDER", "SERVICE"]), id: chatId })
  .strict();
export const sendChatInput = z
  .object({
    conversationId: chatId,
    requestId: z.string().uuid(),
    body: z.string().trim().max(8000),
    mentions: z.array(chatId).max(30).default([]),
    references: z.array(chatReferenceInput).max(5).default([]),
    attachmentIds: z.array(z.string().uuid()).max(CHAT_ATTACHMENT_LIMIT).default([]),
    replyToId: chatId.nullable().optional(),
  })
  .strict()
  .refine(
    (v) =>
      v.body.length > 0 ||
      v.references.length > 0 ||
      v.attachmentIds.length > 0,
    { message: "Nhập tin nhắn hoặc gắn tệp, nghiệp vụ." },
  );
export const chatGroupInput = z.object({
  conversationId: chatId,
  name: z.string().trim().min(1).max(80),
  memberIds: z.array(chatId).min(1).max(500),
  historyByUser: z.record(chatId, z.enum(["FROM_JOIN", "FULL"])).refine(v => Object.keys(v).length <= 500).default({}),
  version: z.number().int().nonnegative().max(2147483646),
}).strict();
export const createChatGroupInput=z.object({requestId:z.string().uuid(),name:z.string().trim().min(1).max(80),memberIds:z.array(chatId).max(499)}).strict();
export const chatCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("presence") }).strict(),
  z.object({action:z.literal("benResult"),messageId:chatId,requestKey:z.string().uuid(),text:z.string().trim().min(1).max(1500),reviewApproval:reviewBindingSchema.optional()}).strict(),
  z.object({action:z.literal("typing"),conversationId:chatId,sessionId:z.string().uuid(),active:z.boolean()}).strict(),
  z.object({action:z.literal("approveVaultTransfer"),id:chatId,reviewKey:z.string().uuid()}).strict(),
  z.object({ action:z.literal("createGroup"), input:createChatGroupInput }).strict(),
  z.object({ action: z.literal("group"), input: chatGroupInput }).strict(),
  z.object({ action: z.literal("direct"), userId: chatId }).strict(),
  z.object({ action: z.literal("send"), input: sendChatInput }).strict(),
  z
    .object({
      action: z.literal("read"),
      conversationId: chatId,
      messageId: chatId,
    })
    .strict(),
  z
    .object({
      action: z.literal("mute"),
      conversationId: chatId,
      muted: z.boolean(),
    })
    .strict(),
]);
