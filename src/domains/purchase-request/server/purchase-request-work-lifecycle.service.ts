import type { DB } from "@/server/db/client";
import { purchaseRequestWorkId } from "@/domains/personal-work/shared/purchase-request-work";
import { PurchaseRequestWorkStateError } from "../shared/purchase-request-work-error";
/** The source remains a business record, not a second operational queue. */
export async function guardPurchaseRequestWorkMutation(db:DB,taskItemId:string,input:{status?:string;targets?:Array<{type:string;id:string}>;updateBody?:string|null},auth?:unknown) {
 const binding=await db.taskExecution.findFirst({where:{taskItemId,targetType:"PURCHASE_REQUEST"},select:{targetId:true}});
 if(!binding||purchaseRequestWorkId(binding.targetId)!==taskItemId)return;
 await db.$queryRaw`SELECT "id" FROM "PurchaseRequest" WHERE "id"=${binding.targetId} FOR UPDATE`;
 const request=await db.purchaseRequest.findUniqueOrThrow({where:{id:binding.targetId},select:{status:true,orderId:true}});
 if(input.targets&&!input.targets.some(target=>target.type==="PURCHASE_REQUEST"&&target.id===binding.targetId))throw Error("Không gỡ liên kết nguồn của công việc tiếp nhận yêu cầu khách hàng.");
 if(input.status==="DONE"&&request.status!=="COMPLETED")throw new PurchaseRequestWorkStateError("PURCHASE_REQUEST_RESULT_REQUIRED");
 if(input.status==="CANCELLED"&&request.status!=="COMPLETED") {
  const actor=auth&&typeof auth==="object"?auth as {roles?:string[];permissions?:string[]}:{};
  if(!actor.roles?.includes("ADMIN")&&!actor.permissions?.includes("ORDER_UPDATE"))throw Error("Cần quyền sửa đơn hàng để hủy yêu cầu khách hàng.");
  const reason=input.updateBody?.trim();if(!reason)throw Error("Cần lý do hủy yêu cầu khách hàng.");
  await db.purchaseRequest.update({where:{id:binding.targetId},data:{status:"COMPLETED",outcome:"CANCELLED",completionReason:reason,completedAt:new Date()}});
  await db.purchaseRequestActivity.create({data:{purchaseRequestId:binding.targetId,type:"STATUS_CHANGED",note:reason}});
 }
 if(input.status==="TODO"&&request.status==="COMPLETED")throw new PurchaseRequestWorkStateError("PURCHASE_REQUEST_ALREADY_CLOSED");
}
