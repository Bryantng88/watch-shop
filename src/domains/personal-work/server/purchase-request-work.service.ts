import { prisma, type DB } from "@/server/db/client";
import type { RecordedBusinessEvent } from "@/domains/event/server/business-event.service";
import { runBusinessEventTransaction } from "@/domains/event/server/business-event-transaction";
import { createPersonalWorkItem } from "./personal-work.service";
import { purchaseRequestWorkId } from "../shared/purchase-request-work";
import { queueWorkNotification } from "@/domains/notification/server/work-push.service";
import { workRoute } from "@/domains/notification/server/work-push-policy";
import type { BusinessEventDispatchContext } from "@/domains/event/dispatcher/business-event-consumer.types";

/** Persist normal editor shares so admin inbox, attachments and notifications use the same ACL. */
async function ensureAdminRecipients(db: DB, item: {id: string; title: string; personalOwnerUserId: string | null}) {
  const admins = await db.user.findMany({where:{isActive:true,roles:{some:{name:"ADMIN"}},id:{not:item.personalOwnerUserId??undefined}},select:{id:true}});
  for (const admin of admins) {
    const added = await db.personalTaskShare.createMany({data:[{taskItemId:item.id,userId:admin.id,accessLevel:"EDITOR"}],skipDuplicates:true});
    if (!added.count) continue;
    await db.taskItemActivity.create({data:{taskItemId:item.id,sourceType:"SYSTEM",title:"Chia sẻ công việc cho Admin",metadataJson:{source:"PURCHASE_REQUEST",recipientUserId:admin.id}}});
    await queueWorkNotification(db,{key:`purchase-request:ADMIN_SHARED:${item.id}:${admin.id}`,userId:admin.id,actorId:null,taskItemId:item.id,kind:"SHARED",title:item.title,route:workRoute(item.id,true),presentation:{title:item.title,body:"Yêu cầu khách hàng được chia sẻ tự động cho Admin để cùng xử lý với Admin Sale.",actor:"Hệ thống",scope:"FULL"}});
  }
}

/** Durable consumer: one work per request, never one work per retry or watch. */
export async function ensurePurchaseRequestWork(requestId: string, db: DB = prisma, onEvent?: (event: RecordedBusinessEvent) => void): Promise<{ id: string; created: boolean }> {
  if (db === prisma) return runBusinessEventTransaction((tx, delivery) => ensurePurchaseRequestWork(requestId, tx, event => delivery.track(event)), {consumerMode:"worker",allowNoEvents:true,timeout:15000});
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"purchase-request-work:" + requestId}, 0))`;
  await db.$queryRaw`SELECT "id" FROM "PurchaseRequest" WHERE "id"=${requestId} FOR UPDATE`;
  const request = await db.purchaseRequest.findUniqueOrThrow({where:{id:requestId},include:{items:{orderBy:{createdAt:"asc"}}}});
  const id = purchaseRequestWorkId(request.id);
  const existing = await db.taskItem.findUnique({where:{id},select:{id:true,title:true,personalOwnerUserId:true,executions:{where:{targetType:"PURCHASE_REQUEST",targetId:request.id},select:{id:true}}}});
  if (existing) {
    if (!existing.executions.length) throw new Error("PURCHASE_REQUEST_WORK_ID_COLLISION");
    await ensureAdminRecipients(db,existing);
    return {id,created:false};
  }
  if (request.status === "COMPLETED" || request.orderId) throw Object.assign(new Error("Không tạo việc mới cho yêu cầu đã kết thúc. Lịch sử được giữ nguyên."),{code:"PURCHASE_REQUEST_TERMINAL"});
  const eligible = await db.user.findMany({where:{isActive:true,roles:{some:{name:"SALE_ADMIN"}}},orderBy:{id:"asc"},select:{id:true},take:2});
  const assigned = request.assignedUserId ? await db.user.findFirst({where:{id:request.assignedUserId,isActive:true,roles:{some:{name:"SALE_ADMIN"}}},select:{id:true}}) : null;
  const recipient = assigned ?? (eligible.length === 1 ? eligible[0] : null);
  if (!recipient) throw new Error(eligible.length === 0 ? "SALE_ADMIN_NOT_CONFIGURED: Cần tài khoản SALE_ADMIN đang hoạt động." : "SALE_ADMIN_AMBIGUOUS: Cần xác định người nhận yêu cầu, không tự chọn tài khoản.");
  const title = `Xử lý yêu cầu ${request.reference} · ${request.customerName}`;
  const note = `Yêu cầu ${request.reference}. Mở thông tin yêu cầu để xem khách hàng và các Watch theo quyền nghiệp vụ.`;
  const item = await createPersonalWorkItem({title,note,domain:"SALES",workType:"CUSTOMER_FOLLOW_UP",dueAt:request.followUpAt?.toISOString()??null,reminderMinutes:null,targets:[{type:"PURCHASE_REQUEST",id:request.id,label:request.customerName,secondary:request.reference,href:`/admin/purchase-requests/${encodeURIComponent(request.id)}`} ]},{userId:recipient.id},db,{systemId:id,onEvent});
  await ensureAdminRecipients(db,item);
  await db.purchaseRequest.update({where:{id:request.id},data:{assignedUserId:recipient.id}});
  await db.taskItemActivity.create({data:{taskItemId:id,sourceType:"SYSTEM",title:"Tiếp nhận yêu cầu mua hàng",body:`${request.reference} · Công việc được giao tự động cho Admin Sale.`,metadataJson:{source:"PURCHASE_REQUEST",purchaseRequestId:request.id}}});
  await queueWorkNotification(db,{key:`purchase-request:ASSIGNED:${request.id}:${recipient.id}`,userId:recipient.id,actorId:null,taskItemId:id,kind:"ASSIGNED",title,route:workRoute(id,true),presentation:{title,body:`Yêu cầu mua hàng mới từ ${request.customerName}. Mở công việc để xử lý.`,actor:"Hệ thống",scope:"FULL"}});
  return {id,created:true};
}
export async function consumePurchaseRequestWork(db: DB, context: BusinessEventDispatchContext, onEvent?: (event: RecordedBusinessEvent) => void): Promise<unknown> {
  if (context.targetType !== "PURCHASE_REQUEST" || !["purchase_request.created","purchase_request.items_added"].includes(context.eventKey)) return {ok:true,skipped:true,reason:"NOT_PURCHASE_REQUEST_INTAKE"};
  if(db === prisma)return runBusinessEventTransaction((tx,delivery)=>consumePurchaseRequestWork(tx,context,event=>delivery.track(event)),{consumerMode:"worker",allowNoEvents:true,timeout:15000});
  const request = await db.purchaseRequest.findUnique({where:{id:context.targetId},select:{status:true,orderId:true,reference:true}});
  if (!request) throw new Error("PURCHASE_REQUEST_NOT_FOUND");
  if (request.status === "COMPLETED" || request.orderId) return {ok:true,skipped:true,reason:"PURCHASE_REQUEST_TERMINAL"};
  const work=await ensurePurchaseRequestWork(context.targetId,db,onEvent);
  if(context.eventKey === "purchase_request.items_added") {
    const instance=context.idempotencyKey||context.eventInstanceId||(context.eventLog as {id?:string}|null)?.id;
    if(!instance)throw Error("PURCHASE_REQUEST_EVENT_ID_REQUIRED");
    const activityId=purchaseRequestWorkId(`activity:${instance}`);
    const item=await db.taskItem.findUniqueOrThrow({where:{id:work.id},include:{personalShares:true}});
    const body=`Khách bổ sung Watch vào yêu cầu ${request.reference}. Mở yêu cầu để xem danh sách hiện tại.`;
    await db.taskItemActivity.upsert({where:{id:activityId},update:{},create:{id:activityId,taskItemId:work.id,sourceType:"SYSTEM",title:"Khách bổ sung Watch",body,metadataJson:{source:"PURCHASE_REQUEST",purchaseRequestId:context.targetId,eventId:instance}}});
    for(const userId of new Set([item.personalOwnerUserId,...item.personalShares.map(share=>share.userId)]))if(userId)await queueWorkNotification(db,{key:`purchase-request:UPDATED:${instance}:${userId}`,userId,actorId:null,taskItemId:work.id,kind:"UPDATED",title:item.title,route:workRoute(work.id,true),presentation:{title:item.title,body,actor:"Khách hàng",scope:"FULL"}});
  }
  return {ok:true,...work};
}
