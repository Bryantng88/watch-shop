import { chatNotificationAccessMap } from "@/domains/internal-chat/server/chat-notifications";
import {inboxActivityFacts} from "../shared/inbox-detail";
import {businessInboxRecipient} from "./business-inbox-policy";
import {INBOX_NAVIGATION,inboxClassification} from "../shared/inbox-classification";
import {kindFilter,groupFilter,severityFilter} from "./inbox-filters";
import {Prisma} from "@prisma/client";
import {prisma} from "@/server/db/client";
import {inboxDisplay,inboxListDisplay,record,safeNotificationRoute,type InboxItem,type InboxPage} from "../shared/inbox";

export class InboxError extends Error {constructor(message:string,public status=400){super(message);}}
type User={id:string;roles?:string[];permissions?:string[]};
const select={id:true,type:true,title:true,message:true,priority:true,isRead:true,metadata:true,taskId:true,dedupeKey:true,createdAt:true,updatedAt:true} as const;
type Row=Prisma.NotificationGetPayload<{select:typeof select}>;
export function inboxWhere(userId:string,params:URLSearchParams):Prisma.NotificationWhereInput{
 const AND:Prisma.NotificationWhereInput[]=[{userId}];
 const view=params.get("view")||"all";if(!["all","unread","read"].includes(view))throw new InboxError("Trạng thái thông báo không hợp lệ.");
 if(view!=="all")AND.push({isRead:view==="read"});
 const q=(params.get("q")||"").trim();if(q.length>200)throw new InboxError("Nội dung tìm kiếm tối đa 200 ký tự.");
 if(q)AND.push({OR:[{title:{contains:q,mode:"insensitive"}},{message:{contains:q,mode:"insensitive"}},{metadata:{path:["presentation","title"],string_contains:q,mode:"insensitive"}},{metadata:{path:["presentation","body"],string_contains:q,mode:"insensitive"}}]});
 for(const [key,build,label] of [["group",groupFilter,"Nhóm nghiệp vụ"],["kind",kindFilter,"Loại thông báo"],["severity",severityFilter,"Mức độ"]] as const){
  const value=params.get(key)||"all";if(value!=="all"){const filter=build(value);if(!filter)throw new InboxError(`${label} không hợp lệ.`);AND.push(filter);}
 }
 const period=params.get("period")||"all";if(!["all","7","30","90"].includes(period))throw new InboxError("Khoảng thời gian không hợp lệ.");
 if(period!=="all")AND.push({updatedAt:{gte:new Date(Date.now()-Number(period)*86400000)}});
 return {AND};
}
export async function inboxUnreadCount(userId:string){return prisma.notification.count({where:{userId,isRead:false}});}

// Resolve identities in batches; never return raw metadata or entire task records to the browser.
async function presentRows(rows:Row[],user:User):Promise<InboxItem[]>{
 const metas:Record<string,unknown>[]=rows.map(row=>{const m=record(row.metadata);return {...m,taskItemId:m.taskItemId||(m.targetType==="TASK_ITEM"?m.targetId:undefined)};});
 const ids=(field:string)=>[...new Set(metas.map(m=>m[field]).filter((id):id is string=>typeof id==="string"))];
 const personalIds=ids("taskItemId");
 const watchIds=[...new Set([...ids("watchId"),...metas.filter(m=>m.targetType==="WATCH").map(m=>String(m.targetId||""))])];
 const issueIds=[...new Set([...ids("technicalIssueId"),...metas.filter(m=>m.targetType==="TECHNICAL_ISSUE").map(m=>String(m.targetId||""))])];
 const chatMetas=metas.filter(m=>typeof m.internalChatId==="string");
 const chatAccess=await chatNotificationAccessMap(prisma,user.id,chatMetas);
 const [items,watches,issues]=await Promise.all([
 personalIds.length?prisma.taskItem.findMany({where:{id:{in:personalIds}},include:{task:{select:{kind:true,createdByUserId:true,assignedToUserId:true}},personalShares:{where:{userId:user.id}},checklists:{where:{personalShares:{some:{userId:user.id}}},select:{id:true}}}}):[],
 watchIds.length?prisma.watch.findMany({where:{id:{in:watchIds}},select:{id:true,productId:true}}):[],
 issueIds.length?prisma.technicalIssue.findMany({where:{id:{in:issueIds}},select:{id:true,serviceRequestId:true}}):[],
 ]);
 const itemMap=new Map(items.map(item=>[item.id,item])),watchMap=new Map(watches.map(w=>[w.id,w.productId])),issueMap=new Map(issues.map(i=>[i.id,i.serviceRequestId]));
 return rows.map((row,index)=>{
  const m=metas[index],p=record(m.presentation);let destination=safeNotificationRoute(m.route)||safeNotificationRoute(m.link),unavailableReason:string|null=null;
  if(typeof m.internalChatId==="string"&&!chatAccess.get(m.internalChatId+":"+String(m.chatMessageId||"")))unavailableReason="Bạn không còn quyền xem nội dung của thông báo này.";
  if(typeof m.taskItemId==="string"){
   const item=itemMap.get(m.taskItemId),entryId=typeof m.checklistItemId==="string"?m.checklistItemId:null;
   const full=item&&(user.roles?.includes("ADMIN")||item.personalOwnerUserId===user.id||item.personalShares.length>0||item.task?.kind==="PERSONAL"&&(item.task.createdByUserId===user.id||item.task.assignedToUserId===user.id)||!item.personalOwnerUserId&&item.task?.kind!=="PERSONAL"&&(item.assignedToUserId===user.id||item.userId===user.id||item.task?.assignedToUserId===user.id||String(item.note||"").split(/\r?\n/).some(line=>line.startsWith("sharedUserIds:")&&line.slice(14).split(",").includes(user.id))));
   const partial=item&&entryId&&item.checklists.some(entry=>entry.id===entryId);
   if(!item||!full&&!partial||p.scope==="FULL"&&!full)unavailableReason=!item?"Công việc không còn tồn tại.":"Bạn không còn quyền xem nội dung của thông báo này.";
   else if(!destination)destination=`/admin/personal-work?item=${encodeURIComponent(item.id)}${entryId?`&entry=${encodeURIComponent(entryId)}`:""}`;
  }
  if(!destination){
   const target=typeof m.targetId==="string"?m.targetId:null,kind=String(m.targetType||"");
   const product=typeof m.productId==="string"?m.productId:watchMap.get(String(m.watchId|| (kind==="WATCH"?target:"")));
   const issue=issueMap.get(String(m.technicalIssueId||(kind==="TECHNICAL_ISSUE"?target:"")));
   if(product)destination=`/admin/watches/${encodeURIComponent(product)}${typeof m.focus==="string"?`?focus=${encodeURIComponent(m.focus)}`:""}`;
   else if(issue)destination=`/admin/services/${encodeURIComponent(issue)}/technical`;
   else if(m.orderId||kind==="ORDER"&&target)destination=`/admin/orders/${encodeURIComponent(String(m.orderId||target))}`;
   else if(m.serviceRequestId||kind==="SERVICE_REQUEST"&&target)destination=`/admin/services/${encodeURIComponent(String(m.serviceRequestId||target))}`;
   else if(kind==="MEDIA_POST"&&target)destination=`/admin/media-posts/${encodeURIComponent(target)}`;
   else if(m.acquisitionId||kind==="ACQUISITION"&&target)destination=`/admin/acquisitions?focus=${encodeURIComponent(String(m.acquisitionId||target))}`;
   else if(kind==="TASK"&&target)destination=`/admin/tasks/${encodeURIComponent(target)}`;
   else if(row.taskId)destination=`/admin/tasks/${encodeURIComponent(row.taskId)}`;
  }
  if(Array.isArray(m.requiredPermissions)&&!businessInboxRecipient({roles:user.roles||[],permissions:user.permissions||[]},m.requiredPermissions.filter((value):value is string=>typeof value==="string")))unavailableReason="Bạn không còn quyền xem nội dung của thông báo này.";
  if(row.type.startsWith("SYSTEM_STOREFRONT_")&&!user.roles?.includes("ADMIN"))unavailableReason="Bạn không còn quyền xem nội dung của thông báo này.";
  if(!destination&&!unavailableReason)unavailableReason="Thông báo cũ chưa có liên kết nghiệp vụ cụ thể.";
  const display=unavailableReason?.startsWith("Bạn không còn")||unavailableReason==="Công việc không còn tồn tại."?{title:"Thông báo không còn khả dụng",message:unavailableReason}:inboxListDisplay(row);
  return {id:row.id,type:row.type,...display,priority:row.priority,isRead:row.isRead,createdAt:(row.createdAt||row.updatedAt).toISOString(),updatedAt:row.updatedAt.toISOString(),group:inboxClassification(row).groupLabel,kindLabel:inboxClassification(row).kindLabel,severityLabel:inboxClassification(row).severityLabel,destination:unavailableReason?null:destination,unavailableReason};
 });
}
export async function listInbox(user:User,params:URLSearchParams):Promise<InboxPage>{
 const take=Number(params.get("take")||20);if(!Number.isInteger(take)||take<1||take>50)throw new InboxError("Số thông báo mỗi lần phải từ 1 đến 50.");
 const order=params.get("order")||"updated";if(!["updated","created"].includes(order))throw new InboxError("Thứ tự thông báo không hợp lệ.");
 const cursor=params.get("cursor");if(cursor&&(!/^[\w-]{1,160}$/.test(cursor)||!await prisma.notification.findFirst({where:{id:cursor,userId:user.id},select:{id:true}})))throw new InboxError("Mốc tải thêm không còn hợp lệ. Vui lòng tải lại.");
 const [rows,unreadCount]=await Promise.all([prisma.notification.findMany({where:inboxWhere(user.id,params),select,orderBy:order==="created"?[{createdAt:"desc"},{id:"desc"}]:[{updatedAt:"desc"},{id:"desc"}],take:take+1,...(cursor?{cursor:{id:cursor},skip:1}:{})}),inboxUnreadCount(user.id)]);
 return {items:await presentRows(rows.slice(0,take),user),unreadCount,nextCursor:rows.length>take?rows[take-1].id:null};
}
export async function inboxDetail(user:User,id:string){
 const row=await prisma.notification.findFirst({where:{id,userId:user.id},select});if(!row)throw new InboxError("Không tìm thấy thông báo.",404);
 let result=(await presentRows([row],user))[0];
 if(result.title==="Thông báo không còn khả dụng")return result;
 if(inboxClassification(row).kind==="system"&&inboxClassification(row).severity==="error")result={...result,detailBody:inboxDisplay(row).message};
 if(result.unavailableReason)return result;
 const m=record(row.metadata),activityId=typeof m.activityId==="string"?m.activityId:row.dedupeKey?.match(/^work:UPDATED:([^:]+):[^:]+$/)?.[1];
 if(activityId&&typeof m.taskItemId==="string"){
  const activity=await prisma.taskItemActivity.findFirst({where:{id:activityId,taskItemId:m.taskItemId},include:{actorUser:{select:{name:true}}}});
  if(activity&&record(m.presentation).scope==="ENTRY"&&record(activity.metadataJson).checklistItemId!==m.checklistItemId)return result;
  if(activity)return {...result,detailBody:activity.body||"",activityTitle:activity.title,detailFacts:inboxActivityFacts(activity.metadataJson,activity.body),actor:activity.actorUser?.name||"Người phụ trách",activityAt:activity.occurredAt.toISOString()};
 }
 return result;
}
export async function setInboxRead(userId:string,id:string,isRead:boolean){const result=await prisma.notification.updateMany({where:{id,userId},data:{isRead}});if(!result.count)throw new InboxError("Không tìm thấy thông báo.",404);return {ok:true,userId,unreadCount:await inboxUnreadCount(userId)};}
export async function readAllInbox(userId:string){await prisma.notification.updateMany({where:{userId,isRead:false},data:{isRead:true}});return {ok:true,userId,unreadCount:await inboxUnreadCount(userId)};}

/** Counts use the same predicates as the table, in one repeatable snapshot; no row contents are loaded. */
export async function inboxCounts(user:User,params:URLSearchParams){
 inboxWhere(user.id,params); // Validate requested state before removing it from count scopes.
 const base=new URLSearchParams(params);base.set("view","all");
 const scopes=INBOX_NAVIGATION.map(item=>{const scoped=new URLSearchParams(base);scoped.set("kind",item.kind);scoped.set("group",item.group);return inboxWhere(user.id,scoped);});
 let current=INBOX_NAVIGATION.findIndex(item=>item.kind===(params.get("kind")||"all")&&item.group===(params.get("group")||"all"));
 if(current<0){current=scopes.length;scopes.push(inboxWhere(user.id,base));}
 const requests=scopes.map(where=>prisma.notification.groupBy({by:["isRead"],where,_count:{_all:true}}));
 const result=await prisma.$transaction(requests,{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead});
 const totals=result.map(rows=>{const unread=rows.find(row=>!row.isRead)?._count._all||0,read=rows.find(row=>row.isRead)?._count._all||0;return {all:unread+read,read,unread};});
 const states=totals[current],view=params.get("view")||"all";
 return {navigation:Object.fromEntries(INBOX_NAVIGATION.map((item,index)=>[item.value,totals[index].all])),categoryStates:Object.fromEntries(INBOX_NAVIGATION.map((item,index)=>[item.value,totals[index]])),states,total:view==="unread"?states.unread:view==="read"?states.read:states.all};
}
