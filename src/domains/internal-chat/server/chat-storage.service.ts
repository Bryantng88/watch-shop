import { createHash } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import type { DB } from "@/server/db/client";
import type { MediaStorage } from "@/domains/media/storage/media-storage.port";
import { assertChatAdmin, type ChatActor } from "./chat-access";
import { CHAT_STORAGE_POLICY, expiredDraftWhere, chatStorageKeyIsOwned } from "../shared/chat-storage-policy";

export async function chatStorageOverview(db:DB,actor:ChatActor) {
 await assertChatAdmin(db,actor);
 const [all,pending,expired,queued]=await Promise.all([
  db.internalChatAttachment.aggregate({_count:true,_sum:{size:true}}),
  db.internalChatAttachment.aggregate({where:{messageId:null},_count:true,_sum:{size:true}}),
  db.internalChatAttachment.count({where:expiredDraftWhere(new Date())}),
  db.internalChatStorageDeletion.count(),
 ]);
 return {files:all._count,bytes:all._sum.size||0,pendingFiles:pending._count,pendingBytes:pending._sum.size||0,expiredDrafts:expired,queuedDeletions:queued,policy:CHAT_STORAGE_POLICY};
}
/** Only expired unsent drafts. A conversation lock serializes this with send/bind. */
export async function queueExpiredChatDrafts(db:PrismaClient,limit=100,now=new Date()) {
 const rows=await db.internalChatAttachment.findMany({where:expiredDraftWhere(now),orderBy:[{createdAt:"asc"},{id:"asc"}],take:Math.min(limit,100)});
 let queued=0;
 for(const row of rows) queued+=await db.$transaction(async tx=>{
  await tx.$queryRaw`SELECT "id" FROM "InternalChatConversation" WHERE "id"=${row.conversationId} FOR UPDATE`;
  const current=await tx.internalChatAttachment.findFirst({where:{id:row.id,...expiredDraftWhere(now)}});
  if(!current||!chatStorageKeyIsOwned(current.fileKey,current.id))return 0;
  await tx.internalChatAttachment.update({where:{id:current.id},data:{deletionQueuedAt:now,ready:false}});
  await tx.internalChatStorageDeletion.upsert({where:{attachmentId:current.id},create:{attachmentId:current.id,fileKey:current.fileKey},update:{}});
  return 1;
 });
 return {queued,hasMore:rows.length===Math.min(limit,100)};
}
/** Durable retry; the metadata row survives until the object deletion succeeds. */
export async function drainChatStorageDeletions(db:PrismaClient,storage:MediaStorage,limit=20,now=new Date()) {
 const jobs=await db.internalChatStorageDeletion.findMany({where:{nextAttemptAt:{lte:now}},orderBy:[{createdAt:"asc"},{id:"asc"}],take:Math.min(limit,100)});
 let deleted=0,failed=0;
 for(const job of jobs) {
  const claimed=await db.internalChatStorageDeletion.updateMany({where:{id:job.id,nextAttemptAt:{lte:now}},data:{nextAttemptAt:new Date(now.getTime()+10*60000),attempts:{increment:1}}});
  if(!claimed.count)continue;
  try {
   if(!chatStorageKeyIsOwned(job.fileKey,job.attachmentId))throw new Error("INVALID_NAMESPACE");
   const row=await db.internalChatAttachment.findUnique({where:{id:job.attachmentId}});
   if(row&&(row.messageId||row.boundAt||!row.deletionQueuedAt||row.fileKey!==job.fileKey))throw new Error("NOT_A_DRAFT");
   if(row?.uploadLeaseUntil&&row.uploadLeaseUntil>now)continue;
   await storage.delete(job.fileKey);
   await db.$transaction(async tx=>{
    await tx.internalChatAttachment.deleteMany({where:{id:job.attachmentId,messageId:null,boundAt:null,deletionQueuedAt:{not:null}}});
    await tx.internalChatStorageDeletion.deleteMany({where:{id:job.id}});
   });
   deleted++;
  } catch {
   failed++;
   await db.internalChatStorageDeletion.updateMany({where:{id:job.id},data:{lastError:"Chưa xóa được tệp; sẽ thử lại.",nextAttemptAt:new Date(now.getTime()+Math.min(24*3600000,60000*2**Math.min(job.attempts,10)))}});
  }
 }
 return {deleted,failed};
}

export async function verifyChatStorageIntegrity(db:DB,storage:MediaStorage,checksums=false) {
 let cursor:string|undefined,total=0,missing=0,mismatch=0,bytes=0;
 const startedAt=new Date().toISOString();
 for(;;){
  const rows=await db.internalChatAttachment.findMany({where:{ready:true,messageId:{not:null},deletionQueuedAt:null},orderBy:{id:"asc"},take:100,...(cursor?{cursor:{id:cursor},skip:1}:{})});
  if(!rows.length)break;
  for(const row of rows){total++;if(!chatStorageKeyIsOwned(row.fileKey,row.id)){mismatch++;continue;}const stored=await storage.stat(row.fileKey);if(!stored){missing++;continue;}if(stored.sizeBytes!==row.size){mismatch++;continue;}if(checksums){const file=await storage.read(row.fileKey);if(createHash("sha256").update(file.bytes).digest("hex")!==row.checksum){mismatch++;continue;}}bytes+=row.size;}
  cursor=rows.at(-1)!.id;
 }
 return {startedAt,finishedAt:new Date().toISOString(),sentFiles:total,verifiedBytes:bytes,missing,mismatch,checksums,passed:!missing&&!mismatch};
}
