import type { DB } from "@/server/db/client";
import { purchaseRequestWorkId } from "../shared/purchase-request-work";
import { queueWorkNotification } from "@/domains/notification/server/work-push.service";
import { workRoute } from "@/domains/notification/server/work-push-policy";
/** Called within the request/order command transaction, after its confirmed outcome. */
export async function resolvePurchaseRequestWork(db: DB, requestId:string, actorId?:string|null, reason?:string|null, cancelled=false) {
 const id=purchaseRequestWorkId(requestId);
 await db.$queryRaw`SELECT "id" FROM "TaskItem" WHERE "id"=${id} FOR UPDATE`;
 const item=await db.taskItem.findUnique({where:{id},include:{personalShares:true,checklists:{select:{isDone:true}}}});
 if(!item||item.status==="DONE"||item.status==="CANCELLED")return;
 // Resolving the source must not fabricate completion of outstanding checklist entries.
 const unfinished=item.checklists.some(entry=>!entry.isDone);
 if(cancelled||!unfinished){
  const changed=await db.taskItem.updateMany({where:{id,status:{notIn:["DONE","CANCELLED"]}},data:cancelled?{status:"CANCELLED",cancelledAt:new Date()}:{status:"DONE",isDone:true,progressPercent:100,completedAt:new Date()}});
  if(!changed.count)return;
 }
 const body=unfinished&&!cancelled?`${reason||"Yêu cầu đã kết thúc."} Các đầu việc chưa xong được giữ nguyên; hoàn tất chúng trước khi kết thúc công việc.`:reason||"Yêu cầu đã có kết quả xử lý.";
 const activity=await db.taskItemActivity.create({data:{taskItemId:id,sourceType:"SYSTEM",actorUserId:actorId??null,title:cancelled?"Hủy yêu cầu mua hàng":unfinished?"Yêu cầu đã có kết quả":"Hoàn tất yêu cầu mua hàng",body,metadataJson:{source:"PURCHASE_REQUEST",purchaseRequestId:requestId}}});
 for(const userId of new Set([item.personalOwnerUserId,...item.personalShares.map(share=>share.userId)]))if(userId)await queueWorkNotification(db,{key:`purchase-request:RESOLVED:${activity.id}:${userId}`,userId,actorId,taskItemId:id,kind:cancelled?"CANCELLED":"UPDATED",title:item.title,route:workRoute(id,true),presentation:{title:item.title,body,actor:"Hệ thống",scope:"FULL"}});
}
