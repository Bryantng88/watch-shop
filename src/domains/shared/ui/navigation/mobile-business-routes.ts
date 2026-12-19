export const MOBILE_BUSINESS_TABS = [
  {key:"watches",label:"Đồng hồ",href:"/admin/ben/watches",permission:"PRODUCT_VIEW"},
  {key:"technical",label:"Kỹ thuật",href:"/admin/services/technician?from=ben",permission:"SERVICE_VIEW"},
  {key:"media",label:"Media",href:"/admin/ben/media",permission:"TASK_VIEW"},
] as const;
export type MobileBusinessKey=typeof MOBILE_BUSINESS_TABS[number]["key"];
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
