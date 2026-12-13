import {createHash} from "node:crypto";
import {prisma,withDbTransaction,type DB} from "@/server/db/client";
import {getAuthUserId} from "@/server/auth/auth-user-id";
import {assertPersonalChecklistAccess,assertPersonalWorkAccess} from "./personal-work.service";
import {record} from "@/domains/notification/shared/inbox";
import type {WorkUpdateReceipt} from "../shared/update-views";
export async function workUpdateReceipts(input:{taskItemId:string;activityIds:string[];markViewed?:boolean},auth:unknown,db:DB=prisma):Promise<WorkUpdateReceipt[]>{
 const userId=getAuthUserId(auth),valid=(id:unknown)=>typeof id==="string"&&/^[\w:-]{1,160}$/.test(id);
 if(!userId||!valid(input.taskItemId)||!Array.isArray(input.activityIds)||!input.activityIds.length||input.activityIds.length>30||!input.activityIds.every(valid))throw Object.assign(new Error("Cập nhật không hợp lệ."),{status:400});
 return withDbTransaction(db,async tx=>{
  // Same lock as share writes: a revoke cannot race the recorded view.
  if(input.markViewed===true) await tx.$queryRaw`SELECT "id" FROM "TaskItem" WHERE "id"=${input.taskItemId} FOR UPDATE`;
  const activities=await tx.taskItemActivity.findMany({where:{taskItemId:input.taskItemId,id:{in:input.activityIds}},include:{updateViews:{select:{userId:true,firstViewedAt:true,contentHash:true}}}});
  if(activities.length!==new Set(input.activityIds).size)throw Object.assign(new Error("Không tìm thấy cập nhật."),{status:404});
  let full=false;
  try{await assertPersonalWorkAccess(input.taskItemId,auth,"VIEW",tx);full=true;}catch(error){if(!(error&&typeof error==="object"&&"status" in error&&error.status===403))throw error;}
  const item=await tx.taskItem.findUniqueOrThrow({where:{id:input.taskItemId},include:{task:true,personalShares:{include:{user:{select:{id:true,name:true,isActive:true}}}},personalOwner:{select:{id:true,name:true,isActive:true}},checklists:{include:{personalShares:{include:{user:{select:{id:true,name:true,isActive:true}}}}}}}});
  const legacyIds=item.task?.kind==="PERSONAL"?[item.task.createdByUserId,item.task.assignedToUserId].filter((id):id is string=>Boolean(id)&&id!==item.personalOwner?.id&&!item.personalShares.some(s=>s.user.id===id)):[];
  const legacyPeople=legacyIds.length?await tx.user.findMany({where:{id:{in:legacyIds}},select:{id:true,name:true,isActive:true}}):[];
  const checkedEntries=new Set<string>();
  const result:WorkUpdateReceipt[]=[];
  for(const activity of activities){
   const contentHash=createHash("sha256").update(activity.title+"\0"+(activity.body||"")).digest("hex");
   const entryId=record(activity.metadataJson).checklistItemId;
   if(!full){if(typeof entryId!=="string")throw Object.assign(new Error("Bạn không có quyền xem cập nhật này."),{status:403});if(!checkedEntries.has(entryId)){await assertPersonalChecklistAccess(item.id,entryId,auth,"VIEW",tx);checkedEntries.add(entryId);}}
   const people=new Map<string,{id:string;name:string|null;isActive:boolean}>();
   if(item.personalOwner)people.set(item.personalOwner.id,item.personalOwner);
   for(const share of item.personalShares)people.set(share.user.id,share.user);
   for(const user of legacyPeople)people.set(user.id,user);
   const entry=item.checklists.find(row=>row.id===entryId);for(const share of entry?.personalShares||[])people.set(share.user.id,share.user);
   const readers=[...people.values()].filter(user=>user.isActive&&user.id!==activity.actorUserId);
   let viewedAt=activity.updateViews.find(view=>view.userId===userId&&view.contentHash===contentHash)?.firstViewedAt;
   if(input.markViewed===true&&readers.some(user=>user.id===userId)){
    const view=await tx.personalWorkUpdateView.upsert({where:{activityId_userId:{activityId:activity.id,userId}},create:{activityId:activity.id,userId,contentHash},update:viewedAt?{}:{contentHash,firstViewedAt:new Date()}});viewedAt=view.firstViewedAt;
   }
   result.push({activityId:activity.id,viewers:readers.filter(user=>full||user.id===userId).map(user=>({id:user.id,name:user.name||"Người dùng",viewedAt:(user.id===userId?viewedAt:activity.updateViews.find(view=>view.userId===user.id&&view.contentHash===contentHash)?.firstViewedAt)?.toISOString()??null}))});
  }
  return result;
 });
}
