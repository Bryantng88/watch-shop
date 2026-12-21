import {BUSINESS_EVENTS} from "@/domains/event/registry/business-event-registry";
import {BUSINESS_INBOX_EVENTS} from "../shared/business-events";
import type {PolicyEvent} from "../shared/policy";
const work={CREATED:"Công việc mới",ASSIGNED:"Được giao công việc",SHARED:"Được chia sẻ công việc",CHANGED:"Lịch công việc thay đổi",UPDATED:"Công việc có cập nhật",CANCELLED:"Công việc bị hủy",RESTORED:"Công việc mở lại",REMINDER:"Đến giờ nhắc việc"};
const group=(key:string)=>key.startsWith("payment.")?"Thanh toán":key.startsWith("order.")||key.startsWith("shipment.")?"Đơn hàng & giao nhận":key.startsWith("technical_")||key.startsWith("service_")?"Kỹ thuật":key.startsWith("watch.")||key.startsWith("media.")?"Media & đồng hồ":"Nghiệp vụ khác";
export const POLICY_EVENTS:PolicyEvent[]=[...new Map<string,PolicyEvent>([
 ...BUSINESS_EVENTS.map(e=>[e.key,{eventKey:e.key,label:BUSINESS_INBOX_EVENTS[e.key]?.label||e.label,group:group(e.key),inboxSupported:!!BUSINESS_INBOX_EVENTS[e.key],pushSupported:!!BUSINESS_INBOX_EVENTS[e.key],zaloSupported:true}] as const),
 ...Object.entries(BUSINESS_INBOX_EVENTS).map(([key,e])=>[key,{eventKey:key,label:e.label,group:group(key),inboxSupported:true,pushSupported:true,zaloSupported:true}] as const),
 ...Object.entries(work).map(([key,label])=>["WORK_"+key,{eventKey:"WORK_"+key,label,group:"Công việc",inboxSupported:true,pushSupported:true,zaloSupported:false}] as const),
 ...Object.entries({SYSTEM_STOREFRONT_FAILED:"Website cần kiểm tra",SYSTEM_STOREFRONT_RECOVERED:"Website đã hoạt động trở lại"}).map(([eventKey,label])=>[eventKey,{eventKey,label,group:"Hệ thống",inboxSupported:true,pushSupported:true,zaloSupported:false}] as const),
 ...Object.entries({SUBTASK_NEEDS_HELP:"Công việc cần hỗ trợ",TASK_ASSIGNED:"Được giao việc",TASK_MENTIONED:"Được nhắc trong công việc"}).map(([eventKey,label])=>[eventKey,{eventKey,label,group:"Công việc",inboxSupported:true,pushSupported:false,zaloSupported:false}] as const),
 ]).values()].sort((a,b)=>a.group.localeCompare(b.group,"vi")||a.label.localeCompare(b.label,"vi"));
export function policyEvent(key:string){return POLICY_EVENTS.find(e=>e.eventKey===key);}
