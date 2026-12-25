import {Prisma} from "@prisma/client";
import {prisma} from "@/server/db/client";
import {systemHealthWhere} from "@/domains/notification/server/inbox-filters";
import {canViewSystemHealth,projectHealthIncidents,type HealthOverview,type HealthService} from "../shared/system-health";

type HealthUser={id:string;roles?:string[];permissions?:string[]};
function recipientWhere(user:HealthUser):Prisma.NotificationWhereInput{return {AND:[{userId:user.id},systemHealthWhere(),...(user.roles?.includes("ADMIN")?[]:[{OR:[{metadata:{path:["adminOnly"],equals:Prisma.AnyNull}},{metadata:{path:["adminOnly"],equals:false}}]}])]};}

export async function systemHealthOverview(user:{id:string;roles?:string[];permissions?:string[]},offset=0,limit=40,filters:{q?:string;service?:string;view?:string}={}):Promise<HealthOverview>{
 if(!canViewSystemHealth(user))throw new Error("Forbidden");
 const [rows,monitor]=await Promise.all([
  prisma.notification.findMany({where:recipientWhere(user),select:{id:true,isRead:true,type:true,title:true,message:true,priority:true,dedupeKey:true,metadata:true,createdAt:true,updatedAt:true},orderBy:[{createdAt:"asc"},{id:"asc"}]}),
  prisma.systemJobControl.findUnique({where:{key:"STOREFRONT_AVAILABILITY_MONITOR"},select:{metadata:true,enabled:true}}),
 ]);
 let incidents=projectHealthIncidents(rows);
 const state=monitor?.metadata&&typeof monitor.metadata==="object"&&!Array.isArray(monitor.metadata)?monitor.metadata as Record<string,unknown>:{};
 const observedAt=typeof state.lastSampleAt==="string"&&Number.isFinite(Date.parse(state.lastSampleAt))?state.lastSampleAt:null;
 const fresh=Boolean(monitor?.enabled&&observedAt&&Date.now()-Date.parse(observedAt)<180_000);
 // Missing/stale checks must never be presented as healthy.
 const website:HealthOverview["website"]={status:!fresh?"unknown":state.incidentId?"warning":Number(state.healthy)>=2?"healthy":"unknown",observedAt};
 // Monitor state is authoritative even when a recipient joined after the alert.
 if(monitor?.enabled&&observedAt){
  if(typeof state.incidentId==="string")incidents=incidents.map(i=>i.service==="website"&&i.status==="open"&&i.id!==`website:${state.incidentId}`&&i.startedAt<=observedAt?{...i,status:"resolved" as const,updatedAt:observedAt,events:[{id:`monitor-closed:${i.id}`,at:observedAt,message:"Giám sát xác nhận phiên sự cố này đã kết thúc; website hiện có một phiên sự cố khác."},...i.events]}:i);
  if(typeof state.incidentId==="string"&&!incidents.some(i=>i.id===`website:${state.incidentId}`)){
   const first=typeof state.firstFailureAt==="string"&&Number.isFinite(Date.parse(state.firstFailureAt))?state.firstFailureAt:observedAt;
   incidents.unshift({id:`website:${state.incidentId}`,title:"Website đang lỗi hoặc phản hồi chậm",service:"website",status:"open",unread:false,startedAt:first,updatedAt:observedAt,events:[{id:`monitor:${state.incidentId}`,at:observedAt,message:"Giám sát website đang ghi nhận sự cố chưa có tín hiệu phục hồi."}]});
  }else if(!state.incidentId&&Number(state.healthy)>=2){
   incidents=incidents.map(i=>i.service==="website"&&i.status==="open"&&i.startedAt<=observedAt?{...i,status:"resolved" as const,updatedAt:observedAt,events:[{id:`monitor-recovery:${i.id}`,at:observedAt,message:"Giám sát xác nhận website ổn định sau hai lần kiểm tra."},...i.events]}:i);
  }
 }
 incidents.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)||a.id.localeCompare(b.id));
 const services=Object.fromEntries((["website","jobs","connections","system"] as HealthService[]).map(service=>[service,{activeCount:incidents.filter(i=>i.service===service&&i.status==="open").length,lastEventAt:incidents.find(i=>i.service===service)?.updatedAt||null}])) as HealthOverview["services"];
 const filtered=incidents.filter(i=>(!filters.view||filters.view==="all"||i.status===filters.view)&&(!filters.service||filters.service==="all"||i.service===filters.service)&&(!filters.q||(i.title+" "+i.events.map(e=>e.message).join(" ")).toLocaleLowerCase("vi").includes(filters.q.toLocaleLowerCase("vi"))));
 const latest=rows.reduce((value,row)=>Math.max(value,(row.updatedAt||row.createdAt)?.getTime()||0),0);
 return {unreadCount:incidents.filter(i=>i.unread).length,readThrough:latest?new Date(latest).toISOString():null,services,activeCount:incidents.filter(i=>i.status==="open").length,resolvedCount:incidents.filter(i=>i.status==="resolved").length,total:incidents.length,website,incidents:filtered.slice(offset,offset+limit),nextOffset:offset+limit<filtered.length?offset+limit:null};
}

/** Reading health notifications never resolves incidents or alters another inbox. */
export async function markSystemHealthRead(user:HealthUser,before:Date){
 if(!canViewSystemHealth(user))throw new Error("Forbidden");
 if(!Number.isFinite(before.getTime())||before.getTime()<0||before.getTime()>Date.now()+5000)throw new Error("Invalid read boundary");
 await prisma.notification.updateMany({where:{AND:[recipientWhere(user),{isRead:false,updatedAt:{lte:before}}]},data:{isRead:true}});
 const overview=await systemHealthOverview(user,0,1);
 return {ok:true,userId:user.id,activeCount:overview.activeCount,unreadCount:overview.unreadCount};
}
