import { prepareWorkDocument } from "./work-document-processing";
import { queueWorkAttachment } from "@/domains/notification/server/work-push.service";
import { WORK_DOCUMENT_TYPES, WORK_DOCUMENT_LIMIT, workDocumentFormat, type WorkDocument, type WorkDocuments } from "../shared/work-documents";
import { createHash, randomUUID } from "node:crypto";
import { Prisma, type MediaOwnerType } from "@prisma/client";
import { prisma, type DB } from "@/server/db/client";
import { mediaStorage, type MediaStorage } from "@/domains/media/storage";
import { mediaPathPolicy } from "@/domains/media/core/media-path.policy";
import { isWorkMediaKey } from "@/domains/media/core/work-media-privacy";
import { S3_BUCKET } from "@/server/s3";
import { authorizeWorkMedia, WorkMediaError } from "./work-media-access";
import { prepareWorkImage } from "./work-image-processing";
import { WORK_IMAGE_LIMIT, type WorkImages, type WorkImage, type WorkMediaTarget } from "../shared/work-media";

type Ports = { db: typeof prisma; storage: MediaStorage; authorize: typeof authorizeWorkMedia; prepare: typeof prepareWorkImage; bucket: string };
const defaults: Ports = { db:prisma, storage:mediaStorage, authorize:authorizeWorkMedia, prepare:prepareWorkImage, bucket:S3_BUCKET };
const image = (id:string,name:string|null,state:WorkImage["state"]):WorkImage => ({id,name:name||"Ảnh công việc",state,url:state==="READY"?`/api/admin/personal-work/images/${id}`:null});
const ownerType = (value:"TASK_ITEM"|"TASK_CHECKLIST") => value as MediaOwnerType;
async function lock(db:DB,key:string,workId:string) { await db.$queryRaw`SELECT "id" FROM "TaskItem" WHERE "id"=${workId} FOR UPDATE`; await db.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`work-media:${key}`}))`); }

export function createWorkMediaService(ports: Partial<Ports> = {}, kind: "image" | "document" = "image") {
 const {db,storage,authorize,prepare,bucket}={...defaults,...ports};
 const document=kind==="document",limit=document?WORK_DOCUMENT_LIMIT:WORK_IMAGE_LIMIT;
 const acceptedMimeTypes=document?Object.values(WORK_DOCUMENT_TYPES):["image/webp"];
 const attachment=(id:string,name:string|null,state:WorkImage["state"],mimeType:string|null,size:bigint|number|null=0):WorkImage|WorkDocument=>document?{id,name:name||"Tài liệu",state,url:state==="READY"?`/api/admin/personal-work/files/${id}`:null,format:workDocumentFormat(name||"")||(Object.entries(WORK_DOCUMENT_TYPES).find(([,mime])=>mime===mimeType)?.[0] as WorkDocument["format"])||"pdf",sizeBytes:Number(size)}:image(id,name,state);
 async function targetForBinding(id:string) {
  const binding=await db.mediaBinding.findUnique({where:{id},include:{mediaObject:true}});
  if(!binding || !["TASK_ITEM","TASK_CHECKLIST"].includes(binding.ownerType) || !isWorkMediaKey(binding.mediaObject.storageKey)||!acceptedMimeTypes.includes(binding.mediaObject.mimeType as never))throw new WorkMediaError("Không tìm thấy ảnh.",404);
  const entry=String(binding.ownerType)==="TASK_CHECKLIST"?await db.taskItemChecklist.findUnique({where:{id:binding.ownerId},select:{taskItemId:true}}):null;
  if(String(binding.ownerType)==="TASK_CHECKLIST"&&!entry)throw new WorkMediaError("Không tìm thấy đầu việc.",404);
  return {binding,target:{workId:entry?.taskItemId||binding.ownerId,...(entry?{entryId:binding.ownerId}:{})}};
 }
 async function list(target:WorkMediaTarget,auth:unknown):Promise<WorkImages | WorkDocuments> {
  const access=await authorize(target,auth,false,db);
  const bindings=await db.mediaBinding.findMany({where:{ownerType:ownerType(access.ownerType),ownerId:access.ownerId,mediaObject:{mimeType:{in:acceptedMimeTypes}},lifecycle:{in:["DRAFT","ATTACHED"]}},include:{mediaObject:{include:{operations:{where:{type:"INGEST"},orderBy:{createdAt:"desc"},take:1,select:{status:true}}}}},orderBy:[{sortOrder:"asc"},{createdAt:"asc"},{id:"asc"}]});
  return {canEdit:access.canEdit,limit,items:bindings.map(binding=>attachment(binding.id,binding.mediaObject.originalFileName,binding.lifecycle==="ATTACHED"&&binding.mediaObject.availability==="AVAILABLE"?"READY":binding.mediaObject.operations[0]?.status==="FAILED"?"FAILED":"PENDING",binding.mediaObject.mimeType,binding.mediaObject.sizeBytes))};
 }
 async function upload(target:WorkMediaTarget,auth:unknown,input:{uploadId:string;bytes:Uint8Array;mimeType:string;name:string}) {
  const access=await authorize(target,auth,true,db);
  if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(input.uploadId))throw new WorkMediaError("Mã lần tải không hợp lệ.");
  const file=document?prepareWorkDocument(input.bytes,input.mimeType,input.name):null;
  const bytes=file?.bytes||await prepare(input.bytes,input.mimeType);
  const contentType=file?.mimeType||"image/webp";
  const checksum=createHash("sha256").update(bytes).digest("hex");
  const receipt=`work-upload:${access.ownerType}:${access.ownerId}:${input.uploadId}`;
  const reservation=await db.$transaction(async tx=>{
   await lock(tx,`${access.ownerType}:${access.ownerId}`,target.workId);const current=await authorize(target,auth,true,tx);
   const existing=await tx.mediaOperation.findUnique({where:{idempotencyKey:receipt},include:{mediaObject:{include:{bindings:{where:{ownerType:ownerType(current.ownerType),ownerId:current.ownerId}}}}}});
   if(existing){
    const object=existing.mediaObject,binding=object?.bindings[0];
    if(existing.requestedByUserId!==current.userId||object?.checksum!==checksum||!binding||binding.lifecycle==="REMOVED"||!isWorkMediaKey(object.storageKey)||object.mimeType!==contentType)throw new WorkMediaError("Lần tải đã thay đổi hoặc đã bị gỡ; hãy chọn ảnh lại.",409);
    return {object,binding,operation:existing};
   }
   const count=await tx.mediaBinding.count({where:{ownerType:ownerType(current.ownerType),ownerId:current.ownerId,mediaObject:{mimeType:{in:acceptedMimeTypes}},lifecycle:{in:["DRAFT","ATTACHED"]}}});
   if(count>=limit)throw new WorkMediaError(`Mỗi công việc/đầu việc tối đa ${limit} ${document?"tài liệu":"ảnh"}.`,409);
   const id=randomUUID(),key=file?mediaPathPolicy.workDocumentOriginal(id,file.format):mediaPathPolicy.workOriginal(id);
   const object=await tx.mediaObject.create({data:{id,bucket,storageKey:key,originalFileName:input.name.replace(/[\x00-\x1f\x7f]/g,"").slice(0,180)||"Ảnh công việc",mimeType:contentType,sizeBytes:BigInt(bytes.length),checksum,availability:"UNVERIFIED"}});
   const binding=await tx.mediaBinding.create({data:{mediaObjectId:id,ownerType:ownerType(current.ownerType),ownerId:current.ownerId,role:"GALLERY",audienceSegment:"UNISEX",pipelineKey:null,lifecycle:"DRAFT",sortOrder:count}});
   const operation=await tx.mediaOperation.create({data:{idempotencyKey:receipt,mediaObjectId:id,type:"INGEST",status:"PENDING",destinationKey:key,requestedByUserId:current.userId,attempts:0}});
   return {object,binding,operation};
  });
  if(reservation.binding.lifecycle==="ATTACHED"&&reservation.operation.status==="SUCCEEDED")return attachment(reservation.binding.id,reservation.object.originalFileName,"READY",reservation.object.mimeType,reservation.object.sizeBytes);
  try {
   await db.mediaOperation.updateMany({where:{id:reservation.operation.id,status:{not:"SUCCEEDED"}},data:{status:"RUNNING",attempts:{increment:1},startedAt:new Date(),lastError:null}});
   const stored=await storage.write({key:reservation.object.storageKey,bytes,contentType,cacheControl:"private, no-store"});
   const verified=await storage.stat(reservation.object.storageKey);
   if(!verified||verified.sizeBytes!==bytes.length||stored.etag&&verified.etag!==stored.etag)throw new Error("Storage verification failed");
   await db.$transaction(async tx=>{
    await lock(tx,`${access.ownerType}:${access.ownerId}`,target.workId);const current=await authorize(target,auth,true,tx);
    const binding=await tx.mediaBinding.findUnique({where:{id:reservation.binding.id}});
    if(!binding||binding.lifecycle==="REMOVED")throw new WorkMediaError("Ảnh đã bị gỡ trong lúc tải.",409);
    await tx.mediaObject.update({where:{id:reservation.object.id},data:{availability:"AVAILABLE",verifiedAt:new Date(),etag:verified.etag}});
    await tx.mediaBinding.update({where:{id:binding.id},data:{lifecycle:"ATTACHED"}});
    await tx.mediaOperation.update({where:{id:reservation.operation.id},data:{status:"SUCCEEDED",completedAt:new Date(),lastError:null}});
    if(binding.lifecycle!=="ATTACHED"){
     const activity=await tx.taskItemActivity.create({data:{taskItemId:target.workId,actorUserId:current.userId,sourceType:"DISCUSSION",title:document?"Đính kèm tài liệu công việc":"Đính kèm ảnh công việc",body:reservation.object.originalFileName,metadataJson:{attachmentId:binding.id,attachmentKind:kind,...(target.entryId?{checklistItemId:target.entryId}:{})}}});
     await queueWorkAttachment(tx,{taskItemId:target.workId,checklistItemId:target.entryId,actorId:current.userId,activityId:activity.id});
    }
   });
   return attachment(reservation.binding.id,reservation.object.originalFileName,"READY",reservation.object.mimeType,reservation.object.sizeBytes);
  } catch(error) {
   await db.mediaOperation.updateMany({where:{id:reservation.operation.id,status:{not:"SUCCEEDED"}},data:{status:"FAILED",lastError:error instanceof Error?error.message.slice(0,1000):"Upload failed"}});
   if(error instanceof WorkMediaError)throw error;
   if(error&&typeof error==="object"&&"status" in error&&error.status===403)throw new WorkMediaError("Quyền truy cập ảnh đã thay đổi.",403);
   throw new WorkMediaError("Không tải được ảnh. Bạn có thể thử lại cùng lần tải.",503);
  }
 }
 async function read(id:string,auth:unknown) {
  const {binding,target}=await targetForBinding(id);await authorize(target,auth,false,db);
  if(binding.lifecycle!=="ATTACHED"||binding.mediaObject.availability!=="AVAILABLE")throw new WorkMediaError("Ảnh chưa sẵn sàng hoặc đã bị gỡ.",404);
  return storage.read(binding.mediaObject.storageKey);
 }
 async function remove(id:string,auth:unknown) {
  const {target}=await targetForBinding(id);const scope=await authorize(target,auth,true,db);
  await db.$transaction(async tx=>{
   await lock(tx,`${scope.ownerType}:${scope.ownerId}`,target.workId);const access=await authorize(target,auth,true,tx);
   const binding=await tx.mediaBinding.findUnique({where:{id}});
   if(!binding||binding.lifecycle==="REMOVED")return;
   await tx.mediaBinding.update({where:{id},data:{lifecycle:"REMOVED"}});
   await tx.taskItemActivity.create({data:{taskItemId:target.workId,actorUserId:access.userId,sourceType:"DISCUSSION",title:document?"Gỡ tài liệu công việc":"Gỡ ảnh công việc"}});
  });
 }
 async function readFile(id:string,auth:unknown){
  const {binding}=await targetForBinding(id);const source=await read(id,auth);
  return {...source,mimeType:binding.mediaObject.mimeType||"application/octet-stream",name:binding.mediaObject.originalFileName||"Tài liệu"};
 }
 return {list,upload,read,readFile,remove};
}
export const workMediaService=createWorkMediaService();

export const workDocumentMediaService=createWorkMediaService({},"document");
