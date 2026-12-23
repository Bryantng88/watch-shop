import type {SVGProps} from "react";
import {Bell,ClipboardList,Watch,Wrench,Images,ShoppingBag,PackagePlus,House,Workflow,Users,ContactRound,Handshake,Truck,CreditCard,ChartNoAxesCombined,Globe,Settings,Activity,Tags,Coffee,CalendarDays} from "lucide-react";
import {ADMIN_UI_FOUNDATION as f} from "../admin-design-contract/admin-ui.foundation";
export const SYSTEM_IDENTITY_ICONS = [
 {id:"coffee",label:"Cà phê",description:"Công việc quán cà phê"},
 {id:"event",label:"Sự kiện",description:"Lịch và sự kiện"},
 {id:"notification",label:"Thông báo",description:"Bản tin và cập nhật hệ thống"},
 {id:"work",label:"Công việc",description:"Đầu việc, checklist và lịch nhắc"},
 {id:"watch",label:"Đồng hồ",description:"Sản phẩm và kho đồng hồ"},
 {id:"technical",label:"Kỹ thuật",description:"Phiếu kỹ thuật và sửa chữa"},
 {id:"media",label:"Media",description:"Ảnh, tệp và nội dung"},
 {id:"order",label:"Đơn hàng",description:"Bán hàng và giao nhận"},
 {id:"acquisition",label:"Phiếu nhập",description:"Tiếp nhận và nhập hàng"},
 {id:"home",label:"Trang chủ",description:"Tổng quan hệ thống"},
 {id:"operations",label:"Vận hành",description:"Điều phối và quy trình"},
 {id:"contacts",label:"Danh bạ",description:"Khách hàng và nhà cung cấp"},
 {id:"users",label:"Người dùng",description:"Tài khoản và vai trò"},
 {id:"consignment",label:"Ký gửi",description:"Tiếp nhận và quản lý ký gửi"},
 {id:"shipment",label:"Vận chuyển",description:"Giao nhận và vận đơn"},
 {id:"payment",label:"Thanh toán",description:"Thu chi và đối soát"},
 {id:"report",label:"Báo cáo",description:"Tổng quan và hiệu quả kinh doanh"},
 {id:"website",label:"Website",description:"Nội dung và giao diện website"},
 {id:"system",label:"System",description:"Cấu hình và công cụ hệ thống"},
 {id:"activity",label:"Hoạt động",description:"Nhật ký sự kiện nghiệp vụ"},
 {id:"category",label:"Danh mục",description:"Phân loại và nhãn"},
 {id:"strap",label:"Dây đồng hồ",description:"Dây và phụ kiện đồng hồ"},
] as const;
export type SystemIdentityIconId = typeof SYSTEM_IDENTITY_ICONS[number]["id"];
export type SystemIconVariant = "line"|"soft"|"color";
/** Two separate watch-strap halves: buckle/tang and a perforated pointed end. */
function WatchStrapGlyph(props:SVGProps<SVGSVGElement>){
 return <svg {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
  <rect x="3" y="2" width="8" height="6" rx="1.5"/>
  <path d="M7 2v5M4.5 8v12l2.5 2 2.5-2V8M15 3h5v16l-2.5 3-2.5-3Z"/>
  <circle cx="17.5" cy="7.5" r=".6" fill="currentColor" stroke="none"/>
  <circle cx="17.5" cy="11.5" r=".6" fill="currentColor" stroke="none"/>
  <circle cx="17.5" cy="15.5" r=".6" fill="currentColor" stroke="none"/>
 </svg>;
}
const lineGlyphs={coffee:Coffee,event:CalendarDays,notification:Bell,work:ClipboardList,watch:Watch,technical:Wrench,media:Images,order:ShoppingBag,acquisition:PackagePlus,home:House,operations:Workflow,contacts:ContactRound,users:Users,consignment:Handshake,shipment:Truck,payment:CreditCard,report:ChartNoAxesCombined,website:Globe,system:Settings,activity:Activity,category:Tags,strap:WatchStrapGlyph};
export function SystemIdentityIcon({iconId,className,size,variant="color"}:{iconId:SystemIdentityIconId;className?:string;size?:number;variant?:SystemIconVariant}){
 const color=f.identityIcon.colors[iconId],Glyph=lineGlyphs[iconId];
 if(variant!=="color")return <svg data-system-icon={iconId} viewBox="0 0 64 64" width={size??"100%"} height={size??"100%"} className={className} aria-hidden="true" focusable="false">{variant==="soft"&&<circle cx="32" cy="32" r="32" fill={color} opacity=".1"/>}<Glyph x={variant==="line"?4:14} y={variant==="line"?4:14} width={variant==="line"?56:36} height={variant==="line"?56:36} color={variant==="line"?f.colors.muted:color} strokeWidth={f.icon.strokeWidth}/></svg>;
 return <svg data-system-icon={iconId} viewBox="0 0 64 64" width={size??"100%"} height={size??"100%"} className={className} aria-hidden="true" focusable="false">
 <circle cx="32" cy="32" r="32" fill={color}/>
 {iconId==="notification"?<><rect x="19" y="13" width="31" height="28" rx="6" fill="white" opacity=".3"/><rect x="13" y="20" width="36" height="30" rx="7" fill="white"/><path d="M20 29h22M20 35h17M20 41h10" fill="none" stroke={color} strokeWidth="3" strokeLinecap="round"/><circle cx="47" cy="17" r="7" fill={f.colors.successDot} stroke="white" strokeWidth="3"/></>:
 <><g fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
 {iconId==="work"&&<><rect x="17" y="17" width="30" height="34" rx="5" fill="white" opacity=".18" stroke="none"/><rect x="19" y="17" width="28" height="34" rx="5"/><rect x="25" y="13" width="16" height="8" rx="3" fill="white" stroke="none"/><path d="m25 32 3 3 5-6m4 4h5m-17 9h17"/></>}
 {iconId==="watch"&&<><path d="m25 19 2-9h10l2 9m-14 26 2 9h10l2-9" fill="white" opacity=".35" stroke="none"/><rect x="19" y="18" width="26" height="28" rx="10"/><path d="M32 25v8l6 4m7-7h3"/></>}
 {iconId==="technical"&&<><path d="M39 14a12 12 0 0 0-15 15L12 41a6 6 0 0 0 9 9l13-13a12 12 0 0 0 15-15l-8 8-7-7Z" fill="white" opacity=".22"/><path d="M39 14a12 12 0 0 0-15 15L12 41a6 6 0 0 0 9 9l13-13a12 12 0 0 0 15-15l-8 8-7-7Z"/><circle cx="18" cy="44" r="1" fill="white"/></>}
 {iconId==="media"&&<><rect x="18" y="12" width="34" height="32" rx="5" fill="white" opacity=".25" stroke="none"/><rect x="12" y="20" width="35" height="31" rx="5"/><circle cx="23" cy="30" r="3" fill="white" stroke="none"/><path d="m15 45 9-9 7 6 6-6 8 9"/></>}
 {iconId==="order"&&<><path d="M17 23h30l3 28H14Z" fill="white" opacity=".2"/><path d="M17 23h30l3 28H14Zm8 0v-5a7 7 0 0 1 14 0v5"/><path d="m25 36 5 5 9-10"/></>}
 {iconId==="acquisition"&&<><path d="M13 35v15h38V35H40l-4 7h-8l-4-7Z" fill="white" opacity=".2"/><path d="M13 35v15h38V35H40l-4 7h-8l-4-7Zm19-23v20m-7-7 7 7 7-7"/></>}
 </g>{!["notification","work","watch","technical","media","order","acquisition"].includes(iconId)&&<><circle cx="32" cy="32" r="22" fill="white" opacity=".12"/><Glyph x={iconId==="strap"?10:15} y={iconId==="strap"?10:15} width={iconId==="strap"?44:34} height={iconId==="strap"?44:34} color="white" strokeWidth={f.icon.strokeWidth}/></>}</>}
 </svg>;
}
