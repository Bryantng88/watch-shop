import {privateBenAccessReview} from "@/domains/user/server/ben-access.service";
import {isPersonalVaultConversation} from "../shared/personal-vault-conversation";
import { createHash } from "node:crypto";
import type { InternalChatConversation } from "@prisma/client";
import { prisma } from "@/server/db/client";
import { sendAssistant, cancelAssistant, sharedAssistantReply, vaultAssistantReply, describeSharedAssistantReply } from "@/domains/ai-assistant/server/service";
import { AssistantError, customerAssistantReady } from "@/domains/ai-assistant/server/access";
import { ChatError, assertChatConversation, chatRoster, participantCanRead, type ChatActor } from "./chat-access";
import { queueChatNotifications } from "./chat-notifications";
import { benChatCommand, BEN_PRIVATE_REPLY, BEN_READY_REPLY } from "../shared/ben-mention";
import type { ChatMessage } from "../shared/chat.types";
import {drainVaultTransfers,vaultTransferReview} from "./vault-transfer.service";
const actorFor=(id:string):ChatActor=>({id,roles:[],permissions:[]});
const terminal=new Set(["NEEDS_INFO","DRAFT","APPLIED","FAILED","CANCELLED"]);

/** Called by the existing authenticated Ben worker's claim loop; durable requests survive a lost HTTP response. */
export async function drainChatBenInvocations(limit=5) {
 if(!customerAssistantReady())return;
 await cancelRevokedChatBenRequests();
 await drainVaultTransfers();
 const pending=await prisma.internalChatBenInvocation.findMany({where:{status:"PENDING",nextAttemptAt:{lte:new Date()}},orderBy:{createdAt:"asc"},take:limit,include:{source:true}});
 for(const request of pending) {
  try {
   const source=request.source;
   const room=await assertChatConversation(prisma,source.conversationId,actorFor(request.requesterId));
   if(source.senderId!==request.requesterId||source.sequence<=room.visibleAfterSequence||(room.kind==="COMMON"&&room.activeMembership?.id!==request.requesterMembershipId))throw new AssistantError("Nguồn yêu cầu không còn được phép.",403);
   const continuation=isPersonalVaultConversation(room)&&Boolean(request.assistantConversationId);
   if(continuation&&!await prisma.customerAssistantConversation.findFirst({where:{id:request.assistantConversationId!,ownerId:request.requesterId},select:{id:true}}))throw new AssistantError("Phiên Ben không thuộc người gọi.",403);
   const command=benChatCommand(source.body,isPersonalVaultConversation(room));
   if(command===null)throw new AssistantError("Nguồn yêu cầu không hợp lệ.",403);
   // Claim-time context is bounded to the authorized source room; private Ben history and attachment bytes are never copied.
   const result=await sendAssistant(request.requesterId,{...(continuation?{id:request.assistantConversationId!}:{}),requestKey:request.id,text:command||"Bạn hỏi mình muốn Ben hỗ trợ việc gì nhé.",screenPath:null});
   await prisma.internalChatBenInvocation.updateMany({where:{id:request.id,status:"PENDING"},data:{assistantConversationId:result.id,status:"STARTED",errorCode:null}});
  } catch(error) {
   const permanent=(error instanceof AssistantError||error instanceof ChatError)&&[400,401,403,404].includes(error.status);
   await prisma.internalChatBenInvocation.updateMany({where:{id:request.id,status:"PENDING"},data:{attempts:{increment:1},nextAttemptAt:new Date(Date.now()+Math.min(300000,15000*2**Math.min(request.attempts,4))),status:permanent?"CANCELLED":request.attempts>=4?"FAILED":"PENDING",errorCode:permanent?"REQUESTER_UNAUTHORIZED":"DISPATCH_FAILED"}});
  }
 }
 await publishChatBenReplies(limit*2);
}

/** Publishes only an inert reference. Privileged prose is projected at read time, never copied into notifications/search. */
export async function publishChatBenReplies(limit=10) {
 const requests=await prisma.internalChatBenInvocation.findMany({where:{status:{in:["STARTED","FAILED"]},replyMessageId:null},take:limit,orderBy:{createdAt:"asc"}});
 for(const request of requests) {
  const assistant=request.assistantConversationId?await prisma.customerAssistantConversation.findUnique({where:{id:request.assistantConversationId},select:{status:true,ownerId:true,state:true}}):null;
  if(request.status!=="FAILED"&&(!assistant||!terminal.has(assistant.status)))continue;
  if(assistant&&["QUEUED","PROCESSING"].includes(String((assistant.state as {automaticExecution?:{status?:string}}).automaticExecution?.status)))continue;
  await prisma.$transaction(async tx=>{
   const source=await tx.internalChatMessage.findUnique({where:{id:request.sourceMessageId}});if(!source)return;
   await tx.$queryRaw`SELECT "id" FROM "InternalChatConversation" WHERE "id"=${source.conversationId} FOR UPDATE`;
   const current=await tx.internalChatBenInvocation.findUnique({where:{id:request.id}});if(!current||current.replyMessageId||current.status==="CANCELLED")return;
   let room:Awaited<ReturnType<typeof assertChatConversation>>;
   try{room=await assertChatConversation(tx,source.conversationId,actorFor(request.requesterId));if(source.senderId!==request.requesterId||source.sequence<=room.visibleAfterSequence)throw Error("revoked");}
   catch{await tx.internalChatBenInvocation.update({where:{id:request.id},data:{status:"CANCELLED",errorCode:"SOURCE_ACCESS_REVOKED"}});return;}
   const failed=current.status==="FAILED"||assistant?.status==="FAILED"||assistant?.status==="CANCELLED";
   const body=failed?"Ben chưa hoàn tất yêu cầu này. Bạn có thể gửi lại yêu cầu để thử lại.":BEN_READY_REPLY;
   const binding=!failed&&current.assistantConversationId?await describeSharedAssistantReply(tx,current.assistantConversationId,request.requesterId):{assistantReplyId:null,replyPermissions:[],privateOnly:true};
   const reply=await tx.internalChatMessage.create({data:{conversationId:room.id,senderId:null,requestId:"ben:"+request.id,requestHash:createHash("sha256").update(request.id).digest("hex"),body,replyToId:source.id,recipientSnapshotKnown:true}});
   const people=(await chatRoster(tx)).filter(person=>participantCanRead(room,person.id));
   await tx.internalChatRecipient.createMany({data:people.map(person=>({messageId:reply.id,userId:person.id,nameSnapshot:person.name||"Thành viên"}))});
   await tx.internalChatConversation.update({where:{id:room.id},data:{latestSequence:reply.sequence}});
   await tx.internalChatBenInvocation.update({where:{id:request.id},data:{...binding,replyMessageId:reply.id,status:failed?"FAILED":"COMPLETED"}});
   const muted=await tx.internalChatState.findMany({where:{conversationId:room.id,muted:true},select:{userId:true}});
   await queueChatNotifications(tx,{recipients:people.filter(person=>!muted.some(state=>state.userId===person.id)).map(person=>({userId:person.id,mentioned:false})),actorId:request.requesterId,actorName:"Ben",messageId:reply.id,sequence:String(reply.sequence),conversationId:room.id,common:room.kind==="COMMON",groupName:room.name||"Vintic",body});
  },{timeout:30000});
 }
}

type Room=InternalChatConversation & {memberships:Array<{id:string;userId:string;leftAt:Date|null;visibleAfterSequence:bigint}>};
export async function projectChatBenReplies(messageIds:string[],room:Room,viewer:ChatActor) {
 const result=new Map<string,{body:string;ben:NonNullable<ChatMessage["ben"]>}>();
 const requests=await prisma.internalChatBenInvocation.findMany({where:{replyMessageId:{in:messageIds}},include:{source:{select:{conversationId:true}}}});
 if(!requests.length)return result;
 const audience=(await chatRoster(prisma)).filter(person=>participantCanRead(room,person.id)).map(person=>person.id);
 for(const request of requests) {
  if(!request.replyMessageId||request.source.conversationId!==room.id)continue;
  let text:string|null=null;
  if(request.status==="COMPLETED"&&request.assistantConversationId) {
   try{text=await sharedAssistantReply(prisma,request.assistantConversationId,request.requesterId,audience,request);}catch{/* No model text escapes on an authorization/configuration error. */}
  }
  const ownVault=isPersonalVaultConversation(room)&&viewer.id===request.requesterId;
  if(viewer.id===request.requesterId&&request.assistantConversationId){
   try{text=await vaultAssistantReply(prisma,request.assistantConversationId,viewer.id,request.id);}catch{text=null;}
  }
  // A changed membership snapshot invalidates the shared projection before serialization.
   const unchanged=await prisma.internalChatConversation.findFirst({where:{id:room.id,settingsVersion:room.settingsVersion},select:{id:true}});
   const transfer=viewer.id===request.requesterId?vaultTransferReview(request.id,request.vaultTransfer):null;
   if(!unchanged)text=null;
   if(unchanged&&isPersonalVaultConversation(room)&&viewer.id===request.requesterId&&viewer.roles.includes("ADMIN")&&request.assistantConversationId){
    const access=await privateBenAccessReview(request.assistantConversationId,viewer.id,request.id).catch(()=>null);
    if(access){result.set(request.replyMessageId,{body:access.job?.status==="SUCCEEDED"?"Đã xác nhận quyền truy cập Ben.":"Kiểm tra email và phạm vi trước khi cấp quyền Ben.",ben:{sourceMessageId:request.sourceMessageId,status:"COMPLETED",privateResult:false,benAccess:access}});continue;}
   }
   if(unchanged&&transfer){result.set(request.replyMessageId,{body:transfer.status==="SUCCEEDED"?"Đã đưa ảnh vào kho Media.":transfer.status==="APPROVED"?"Đang đưa ảnh vào đúng thư mục Media đã yêu cầu.":transfer.status==="FAILED"?"Chưa hoàn tất chuyển ảnh. Bạn có thể thử lại cùng yêu cầu.":"Kiểm tra đích đến trước khi đưa ảnh vào Media.",ben:{sourceMessageId:request.sourceMessageId,status:"COMPLETED",privateResult:false,vaultTransfer:transfer}});continue;}
  result.set(request.replyMessageId,{body:text||(request.status==="FAILED"?"Ben chưa hoàn tất yêu cầu này. Bạn có thể gửi lại yêu cầu để thử lại.":ownVault?"Chưa hiển thị được kết quả của lượt này. Bạn có thể nhắn tiếp ngay tại đây.":BEN_PRIVATE_REPLY),ben:{sourceMessageId:request.sourceMessageId,status:request.status==="FAILED"?"FAILED":"COMPLETED",privateResult:!ownVault&&!text,...(!ownVault&&viewer.id===request.requesterId&&request.assistantConversationId?{privateConversationId:request.assistantConversationId}:{})}});
 }
 return result;
}

/** Check the exact membership period, not just membership after a later rejoin. */
export async function assertChatBenRunAccess(assistantId:string) {
 const request=await prisma.internalChatBenInvocation.findFirst({where:{assistantConversationId:assistantId},orderBy:{source:{sequence:"desc"}},include:{source:true}});
 if(!request)return;
 if(request.status==="CANCELLED")throw new AssistantError("Yêu cầu hội thoại đã hết hiệu lực.",403);
 const room=await assertChatConversation(prisma,request.source.conversationId,actorFor(request.requesterId));
 if(request.source.senderId!==request.requesterId||request.source.sequence<=room.visibleAfterSequence||(room.kind==="COMMON"&&room.activeMembership?.id!==request.requesterMembershipId))throw new AssistantError("Quyền hội thoại đã thay đổi.",403);
}
async function cancelRevokedChatBenRequests() {
 const active=await prisma.internalChatBenInvocation.findMany({where:{status:"STARTED"},take:20,orderBy:{updatedAt:"asc"}});
 for(const request of active) {
  try{await assertChatBenRunAccess(request.assistantConversationId!);}
  catch(error) {
   // Transient DB failures do not cancel legitimate work.
   if(!(error instanceof AssistantError)&&!(error instanceof ChatError))throw error;
   await prisma.internalChatBenInvocation.updateMany({where:{id:request.id,status:"STARTED"},data:{status:"CANCELLED",errorCode:"SOURCE_ACCESS_REVOKED"}});
   if(request.assistantConversationId)await cancelAssistant(request.requesterId,request.assistantConversationId).catch(()=>undefined);
  }
 }
}
