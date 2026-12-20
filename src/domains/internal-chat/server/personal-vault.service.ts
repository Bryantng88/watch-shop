import {personalVaultConversationKey} from "../shared/personal-vault-conversation";
import {createHash} from "node:crypto";
import {prisma} from "@/server/db/client";
import {reserveVaultMedia,writeVaultMedia,finishVaultMedia,readVaultMedia} from "@/domains/media/application/private-vault-media";
import {assertChatStaff,ChatError,type ChatActor} from "./chat-access";
import {verifyChatFile} from "@/domains/internal-chat/server/chat-file-validation";
const dto=(file:{id:string;name:string;mimeType:string;sizeBytes:number;ready:boolean;createdAt:Date})=>({id:file.id,name:file.name,mimeType:file.mimeType,size:file.sizeBytes,ready:file.ready,createdAt:file.createdAt.toISOString(),url:`/api/admin/internal-chat/vault/${file.id}`});
export async function personalVaultOverview(actor:ChatActor,cursor?:string) {
 const staff=await assertChatStaff(prisma,actor);
 const [user,usage,files]=await Promise.all([
  prisma.user.findUniqueOrThrow({where:{id:actor.id},select:{personalStorageQuotaBytes:true}}),
  prisma.personalVaultFile.aggregate({where:{userId:actor.id},_sum:{sizeBytes:true},_count:true}),
  prisma.personalVaultFile.findMany({where:{userId:actor.id,},orderBy:[{createdAt:"desc"},{id:"desc"}],...(cursor?{cursor:{id:cursor},skip:1}:{}),take:51})
 ]);
 return {quotaBytes:Number(user.personalStorageQuotaBytes),usedBytes:usage._sum.sizeBytes||0,total:usage._count,items:files.slice(0,50).map(dto),nextCursor:files.length>50?files[49].id:null,retention:"NO_EXPIRY" as const,...(staff.roles.some(role=>role.name==="ADMIN")?{manageStorageHref:`/admin/users?q=${encodeURIComponent(actor.id)}`}:{})};
}
export async function uploadPersonalVaultFile(actor:ChatActor,input:{id:string;name:string;mimeType:string;bytes:Uint8Array},prepared?:Awaited<ReturnType<typeof verifyChatFile>>) {
 await assertChatStaff(prisma,actor);
 const name=input.name.replace(/[\x00-\x1f\x7f]/g,"").slice(0,180)||"Tệp";
 const verified=prepared||await verifyChatFile(input.bytes,input.mimeType,name);
 const checksum=createHash("sha256").update(verified.bytes).digest("hex");
 const file=await prisma.$transaction(async tx=>{
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${actor.id} FOR UPDATE`;
  await assertChatStaff(tx,actor);
  const previous=await tx.personalVaultFile.findUnique({where:{id:input.id}});
  if(previous){if(previous.userId!==actor.id||previous.checksum!==checksum||previous.name!==name||previous.mimeType!==verified.mime)throw new ChatError("Lần tải đã thay đổi. Hãy chọn tệp lại.",409);return previous;}
  const user=await tx.user.findUniqueOrThrow({where:{id:actor.id},select:{personalStorageQuotaBytes:true}});
  const usage=await tx.personalVaultFile.aggregate({where:{userId:actor.id},_sum:{sizeBytes:true}});
  if(BigInt(usage._sum.sizeBytes||0)+BigInt(verified.bytes.length)>user.personalStorageQuotaBytes)throw new ChatError(user.personalStorageQuotaBytes===BigInt(0)?"Admin chưa cấp dung lượng Kho riêng cho bạn.":"Kho riêng đã hết dung lượng. Nhờ Admin tăng hạn mức.",409);
  const object=await reserveVaultMedia(tx,{...input,name,mimeType:verified.mime,size:verified.bytes.length,checksum,userId:actor.id});
  return tx.personalVaultFile.create({data:{id:input.id,userId:actor.id,mediaObjectId:object.id,name,mimeType:verified.mime,sizeBytes:verified.bytes.length,checksum}});
 });
 if(!file.ready){
  const stored=await writeVaultMedia({id:file.id,userId:actor.id,bytes:verified.bytes,mimeType:verified.mime});
  await prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${actor.id} FOR UPDATE`;
   await assertChatStaff(tx,actor);
   await finishVaultMedia(tx,file.mediaObjectId,stored.etag);
   await tx.personalVaultFile.update({where:{id:file.id},data:{ready:true}});
  });
 }
 return dto({...file,ready:true});
}
export async function readPersonalVaultFile(actor:ChatActor,id:string) {
 await assertChatStaff(prisma,actor);
 const file=await prisma.personalVaultFile.findFirst({where:{id,userId:actor.id,ready:true}});
 if(!file)throw new ChatError("Không tìm thấy tệp trong Kho riêng.",404);
 return {file,stored:await readVaultMedia(actor.id,file.id)};
}

/** One durable owner-only message stream, reused across all chat hosts. */
export async function ensurePersonalVaultConversation(actor:ChatActor){
 await assertChatStaff(prisma,actor);
 const key=personalVaultConversationKey(actor.id);
 try{return await prisma.internalChatConversation.upsert({where:{key},update:{},create:{key,kind:"DIRECT",name:"Kho riêng",createdByUserId:actor.id,firstUserId:actor.id,secondUserId:actor.id}});}
 catch(error){if((error as {code?:string}).code!=="P2002")throw error;return prisma.internalChatConversation.findUniqueOrThrow({where:{key}});}
}
