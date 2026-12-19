export const MOBILE_BUSINESS_TABS = [
  {key:"watches",label:"Đồng hồ",href:"/admin/ben/watches",permission:"PRODUCT_VIEW"},
  {key:"technical",label:"Kỹ thuật",href:"/admin/services/technician?from=ben",permission:"SERVICE_VIEW"},
  {key:"media",label:"Media",href:"/admin/ben/media",permission:"TASK_VIEW"},
] as const;
export type MobileBusinessKey=typeof MOBILE_BUSINESS_TABS[number]["key"];
/** All installed Ben entries use the shared chat; business permissions stay separate. */
export function benChatEntry(params:Record<string,string|string[]|undefined>):string {
  const target=new URLSearchParams(),chat=params.chat,message=params.chatMessage;
  if(typeof chat==="string"&&/^[\w-]{1,128}$/.test(chat)){
    target.set("chat",chat);
    if(chat!=="ben"&&typeof message==="string"&&/^[\w-]{1,128}$/.test(message))target.set("chatMessage",message);
  }
  return "/admin/personal-work"+(target.size?"?"+target.toString():"");
}
export function mobileBusinessSection(path:string):MobileBusinessKey|null {
  if(path==="/admin/ben/watches")return "watches";
  if(path==="/admin/ben/media")return "media";
  if(path==="/admin/services/technician")return "technical";
  return null;
}
export function mobileBusinessReturn(value:string|null):MobileBusinessKey|null {
  if(!value||!value.startsWith("/admin/")||value.startsWith("//")||/[\\\u0000-\u0020]/.test(value))return null;
  try{const url=new URL(value,"https://local.invalid");return url.origin==="https://local.invalid"?mobileBusinessSection(url.pathname):null;}catch{return null;}
}
