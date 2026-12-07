import type {Prisma} from "@prisma/client";
import {BUSINESS_INBOX_EVENTS,businessInboxRecipient,paymentInboxPermissions} from "./business-inbox-policy";
export async function queueBusinessInbox(db:Prisma.TransactionClient,event:{id:string;eventKey:string;targetType:string;targetId:string;actorUserId?:string|null}){
 const policy=BUSINESS_INBOX_EVENTS[event.eventKey];if(!policy||policy.target!==event.targetType)return 0;
 const id=event.targetId,e=encodeURIComponent(id);let reference=id,route="",permissions=[policy.permission];
 switch(event.targetType){
 case "WATCH":{const watch=await db.watch.findUnique({where:{id},select:{productId:true,product:{select:{title:true,sku:true}}}});if(!watch)return 0;reference=watch.product.title||id;route=`/admin/coordination/operation?view=media-production-flow&flowQuery=${encodeURIComponent(watch.product.sku||reference)}`;break;}
 case "TECHNICAL_ISSUE":{const issue=await db.technicalIssue.findUnique({where:{id},select:{serviceRequestId:true,summary:true}});if(!issue)return 0;reference=issue.summary||id;route=`/admin/services/${encodeURIComponent(issue.serviceRequestId)}/technical`;break;}
 case "SERVICE_REQUEST":{const item=await db.serviceRequest.findUnique({where:{id},select:{refNo:true}});if(!item)return 0;reference=item.refNo||id;route=`/admin/services/${e}`;break;}
 case "PAYMENT":{const item=await db.payment.findUnique({where:{id},select:{refNo:true,type:true}});if(!item)return 0;reference=item.refNo||id;permissions=paymentInboxPermissions(item.type);route=`/admin/coordination/operation?view=payment-collection-flow&flowQuery=${encodeURIComponent(reference)}&paymentId=${e}`;break;}
 case "SHIPMENT":{const item=await db.shipment.findUnique({where:{id},select:{id:true,refNo:true,trackingCode:true}});if(!item)return 0;reference=item.refNo||item.trackingCode||id;route=`/admin/shipments?q=${encodeURIComponent(reference)}`;break;}
 case "MEDIA_POST":{const item=await db.mediaPost.findUnique({where:{id},select:{refNo:true}});if(!item)return 0;reference=item.refNo;route=`/admin/media-posts/${e}`;break;}
 case "ORDER":{const item=await db.order.findUnique({where:{id},select:{refNo:true}});if(!item)return 0;reference=item.refNo||id;route=`/admin/orders/${e}`;break;}
 default:return 0;
 }
 const users=await db.user.findMany({where:{isActive:true},select:{id:true,roles:{select:{name:true,permissions:{select:{code:true}}}}}});
 const recipients=users.filter(user=>businessInboxRecipient({roles:user.roles.map(role=>role.name),permissions:user.roles.flatMap(role=>role.permissions.map(p=>p.code))},permissions));
 // Event/user uniqueness survives worker retries and concurrent enqueue. No money/customer details are copied.
 const result=await db.notification.createMany({data:recipients.map(user=>({userId:user.id,dedupeKey:`business:${event.id}:${user.id}`,type:event.eventKey,title:policy.label,message:reference.slice(0,220),metadata:{businessEventLogId:event.id,targetType:event.targetType,targetId:id,route,requiredPermissions:permissions}})),skipDuplicates:true});
 return result.count;
}
