/** Only technical health signals leave the personal/business inbox. */
import {isSystemHealthType} from "@/domains/notification/shared/system-health-source";
export const SYSTEM_HEALTH_PATH="/admin/system/health";
export const canViewSystemHealth=(user:{roles?:string[];permissions?:string[]})=>Boolean(user.roles?.includes("ADMIN")||user.permissions?.includes("SYSTEM_JOB_VIEW"));
export type HealthService="website"|"jobs"|"connections"|"system";
export type HealthEvent={id:string;at:string;message:string};
export type HealthIncident={id:string;title:string;service:HealthService;status:"open"|"resolved"|"info";unread:boolean;startedAt:string;updatedAt:string;events:HealthEvent[]};
export type HealthOverview={activeCount:number;unreadCount:number;readThrough:string|null;total:number;resolvedCount:number;services:Record<HealthService,{activeCount:number;lastEventAt:string|null}>;website:{status:"healthy"|"warning"|"unknown";observedAt:string|null};incidents:HealthIncident[];nextOffset:number|null};
export type HealthSource={id:string;type:string;title:string;message:string;priority:string;dedupeKey:string|null;metadata:unknown;createdAt:Date|null;updatedAt?:Date;isRead?:boolean};
const object=(v:unknown):Record<string,unknown>=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
/** Explicit incident ids pair failure/recovery; legacy storefront keys retain their identity. */
export function projectHealthIncidents(rows:HealthSource[]):HealthIncident[]{
 const groups=new Map<string,HealthIncident>();
 for(const row of [...rows].sort((a,b)=>(a.createdAt?.getTime()??a.updatedAt?.getTime()??0)-(b.createdAt?.getTime()??b.updatedAt?.getTime()??0)||a.id.localeCompare(b.id))){
  if(!isSystemHealthType(row.type))continue;
  const occurredAt=row.createdAt||row.updatedAt;if(!occurredAt)continue;
  const m=object(row.metadata),type=row.type.toUpperCase(),service:HealthService=type.startsWith("SYSTEM_STOREFRONT_")||m.monitor==="storefront"?"website":type.startsWith("JOB_")||type.startsWith("SYSTEM_JOB")?"jobs":type.startsWith("SYSTEM_CONNECTION")?"connections":"system";
  const recovered=/(?:_RECOVERED|_RESOLVED|_SUCCEEDED|_SUCCESS)$/.test(type),failed=!recovered&&(/(?:_FAILED|_ERROR)$/.test(type)||["HIGH","URGENT"].includes(row.priority));
  const legacy=service==="website"?row.dedupeKey?.match(/^system:storefront:(.+):(FAILED|RECOVERED):[^:]+$/)?.[1]:undefined;
  const explicit=typeof m.incidentId==="string"?m.incidentId:legacy;
  // Never merge unrelated jobs just because their titles or timestamps match.
  const key=explicit?`${service}:${explicit}`:row.id;
  const at=occurredAt.toISOString(),previous=groups.get(key);
  const message=failed&&service!=="website"?"Xử lý hệ thống chưa thành công. Kiểm tra nhật ký tác vụ để xem chi tiết.":row.message;
  const status=recovered?"resolved":failed?"open":previous?.status||"info";
  groups.set(key,{id:key,title:previous?.title||row.title,service,status,unread:Boolean(previous?.unread||row.isRead===false),startedAt:previous?.startedAt||at,updatedAt:at,events:[...(previous?.events||[]),{id:row.id,at,message}]});
 }
 return [...groups.values()].map(incident=>({...incident,events:incident.events.reverse()})).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)||a.id.localeCompare(b.id));
}
