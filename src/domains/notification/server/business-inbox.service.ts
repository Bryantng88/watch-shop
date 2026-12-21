import {effectiveEventPolicy} from "./policy.service";
import {audienceMatches,channelEnabled} from "../shared/policy";
import type {Prisma} from "@prisma/client";
import {BUSINESS_INBOX_EVENTS,businessInboxRecipient,paymentInboxPermissions} from "./business-inbox-policy";
export async function queueBusinessInbox(db:Prisma.TransactionClient,event:{id:string;eventKey:string;targetType:string;targetId:string;actorUserId?:string|null;metadataJson?:Prisma.JsonValue|null}){
 const policy=BUSINESS_INBOX_EVENTS[event.eventKey];if(!policy||policy.target!==event.targetType)return 0;
 const deliveryPolicy=await effectiveEventPolicy(db,event.eventKey);if(!deliveryPolicy.inboxEnabled&&!deliveryPolicy.pushEnabled)return 0;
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
 if(event.eventKey === "technical_issue.vendor_report.submitted") route=`/admin/services/vendor-reports/${e}`;
 const users=await db.user.findMany({where:{isActive:true,vendorTechnicalAccount:null,customer:null},select:{id:true,roles:{select:{name:true,permissions:{select:{code:true}}}}}});
 const preferences=await db.notificationPreference.findMany({where:{eventKey:event.eventKey,userId:{in:users.map(u=>u.id)}}});
 const prefs=new Map(preferences.map(p=>[p.userId,p]));
 const recipients=users.filter(user=>audienceMatches(deliveryPolicy,{id:user.id,roles:user.roles.map(r=>r.name)})&&(channelEnabled(deliveryPolicy,prefs.get(user.id),"inbox")||channelEnabled(deliveryPolicy,prefs.get(user.id),"push"))&&businessInboxRecipient({roles:user.roles.map(role=>role.name),permissions:user.roles.flatMap(role=>role.permissions.map(p=>p.code))},permissions));
 // Event/user uniqueness survives worker retries and concurrent enqueue. No money/customer details are copied.
 const payload=event.metadataJson&&typeof event.metadataJson==="object"&&!Array.isArray(event.metadataJson)?event.metadataJson:{};
 const instance=event.eventKey==="technical_issue.vendor_report.submitted"&&typeof payload.eventInstanceId==="string"?payload.eventInstanceId:event.id;
 const result=await db.notification.createMany({data:recipients.map(user=>({userId:user.id,dedupeKey:`business:${instance}:${user.id}`,type:event.eventKey,title:policy.label,message:reference.slice(0,220),metadata:{businessEventLogId:event.id,targetType:event.targetType,targetId:id,route,requiredPermissions:permissions}})),skipDuplicates:true});
 const pushUsers=recipients.filter(u=>channelEnabled(deliveryPolicy,prefs.get(u.id),"push"));
 if(pushUsers.length){
  const subscriptions=await db.benPushSubscription.findMany({where:{userId:{in:pushUsers.map(u=>u.id)}}});
  await db.workPushDelivery.createMany({data:subscriptions.map(subscription=>({notificationKey:`business:${instance}:${subscription.userId}`,userId:subscription.userId,kind:"BUSINESS_INBOX",route:"/admin/personal-work?chat=system-notifications",endpoint:subscription.endpoint,subscriptionVersion:subscription.updatedAt})),skipDuplicates:true});
 }
 return result.count;
}
