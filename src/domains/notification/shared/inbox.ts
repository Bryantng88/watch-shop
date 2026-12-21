import {GROUP_RULES,INBOX_NAVIGATION,inboxClassification,type SourceRow} from "./inbox-classification";
export const INBOX_GROUPS = [{value:"all",label:"Tất cả nhóm nghiệp vụ"},...GROUP_RULES.filter(group=>group.value==="work").map(({value,label})=>({value,label})),...GROUP_RULES.filter(group=>group.value!=="work").map(({value,label})=>({value,label})),{value:"other",label:"Khác"}] as const;
export type InboxGroup = typeof INBOX_GROUPS[number]["value"];
export type InboxItem = {imageUrl?:string|null;id:string;type:string;title:string;message:string;priority:string;isRead:boolean;createdAt:string;updatedAt:string;group:string;destination:string|null;unavailableReason:string|null;detailBody?:string;activityTitle?:string;detailFacts?:{label:string;value:string}[];actor?:string;activityAt?:string;kindLabel?:string;severityLabel?:string};
export type InboxPage = {items:InboxItem[];nextCursor:string|null;unreadCount:number};
export const INBOX_CHANGED="admin-notifications-changed";
export const INBOX_SUMMARY="admin-notifications-summary";
export function record(value:unknown):Record<string,unknown>{return value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};}
export function safeNotificationRoute(value:unknown):string|null{
 if(typeof value!=="string"||value.length>1600||/[\\\u0000-\u0020\u007f]/.test(value)||!value.startsWith("/admin/")||value.startsWith("//"))return null;
 try{const url=new URL(value,"https://internal.invalid");return url.origin==="https://internal.invalid"&&url.pathname.startsWith("/admin/")?url.pathname+url.search+url.hash:null;}catch{return null;}
}
export function inboxGroup(type:string){return inboxClassification({type}).groupLabel;}
export function inboxDisplay(row:{title:string;message:string;metadata:unknown}){
 const p=record(record(row.metadata).presentation);
 return {title:typeof p.title==="string"&&p.title.trim()?p.title:row.title,message:typeof p.body==="string"&&p.body.trim()?p.body:row.message};
}
export function parseInboxItem(value:unknown):InboxItem{
 const item=record(value);
 if(!["id","type","title","message","priority","createdAt","updatedAt","group"].every(key=>typeof item[key]==="string")||typeof item.isRead!=="boolean"||![item.createdAt,item.updatedAt].every(date=>Number.isFinite(Date.parse(String(date))))||["detailBody","activityTitle","actor","activityAt","kindLabel","severityLabel"].some(key=>item[key]!==undefined&&typeof item[key]!=="string")||item.destination!==null&&safeNotificationRoute(item.destination)===null||item.unavailableReason!==null&&typeof item.unavailableReason!=="string")throw new Error("Dữ liệu thông báo chưa hợp lệ. Vui lòng tải lại.");
 if(item.imageUrl!==undefined&&item.imageUrl!==null&&(typeof item.imageUrl!=="string"||item.imageUrl.length>4096||!/^https?:\/\/|^\/(?!\/)/i.test(item.imageUrl)))throw new Error("Ảnh thông báo không hợp lệ.");
 if(item.detailFacts!==undefined&&(!Array.isArray(item.detailFacts)||item.detailFacts.length>8||item.detailFacts.some(fact=>{const f=record(fact);return typeof f.label!=='string'||f.label.length>80||typeof f.value!=='string'||f.value.length>1000;})))throw new Error("Dữ liệu chi tiết thông báo chưa hợp lệ.");
 return item as unknown as InboxItem;
}
export function parseInboxPage(value:unknown):InboxPage{
 const page=record(value);if(!Array.isArray(page.items)||!Number.isSafeInteger(page.unreadCount)||Number(page.unreadCount)<0||page.nextCursor!==null&&typeof page.nextCursor!=="string")throw new Error("Dữ liệu thông báo chưa hợp lệ. Vui lòng tải lại.");
 return {items:page.items.map(parseInboxItem),unreadCount:Number(page.unreadCount),nextCursor:page.nextCursor as string|null};
}

export function inboxListDisplay(row:SourceRow&{title:string;message:string;metadata:unknown}){const display=inboxDisplay(row),classification=inboxClassification(row);return classification.kind==="system"&&classification.severity==="error"?{...display,message:"Xử lý hệ thống chưa thành công. Mở chi tiết để xem lỗi."}:display;}

export type InboxReadCounts={all:number;unread:number;read:number};
export type InboxCounts={navigation:Record<string,number>;categoryStates:Record<string,InboxReadCounts>;states:InboxReadCounts;total:number};
export function parseInboxCounts(value:unknown):InboxCounts{
 const data=record(value),navigation=record(data.navigation),states=record(data.states),categories=record(data.categoryStates);
 const valid=(value:unknown)=>Number.isSafeInteger(value)&&Number(value)>=0;
 if(!INBOX_NAVIGATION.every(item=>{const counts=record(categories[item.value]);return valid(navigation[item.value])&&[counts.all,counts.read,counts.unread].every(valid)&&counts.all===navigation[item.value]&&Number(counts.all)===Number(counts.read)+Number(counts.unread);})||![states.all,states.read,states.unread,data.total].every(valid)||Number(states.all)!==Number(states.read)+Number(states.unread))throw new Error("Chưa xác nhận được số lượng thông báo.");
 return data as unknown as InboxCounts;
}
