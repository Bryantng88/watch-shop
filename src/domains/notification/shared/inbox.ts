export const INBOX_GROUPS = [{value:"all",label:"Tất cả nhóm"},{value:"work",label:"Công việc"},{value:"orders",label:"Mua bán"},{value:"technical",label:"Kỹ thuật"},{value:"media",label:"Media"},{value:"system",label:"Hệ thống"}] as const;
export type InboxGroup = typeof INBOX_GROUPS[number]["value"];
export type InboxItem = {id:string;type:string;title:string;message:string;priority:string;isRead:boolean;createdAt:string;updatedAt:string;group:string;destination:string|null;unavailableReason:string|null;detailBody?:string;actor?:string;activityAt?:string};
export type InboxPage = {items:InboxItem[];nextCursor:string|null;unreadCount:number};
export const INBOX_CHANGED="admin-notifications-changed";
export const INBOX_SUMMARY="admin-notifications-summary";
export function record(value:unknown):Record<string,unknown>{return value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};}
export function safeNotificationRoute(value:unknown):string|null{
 if(typeof value!=="string"||value.length>1600||/[\\\u0000-\u0020\u007f]/.test(value)||!value.startsWith("/admin/")||value.startsWith("//"))return null;
 try{const url=new URL(value,"https://internal.invalid");return url.origin==="https://internal.invalid"&&url.pathname.startsWith("/admin/")?url.pathname+url.search+url.hash:null;}catch{return null;}
}
export function inboxGroup(type:string){
 const t=type.toLowerCase();
 if(/^(work_|task[._]|ben_|personal_)/.test(t))return "Công việc";
 if(/order|payment|acquisition|shipment|purchase/.test(t))return "Mua bán";
 if(/technical|service/.test(t))return "Kỹ thuật";
 if(/watch|media|content|publish/.test(t))return "Media";
 return "Hệ thống";
}
export function inboxDisplay(row:{title:string;message:string;metadata:unknown}){
 const p=record(record(row.metadata).presentation);
 return {title:typeof p.title==="string"&&p.title.trim()?p.title:row.title,message:typeof p.body==="string"&&p.body.trim()?p.body:row.message};
}
export function parseInboxItem(value:unknown):InboxItem{
 const item=record(value);
 if(!["id","type","title","message","priority","createdAt","updatedAt","group"].every(key=>typeof item[key]==="string")||typeof item.isRead!=="boolean"||![item.createdAt,item.updatedAt].every(date=>Number.isFinite(Date.parse(String(date))))||["detailBody","actor","activityAt"].some(key=>item[key]!==undefined&&typeof item[key]!=="string")||item.destination!==null&&safeNotificationRoute(item.destination)===null||item.unavailableReason!==null&&typeof item.unavailableReason!=="string")throw new Error("Dữ liệu thông báo chưa hợp lệ. Vui lòng tải lại.");
 return item as unknown as InboxItem;
}
export function parseInboxPage(value:unknown):InboxPage{
 const page=record(value);if(!Array.isArray(page.items)||!Number.isSafeInteger(page.unreadCount)||Number(page.unreadCount)<0||page.nextCursor!==null&&typeof page.nextCursor!=="string")throw new Error("Dữ liệu thông báo chưa hợp lệ. Vui lòng tải lại.");
 return {items:page.items.map(parseInboxItem),unreadCount:Number(page.unreadCount),nextCursor:page.nextCursor as string|null};
}
