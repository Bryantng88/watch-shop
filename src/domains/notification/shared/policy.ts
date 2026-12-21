import {z} from "zod";
export type PolicyEvent={eventKey:string;label:string;group:string;inboxSupported:boolean;pushSupported:boolean;zaloSupported:boolean};
export type EventPolicy={eventKey:string;inboxEnabled:boolean;pushEnabled:boolean;zaloEnabled:boolean;recipientMode:"ELIGIBLE"|"CUSTOM";roleNames:string[];userIds:string[];version:number};
export type Preference={eventKey:string;inboxMuted:boolean;pushMuted:boolean;version:number};
export type PolicyRow=PolicyEvent&EventPolicy&{zaloRuleCount:number};
export type PolicyConsoleData={userId:string;rows:PolicyRow[];roles:{name:string;label:string}[];users:{id:string;name:string}[];archivedBefore:string;archiveVersion:number;activeUnread:number;archivedCount:number};
export type PreferenceData={userId:string;rows:(PolicyEvent&Pick<EventPolicy,"inboxEnabled"|"pushEnabled">&Preference)[];archivedBefore:string};
export const policyInput=z.object({eventKey:z.string().min(1).max(160),inboxEnabled:z.boolean(),pushEnabled:z.boolean(),zaloEnabled:z.boolean(),recipientMode:z.enum(["ELIGIBLE","CUSTOM"]),roleNames:z.array(z.string().min(1).max(100)).max(50),userIds:z.array(z.string().uuid()).max(100),version:z.number().int().min(0)}).strict().refine(v=>v.recipientMode!=="CUSTOM"||v.roleNames.length+v.userIds.length>0,{message:"Chọn ít nhất một vai trò hoặc người nhận."});
export const preferenceInput=z.object({eventKey:z.string().min(1).max(160),inboxMuted:z.boolean(),pushMuted:z.boolean(),version:z.number().int().min(0)}).strict();
export function defaultPolicy(eventKey:string):EventPolicy{
 const actionable=["SUBTASK_NEEDS_HELP","TASK_ASSIGNED","TASK_MENTIONED","WORK_ASSIGNED","WORK_SHARED","WORK_REMINDER","WORK_CHANGED","WORK_CANCELLED","SYSTEM_STOREFRONT_FAILED","SYSTEM_STOREFRONT_RECOVERED","technical_issue.vendor_report.submitted","watch.content.submitted","watch.content.rejected","watch.image.submitted","watch.image.rejected","watch.media.ready_for_publish","watch.media.recalled","media.post.ready_for_publish","payment.exception_marked"];
 return {eventKey,inboxEnabled:actionable.includes(eventKey),pushEnabled:["WORK_ASSIGNED","WORK_SHARED","WORK_REMINDER","SYSTEM_STOREFRONT_FAILED"].includes(eventKey),zaloEnabled:true,recipientMode:"ELIGIBLE",roleNames:[],userIds:[],version:0};
}
export function audienceMatches(policy:Pick<EventPolicy,"recipientMode"|"roleNames"|"userIds">,user:{id:string;roles:string[]}){return policy.recipientMode==="ELIGIBLE"||policy.userIds.includes(user.id)||user.roles.some(r=>policy.roleNames.includes(r));}
export function channelEnabled(policy:EventPolicy,preference:Partial<Preference>|undefined,channel:"inbox"|"push"){return channel==="inbox"?policy.inboxEnabled&&!preference?.inboxMuted:policy.pushEnabled&&!preference?.pushMuted;}
export function notificationIsCurrent(updatedAt:Date,boundary:Date){return updatedAt.getTime()>=boundary.getTime();}
