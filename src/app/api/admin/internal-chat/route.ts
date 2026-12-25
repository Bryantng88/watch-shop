import { recordChatActivity } from "@/domains/internal-chat/server/chat-presence.service";
import { getMobileNavigationCounts } from "@/domains/admin-home/application/mobile-navigation-counts.query";
import {getChatBenResult,sendChatBenResult} from "@/domains/internal-chat/server/chat-ben-result.service";
import { chatReferenceDetail } from "@/domains/internal-chat/server/chat-reference-detail.service";
import {setChatTyping} from "@/domains/internal-chat/server/chat-typing.service";
import {approveVaultTransfer,getVaultTransferReview} from "@/domains/internal-chat/server/vault-transfer.service";
import { chatHistoryItems } from "@/domains/internal-chat/server/chat-history.service";
import { chatStorageOverview } from "@/domains/internal-chat/server/chat-storage.service";
import { prisma } from "@/server/db/client";
import { createChatGroup, chatGroupAudit, updateChatGroup } from "@/domains/internal-chat/server/chat-group.service";
import { z } from "zod";
import { after, NextRequest, NextResponse } from "next/server";
import { chatCommand, chatId, chatReferenceInput } from "@/domains/internal-chat/shared/chat-input";
import { chatReferenceSearch, chatBootstrap, chatNotifications, chatMessages, chatReceipts, chatReceiptBatch, chatReferenceLookup, markChatRead, muteChat, openDirectChat, sendChat } from "@/domains/internal-chat/server/chat.service";
import { CHAT_RECEIPT_BATCH_LIMIT } from "@/domains/internal-chat/shared/chat-delivery";
import { boundedChatBody, chatFailure, chatHeaders, chatHttpActor, checkChatOrigin } from "@/domains/internal-chat/server/chat-http";
export const runtime="nodejs";
export async function GET(request:NextRequest){try{
  const actor=await chatHttpActor(),p=request.nextUrl.searchParams;
  if(p.has("benResult"))return NextResponse.json(await getChatBenResult(chatId.parse(p.get("benResult")),actor),{headers:chatHeaders});
  if(p.get("navigationCounts")==="1")return NextResponse.json(await getMobileNavigationCounts(actor),{headers:chatHeaders});
  if(p.has("vaultTransfer"))return NextResponse.json(await getVaultTransferReview(chatId.parse(p.get("vaultTransfer")),actor),{headers:chatHeaders});
  if(p.has("referenceSearch"))return NextResponse.json(await chatReferenceSearch(z.string().trim().max(120).parse(p.get("referenceSearch")),actor,p.has("referenceKind")?z.enum(["WATCH","ORDER","WORK","SERVICE"]).parse(p.get("referenceKind")):undefined),{headers:chatHeaders});
  if(p.has("storage"))return NextResponse.json(await chatStorageOverview(prisma,actor),{headers:chatHeaders});
  if(p.has("groupAudit"))return NextResponse.json(await chatGroupAudit(chatId.parse(p.get("groupAudit")),actor),{headers:chatHeaders});
  if(p.has("history"))return NextResponse.json(await chatHistoryItems(chatId.parse(p.get("conversationId")),actor,z.enum(["search","files","references"]).parse(p.get("history")),z.string().max(120).parse(p.get("q")||""),p.has("cursor")?chatId.parse(p.get("cursor")):undefined),{headers:chatHeaders});
  if(p.has("notifications"))return NextResponse.json(await chatNotifications(actor),{headers:chatHeaders});
  if(p.has("referenceDetail"))return NextResponse.json(await chatReferenceDetail(prisma,chatReferenceInput.parse({type:p.get("referenceDetail"),id:p.get("referenceId")}),actor),{headers:chatHeaders});
  if(p.has("referenceType"))return NextResponse.json(await chatReferenceLookup(chatReferenceInput.parse({type:p.get("referenceType"),id:p.get("referenceId")}),actor),{headers:chatHeaders});
  if(!p.has("conversationId"))return NextResponse.json(await chatBootstrap(actor),{headers:chatHeaders});
  const id=chatId.parse(p.get("conversationId"));
  if(p.has("receiptMessage"))return NextResponse.json(await chatReceiptBatch(id,z.array(chatId).min(1).max(CHAT_RECEIPT_BATCH_LIMIT).parse(p.getAll("receiptMessage")),actor),{headers:chatHeaders});
  if(p.has("receipts"))return NextResponse.json(await chatReceipts(id,chatId.parse(p.get("receipts")),actor),{headers:chatHeaders});
  return NextResponse.json(await chatMessages(id,actor,{before:p.get("before")||undefined,after:p.get("after")||undefined,around:p.get("around")||undefined}),{headers:chatHeaders});
}catch(error){return chatFailure(error);}}
export async function POST(request:NextRequest){try{
  checkChatOrigin(request);const actor=await chatHttpActor(),command=chatCommand.parse(JSON.parse((await boundedChatBody(request,64*1024)).toString("utf8")));
  if(command.action==="presence"){await recordChatActivity(prisma,actor);return new NextResponse(null,{status:204,headers:chatHeaders});}
  if(command.action==="benResult")return NextResponse.json(await sendChatBenResult(command,actor,work=>after(work)),{headers:chatHeaders});
  const result=command.action==="typing"?await setChatTyping(command.conversationId,command.sessionId,command.active,actor):command.action==="approveVaultTransfer"?await approveVaultTransfer(command.id,command.reviewKey,actor):command.action==="createGroup"?await createChatGroup(command.input,actor):command.action==="group"?await updateChatGroup(command.input,actor):command.action==="direct"?await openDirectChat(command.userId,actor):command.action==="send"?await sendChat(command.input,actor):command.action==="read"?await markChatRead(command.conversationId,command.messageId,actor):await muteChat(command.conversationId,command.muted,actor);
  return NextResponse.json(result,{headers:chatHeaders});
}catch(error){return chatFailure(error);}}
