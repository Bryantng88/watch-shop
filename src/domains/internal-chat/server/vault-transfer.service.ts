import {vaultReplyTarget} from "./vault-reply-source";
import type {DB} from "@/server/db/client";
import {randomUUID} from "node:crypto";
import {prisma} from "@/server/db/client";
import {expandPermissions} from "@/server/auth/permission-implications";
import {copyVaultToMediaSource,releaseTransferredVaultSource} from "@/domains/media/application/vault-source-transfer";
import {mediaSourceRoot} from "@/domains/media/core/media-source-path";
import {readVaultTransfer,vaultTransferIntent,type VaultTransferReview} from "../shared/vault-transfer";
import {assertChatConversation,assertChatStaff,ChatError,type ChatActor} from "./chat-access";
async function authority(db:DB,userId:string){
 const actor={id:userId,roles:[],permissions:[]};await assertChatStaff(db,actor);
 const user=await db.user.findUniqueOrThrow({where:{id:userId},select:{roles:{select:{name:true,permissions:{select:{code:true}}}}}});
 const permissions=new Set(expandPermissions(user.roles.flatMap(role=>role.permissions.map(p=>p.code))));
 if(!user.roles.some(role=>role.name==="ADMIN")&&!["MEDIA_VIEW","PRODUCT_UPDATE"].every(p=>permissions.has(p)))throw new ChatError("Bạn chưa có quyền đưa ảnh vào kho Media.",403);
 return actor;
}
async function sourceAccess(db:DB,assistantId:string,userId:string){
 const request=await db.internalChatBenInvocation.findFirst({where:{assistantConversationId:assistantId},orderBy:{source:{sequence:"desc"}},include:{source:{include:{attachments:true}}}});
 if(!request||request.requesterId!==userId||request.status==="CANCELLED")throw new ChatError("Yêu cầu Ben không còn khả dụng.",403);
 const room=await assertChatConversation(db,request.source.conversationId,{id:userId,roles:[],permissions:[]});
 if(request.source.senderId!==userId||request.source.sequence<=room.visibleAfterSequence||(room.kind==="COMMON"&&room.activeMembership?.id!==request.requesterMembershipId))throw new ChatError("Quyền hội thoại đã thay đổi.",403);
 return request;
}
export async function vaultAttachmentContext(db:DB,assistantId:string,userId:string){
 const invocation=await db.internalChatBenInvocation.findFirst({where:{assistantConversationId:assistantId},select:{id:true}});if(!invocation)return null;
 const request=await sourceAccess(db,assistantId,userId);
 const turns=await db.internalChatBenInvocation.findMany({where:{assistantConversationId:assistantId,requesterId:userId,status:{not:"CANCELLED"},source:{conversationId:request.source.conversationId,senderId:userId,sequence:{lte:request.source.sequence}}},select:{source:{select:{attachments:{where:{uploaderId:userId,ready:true,deletionQueuedAt:null},select:{id:true}}}}}});
 const quoted=await vaultReplyTarget(db,assistantId,userId,request.id);
 const ids=[...new Set([...turns.flatMap(turn=>turn.source.attachments.map(file=>file.id)),...(quoted?.target?.senderId===userId?quoted.target.attachments.map(file=>file.id):[])])];
 const files=await db.personalVaultFile.findMany({where:{id:{in:ids},userId,ready:true,mimeType:"image/webp"},select:{id:true,name:true}});
 return {files,destinations:["INLINE","EDIT","COVER"],segments:["MEN","WOMEN","UNISEX"],privateByDefault:true};
}
export async function prepareVaultTransfer(db:DB,assistantId:string,userId:string,latestMessageId:string|undefined,raw:string){
 const input=vaultTransferIntent.parse(JSON.parse(raw));
 if(input.sourceMessageId!==latestMessageId)throw new ChatError("Yêu cầu đưa ảnh sang Media đã cũ.",409);
 await authority(db,userId);
 const request=await sourceAccess(db,assistantId,userId),context=await vaultAttachmentContext(db,assistantId,userId);
 if(input.attachmentIds.some(id=>!context?.files.some(file=>file.id===id)))throw new ChatError("Chỉ dùng ảnh bạn đính kèm trong yêu cầu này.",403);
 await db.$queryRaw`SELECT "id" FROM "InternalChatBenInvocation" WHERE "id"=${request.id} FOR UPDATE`;
 const locked=await db.internalChatBenInvocation.findUniqueOrThrow({where:{id:request.id}});
 const previous=readVaultTransfer(locked.vaultTransfer);
 if(previous&&previous.status!=="PREPARED")throw new ChatError("Yêu cầu chuyển ảnh đã được duyệt.",409);
 await db.internalChatBenInvocation.update({where:{id:request.id},data:{vaultTransfer:{...input,reviewKey:randomUUID(),status:"PREPARED"}}});
 return {reviewOnly:true,files:context!.files.filter(file=>input.attachmentIds.includes(file.id)),destination:input.destination,segment:input.segment,approval:"Chưa chuyển ảnh ở bước tra cứu. Khi lượt kiểm tra hoàn tất, hệ thống thực hiện đúng đích đến đã yêu cầu, không cần duyệt thêm."};
}
export async function approveVaultTransfer(id:string,reviewKey:string,actor:ChatActor){
 return prisma.$transaction(async tx=>{
  await tx.$queryRaw`SELECT "id" FROM "InternalChatBenInvocation" WHERE "id"=${id} FOR UPDATE`;
  const row=await tx.internalChatBenInvocation.findUnique({where:{id}});
  if(!row?.assistantConversationId||row.requesterId!==actor.id)throw new ChatError("Không tìm thấy yêu cầu của bạn.",404);
  await authority(tx,actor.id);await sourceAccess(tx,row.assistantConversationId,actor.id);
  const plan=readVaultTransfer(row.vaultTransfer);if(!plan)throw new ChatError("Chưa có bản duyệt chuyển ảnh.",409);
  if(plan.reviewKey!==reviewKey)throw new ChatError("Đích đến đã thay đổi. Mở lại bản duyệt trước khi xác nhận.",409);
  if(plan.status==="PREPARED"||plan.status==="FAILED")await tx.internalChatBenInvocation.update({where:{id},data:{vaultTransfer:{...plan,status:"APPROVED"}}});
  return {ok:true};
 });
}
/** Fresh explicit source-bound transfer intent, completed by the authenticated
 * worker. Old PREPARED reviews are never scanned or automatically replayed. */
export async function queueAutomaticVaultTransfer(db:DB,assistantId:string,userId:string,sourceMessageId:string){
 await authority(db,userId);
 const request=await sourceAccess(db,assistantId,userId);
 await db.$queryRaw`SELECT "id" FROM "InternalChatBenInvocation" WHERE "id"=${request.id} FOR UPDATE`;
 const current=await db.internalChatBenInvocation.findUniqueOrThrow({where:{id:request.id}}),plan=readVaultTransfer(current.vaultTransfer);
 if(!plan||plan.sourceMessageId!==sourceMessageId||plan.status!=="PREPARED")throw new ChatError("Đích đến hoặc nguồn ảnh đã thay đổi. Chưa chuyển thêm ảnh.",409);
 await db.internalChatBenInvocation.update({where:{id:request.id},data:{vaultTransfer:{...plan,status:"APPROVED"}}});
}
export function vaultTransferReview(id:string,value:unknown):VaultTransferReview|null {
 const plan=readVaultTransfer(value);if(!plan)return null;
 const root=mediaSourceRoot(plan.segment,plan.destination.toLowerCase() as "inline"|"edit"|"cover");
 const location=plan.status==="SUCCEEDED"?[...new Set(plan.sourceKeys?.map(key=>key.slice(0,key.lastIndexOf("/")))||[`${root}/${id}`])].join(" · "):root;
 return {id,reviewKey:plan.reviewKey,status:plan.status,location,label:`${plan.attachmentIds.length} ảnh → ${plan.destination} · ${{MEN:"Nam",WOMEN:"Nữ",UNISEX:"Unisex"}[plan.segment]}`};
}
export async function getVaultTransferReview(id:string,actor:ChatActor){
 const row=await prisma.internalChatBenInvocation.findUnique({where:{id}});
 if(!row?.assistantConversationId||row.requesterId!==actor.id)throw new ChatError("Không tìm thấy yêu cầu.",404);
 await sourceAccess(prisma,row.assistantConversationId,actor.id);
 return vaultTransferReview(row.id,row.vaultTransfer);
}
export async function drainVaultTransfers(){
 const rows=await prisma.internalChatBenInvocation.findMany({where:{vaultTransfer:{path:["status"],equals:"APPROVED"}},orderBy:{updatedAt:"asc"},take:5});
 for(const row of rows)try{
  await prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT "id" FROM "InternalChatBenInvocation" WHERE "id"=${row.id} FOR UPDATE`;
   const current=await tx.internalChatBenInvocation.findUniqueOrThrow({where:{id:row.id}}),plan=readVaultTransfer(current.vaultTransfer);
   if(plan?.status!=="APPROVED"||!current.assistantConversationId)return;
   await authority(tx,current.requesterId);await sourceAccess(tx,current.assistantConversationId,current.requesterId);
   const sourceKeys:string[]=[];
   const transferred:{fileId:string;mediaObjectId:string;destinationKey:string}[]=[];
   for(const id of plan.attachmentIds){
    await authority(tx,current.requesterId);await sourceAccess(tx,current.assistantConversationId,current.requesterId);
    const file=await tx.personalVaultFile.findFirst({where:{id,userId:current.requesterId,ready:true,mimeType:"image/webp"}});if(!file)throw new ChatError("Ảnh không còn khả dụng.",404);
    const copied=await copyVaultToMediaSource({id:current.id,fileId:file.id,userId:current.requesterId,name:file.name,destination:plan.destination,segment:plan.segment});
    sourceKeys.push(copied.storageKey);
    transferred.push({fileId:file.id,mediaObjectId:file.mediaObjectId,destinationKey:copied.storageKey});
   }
   await authority(tx,current.requesterId);await sourceAccess(tx,current.assistantConversationId,current.requesterId);
   // Never release sources on a partial batch. Serialize quota changes with uploads.
   await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${current.requesterId} FOR UPDATE`;
   for(const file of transferred){
    await releaseTransferredVaultSource({...file,transferId:current.id,userId:current.requesterId});
    await tx.personalVaultFile.deleteMany({where:{id:file.fileId,userId:current.requesterId,mediaObjectId:file.mediaObjectId}});
   }
   await tx.internalChatBenInvocation.update({where:{id:current.id},data:{vaultTransfer:{...plan,sourceKeys,status:"SUCCEEDED"}}});
  },{timeout:60000});
 }catch{
  const current=await prisma.internalChatBenInvocation.findUnique({where:{id:row.id}}),plan=readVaultTransfer(current?.vaultTransfer);
  if(plan?.status==="APPROVED")await prisma.internalChatBenInvocation.updateMany({where:{id:row.id,vaultTransfer:{path:["status"],equals:"APPROVED"}},data:{vaultTransfer:{...plan,status:"FAILED"}}});
 }
}
