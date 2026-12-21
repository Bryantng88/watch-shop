import {Prisma} from "@prisma/client";
import {prisma,type DB} from "@/server/db/client";
import {chatPosition} from "@/domains/internal-chat/shared/chat-presentation";
import {POLICY_EVENTS,policyEvent} from "./policy-catalog";
import {audienceMatches,channelEnabled,defaultPolicy,notificationIsCurrent,policyInput,preferenceInput,type EventPolicy,type PolicyConsoleData,type PolicyRow} from "../shared/policy";
export class NotificationPolicyError extends Error{constructor(message:string,public status=400){super(message);}}
const strings=(v:unknown)=>Array.isArray(v)?v.filter((x):x is string=>typeof x==="string"):[];
function fromRow(row:Awaited<ReturnType<typeof prisma.notificationEventPolicy.findUnique>>,key:string):EventPolicy{return row?{...row,recipientMode:row.recipientMode==="ELIGIBLE"?"ELIGIBLE":"CUSTOM",roleNames:strings(row.roleNames),userIds:strings(row.userIds)}:defaultPolicy(key);}
const json=(v:unknown)=>JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;
async function admin(db:DB,userId:string){const actor=await db.user.findFirst({where:{id:userId,isActive:true,vendorTechnicalAccount:null,customer:null,roles:{some:{name:"ADMIN"}}},select:{id:true}});if(!actor)throw new NotificationPolicyError("Chỉ Admin được quản lý quy tắc thông báo.",403);}
export async function archivedBefore(db:DB=prisma){return (await db.notificationInboxState.findUnique({where:{id:"default"},select:{archivedBefore:true}}))?.archivedBefore||new Date(0);}
export function archivePredicate(boundary:Date):Prisma.NotificationWhereInput{return {updatedAt:{lt:boundary}};}
export async function notificationVisibility(userId:string,history=false,db:DB=prisma):Promise<Prisma.NotificationWhereInput>{
 const [boundary,rows,prefs,user]=await Promise.all([archivedBefore(db),db.notificationEventPolicy.findMany(),db.notificationPreference.findMany({where:{userId}}),db.user.findFirst({where:{id:userId,isActive:true,vendorTechnicalAccount:null,customer:null},select:{id:true,roles:{select:{name:true}}}})]);
 if(!user)return {id:"__no_active_staff__"};
 if(history)return archivePredicate(boundary);
 const map=new Map(rows.map(r=>[r.eventKey,r])),preferences=new Map(prefs.map(r=>[r.eventKey,r]));
 const keys=[...new Set([...POLICY_EVENTS.map(e=>e.eventKey),...rows.map(r=>r.eventKey)])].filter(key=>{const p=fromRow(map.get(key)||null,key);return channelEnabled(p,preferences.get(key),"inbox")&&audienceMatches(p,{id:user.id,roles:user.roles.map(r=>r.name)});});
 return {AND:[{NOT:archivePredicate(boundary)},{OR:[{type:{startsWith:"INTERNAL_CHAT_"}},{type:{in:keys}}]}]};
}
export async function effectiveEventPolicy(db:DB,key:string){return fromRow(await db.notificationEventPolicy.findUnique({where:{eventKey:key}}),key);}
export async function allowedNotificationPush(db:DB,userId:string,notification:{type:string;createdAt:Date|null;updatedAt:Date}){
 if(!notificationIsCurrent(notification.updatedAt,await archivedBefore(db)))return false;
 if(notification.type.startsWith("INTERNAL_CHAT_"))return true;
 const [policy,pref,user]=await Promise.all([effectiveEventPolicy(db,notification.type),db.notificationPreference.findUnique({where:{userId_eventKey:{userId,eventKey:notification.type}}}),db.user.findFirst({where:{id:userId,isActive:true,vendorTechnicalAccount:null,customer:null},select:{id:true,roles:{select:{name:true}}}})]);
 return !!user&&!!policyEvent(notification.type)?.pushSupported&&channelEnabled(policy,pref||undefined,"push")&&audienceMatches(policy,{id:user.id,roles:user.roles.map(r=>r.name)});
}
async function rows(db:DB):Promise<PolicyRow[]>{const [saved,rules]=await Promise.all([db.notificationEventPolicy.findMany(),db.notificationRule.findMany({where:{channel:"ZALO_OA",enabled:true},select:{eventKey:true}})]);const map=new Map(saved.map(r=>[r.eventKey,r]));return POLICY_EVENTS.map(e=>({...e,...fromRow(map.get(e.eventKey)||null,e.eventKey),zaloEnabled:e.zaloSupported&&fromRow(map.get(e.eventKey)||null,e.eventKey).zaloEnabled,zaloRuleCount:rules.filter(r=>r.eventKey===e.eventKey).length}));}
export async function policyConsole(userId:string):Promise<PolicyConsoleData>{
 await admin(prisma,userId);
 const [items,roles,users,state]=await Promise.all([rows(prisma),prisma.role.findMany({orderBy:{name:"asc"},select:{name:true}}),prisma.user.findMany({where:{isActive:true,vendorTechnicalAccount:null,customer:null},orderBy:[{name:"asc"},{id:"asc"}],select:{id:true,name:true,username:true}}),prisma.notificationInboxState.findUnique({where:{id:"default"}})]);
 const boundary=state?.archivedBefore||new Date(0),[activeUnread,archivedCount]=await Promise.all([prisma.notification.count({where:{AND:[{userId,isRead:false},await notificationVisibility(userId)]}}),prisma.notification.count({where:archivePredicate(boundary)})]);
 return {userId,rows:items,roles:roles.map(r=>({name:r.name,label:chatPosition([r])||r.name})),users:users.map(u=>({id:u.id,name:u.name||u.username||"Thành viên"})),archivedBefore:boundary.toISOString(),archiveVersion:state?.version||0,activeUnread,archivedCount};
}
export async function saveEventPolicy(userId:string,input:unknown){
 const parsed=policyInput.safeParse(input);if(!parsed.success)throw new NotificationPolicyError(parsed.error.issues[0]?.message||"Quy tắc chưa hợp lệ.");
 const value=parsed.data,event=policyEvent(value.eventKey);if(!event)throw new NotificationPolicyError("Sự kiện không được hỗ trợ.");
 if(value.inboxEnabled&&!event.inboxSupported)throw new NotificationPolicyError("Sự kiện này chưa có luồng thông báo trong ứng dụng.");
 if(value.pushEnabled&&!event.pushSupported)throw new NotificationPolicyError("Sự kiện này chưa hỗ trợ gửi đẩy.");
 if(value.zaloEnabled&&!event.zaloSupported)throw new NotificationPolicyError("Sự kiện này không dùng Zalo.");
 try{return await prisma.$transaction(async tx=>{
  await admin(tx,userId);const before=await tx.notificationEventPolicy.findUnique({where:{eventKey:value.eventKey}});
  if((before?.version||0)!==value.version)throw new NotificationPolicyError("Quy tắc đã được người khác thay đổi. Tải lại rồi lưu lại.",409);
  const [roles,users]=await Promise.all([tx.role.count({where:{name:{in:[...new Set(value.roleNames)]}}}),tx.user.count({where:{id:{in:[...new Set(value.userIds)]},isActive:true,vendorTechnicalAccount:null,customer:null}})]);
  if(roles!==new Set(value.roleNames).size||users!==new Set(value.userIds).size)throw new NotificationPolicyError("Vai trò hoặc người nhận đã thay đổi. Tải lại danh sách.",409);
  const data={inboxEnabled:value.inboxEnabled,pushEnabled:value.pushEnabled,zaloEnabled:value.zaloEnabled,recipientMode:value.recipientMode,roleNames:[...new Set(value.roleNames)],userIds:[...new Set(value.userIds)],updatedByUserId:userId};
  if(before){const changed=await tx.notificationEventPolicy.updateMany({where:{eventKey:value.eventKey,version:value.version},data:{...data,version:{increment:1}}});if(!changed.count)throw new NotificationPolicyError("Quy tắc đã thay đổi. Vui lòng tải lại.",409);}else await tx.notificationEventPolicy.create({data:{eventKey:value.eventKey,...data}});
  await tx.notificationPolicyAudit.create({data:{actorUserId:userId,eventKey:value.eventKey,action:"SAVE_POLICY",beforeJson:json(before||defaultPolicy(value.eventKey)),afterJson:json({...data,version:value.version+1})}});return {ok:true};
 });}catch(error){if(error instanceof Prisma.PrismaClientKnownRequestError&&["P2002","P2034"].includes(error.code))throw new NotificationPolicyError("Quy tắc vừa thay đổi. Vui lòng tải lại.",409);throw error;}
}
export async function notificationPreferences(userId:string){
 const [items,prefs,boundary,user]=await Promise.all([rows(prisma),prisma.notificationPreference.findMany({where:{userId}}),archivedBefore(),prisma.user.findFirst({where:{id:userId,isActive:true,vendorTechnicalAccount:null,customer:null},select:{id:true,roles:{select:{name:true}}}})]);
 if(!user)throw new NotificationPolicyError("Bạn cần đăng nhập lại.",401);
 const map=new Map(prefs.map(p=>[p.eventKey,p]));return {userId,archivedBefore:boundary.toISOString(),rows:items.filter(e=>(e.inboxEnabled||e.pushEnabled)&&audienceMatches(e,{id:userId,roles:user.roles.map(r=>r.name)})).map(e=>({eventKey:e.eventKey,label:e.label,group:e.group,inboxSupported:e.inboxSupported,pushSupported:e.pushSupported,zaloSupported:e.zaloSupported,inboxEnabled:e.inboxEnabled,pushEnabled:e.pushEnabled,inboxMuted:map.get(e.eventKey)?.inboxMuted||false,pushMuted:map.get(e.eventKey)?.pushMuted||false,version:map.get(e.eventKey)?.version||0}))};
}
export async function savePreference(userId:string,input:unknown){
 const parsed=preferenceInput.safeParse(input);if(!parsed.success||!policyEvent(parsed.data?.eventKey||""))throw new NotificationPolicyError("Tùy chọn thông báo không hợp lệ.");const value=parsed.data;
 try{await prisma.$transaction(async tx=>{
  const user=await tx.user.findFirst({where:{id:userId,isActive:true,vendorTechnicalAccount:null,customer:null},select:{id:true}});if(!user)throw new NotificationPolicyError("Bạn cần đăng nhập lại.",401);
  const before=await tx.notificationPreference.findUnique({where:{userId_eventKey:{userId,eventKey:value.eventKey}}});if((before?.version||0)!==value.version)throw new NotificationPolicyError("Tùy chọn đã thay đổi ở cửa sổ khác. Vui lòng tải lại.",409);
  const data={inboxMuted:value.inboxMuted,pushMuted:value.pushMuted};
  if(before){const result=await tx.notificationPreference.updateMany({where:{userId,eventKey:value.eventKey,version:value.version},data:{...data,version:{increment:1}}});if(!result.count)throw new NotificationPolicyError("Tùy chọn đã thay đổi. Vui lòng tải lại.",409);}else await tx.notificationPreference.create({data:{userId,eventKey:value.eventKey,...data}});
 });return {ok:true,userId};}catch(error){if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2002")throw new NotificationPolicyError("Tùy chọn đã thay đổi. Vui lòng tải lại.",409);throw error;}
}
export async function archiveNotifications(userId:string,input:unknown){
 const value=input as {version?:unknown;confirm?:unknown};if(!value||value.confirm!=="ARCHIVE"||!Number.isInteger(value.version))throw new NotificationPolicyError("Xác nhận lưu trữ chưa hợp lệ.");
 await prisma.$transaction(async tx=>{await admin(tx,userId);const before=await tx.notificationInboxState.findUnique({where:{id:"default"}});if((before?.version||0)!==value.version)throw new NotificationPolicyError("Mốc lưu trữ đã thay đổi. Tải lại trước khi xác nhận.",409);const boundary=new Date();
  if(before){const changed=await tx.notificationInboxState.updateMany({where:{id:"default",version:before.version},data:{archivedBefore:boundary,version:{increment:1},updatedByUserId:userId}});if(!changed.count)throw new NotificationPolicyError("Mốc lưu trữ đã thay đổi.",409);}else await tx.notificationInboxState.create({data:{id:"default",archivedBefore:boundary,updatedByUserId:userId}});
  await tx.notificationPolicyAudit.create({data:{actorUserId:userId,eventKey:"*",action:"ARCHIVE_BEFORE",beforeJson:json(before||{}),afterJson:json({archivedBefore:boundary.toISOString()})}});
 });return {ok:true};
}
