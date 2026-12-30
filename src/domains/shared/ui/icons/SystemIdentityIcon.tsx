import type {CSSProperties,SVGProps} from "react";
import {Bell,ClipboardList,Watch,Wrench,Images,ShoppingBag,PackagePlus,House,Network,Users,ContactRound,Handshake,Truck,CreditCard,ChartNoAxesCombined,Globe,Settings,Activity,Tags,Coffee,CalendarDays,Store,CodeXml,UserRound} from "lucide-react";
import {ADMIN_UI_FOUNDATION as f} from "../admin-design-contract/admin-ui.foundation";
import styles from "./SystemIdentityIcon.module.css";
export const SYSTEM_IDENTITY_ICONS = [
 {id:"watchshop",label:"WatchShop",description:"Cửa tiệm và công việc kinh doanh đồng hồ"},
 {id:"codex",label:"Codex",description:"Phần mềm và tự động hóa"},
 {id:"personal",label:"Cá nhân",description:"Công việc và ghi chú cá nhân"},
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
 {id:"operations",label:"Vận hành",description:"Đầu mối kết nối giao dịch, xử lý, giao nhận và thanh toán"},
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
/** One coordination-hub glyph for the global menu, workspace and System library. */
export const OperationsGlyph = Network;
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
const lineGlyphs={watchshop:Store,codex:CodeXml,personal:UserRound,coffee:Coffee,event:CalendarDays,notification:Bell,work:ClipboardList,watch:Watch,technical:Wrench,media:Images,order:ShoppingBag,acquisition:PackagePlus,home:House,operations:OperationsGlyph,contacts:ContactRound,users:Users,consignment:Handshake,shipment:Truck,payment:CreditCard,report:ChartNoAxesCombined,website:Globe,system:Settings,activity:Activity,category:Tags,strap:WatchStrapGlyph};
export function SystemIdentityIcon({iconId,className,size,variant:requestedVariant="color",artworkSize="compact",iconLevel}:{iconId:SystemIdentityIconId;className?:string;size?:number;variant?:SystemIconVariant;artworkSize?:"default"|"compact";iconLevel?:3}){
 const color=f.identityIcon.colors[iconId],Glyph=lineGlyphs[iconId];
 const identityLine=iconLevel===3,variant=identityLine?"line":requestedVariant;
 if(variant!=="color")return <svg data-system-icon={iconId} data-admin-icon-level={iconLevel} viewBox="0 0 64 64" width={size??"100%"} height={size??"100%"} className={[className,identityLine?styles.identityLine:undefined].filter(Boolean).join(" ")} style={identityLine?{"--system-identity-line-color":color} as CSSProperties:undefined} aria-hidden="true" focusable="false">{variant==="soft"&&<circle cx="32" cy="32" r="32" fill={color} opacity=".1"/>}<Glyph x={variant==="line"?4:14} y={variant==="line"?4:14} width={variant==="line"?56:36} height={variant==="line"?56:36} color={variant==="line"?(identityLine?"currentColor":f.colors.muted):color} strokeWidth={f.icon.strokeWidth}/></svg>;
 return <svg data-system-icon={iconId} viewBox="0 0 64 64" width={size??"100%"} height={size??"100%"} className={className} aria-hidden="true" focusable="false">
 <circle cx="32" cy="32" r="32" fill={color}/>
 <g transform={artworkSize==="compact"?"translate(32 32) scale(.88) translate(-32 -32)":undefined}>
 {iconId==="notification"?<><rect x="19" y="13" width="31" height="28" rx="6" fill="white" opacity=".3"/><rect x="13" y="20" width="36" height="30" rx="7" fill="white"/><path d="M20 29h22M20 35h17M20 41h10" fill="none" stroke={color} strokeWidth="3" strokeLinecap="round"/><circle cx="47" cy="17" r="7" fill={f.colors.successDot} stroke="white" strokeWidth="3"/></>:
 <><g fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
 {iconId==="watchshop"&&<><rect x="17" y="13" width="33" height="36" rx="6" fill="white" opacity=".2" stroke="none"/><path d="M15 28h32v22H15Z" fill="white" stroke="none"/><path d="m16 17-4 10c0 5 7 6 10 2 3 4 9 4 12 0 3 4 9 4 12 0 3 4 8 2 8-2l-4-10Z" fill="white" stroke="none"/><path d="m24 18-2 9m12-9v9m10-9 2 9" stroke={color} strokeWidth="2"/><path d="M21 36h8v14" stroke={color} strokeWidth="2.5"/><circle cx="44" cy="44" r="11" fill={color} stroke="white" strokeWidth="2.5"/><path d="M44 38v6l4 2" stroke="white" strokeWidth="2.5"/></>}

 {iconId==="coffee"&&<><rect x="21" y="17" width="29" height="31" rx="7" fill="white" opacity=".2" stroke="none"/><path d="M39 28h6a7 7 0 0 1 0 14h-6"/><path d="M16 26h25v12a12.5 12.5 0 0 1-25 0Z" fill="white" stroke="none"/><path d="M15 52h32" strokeWidth="3"/><path d="M23 20c-5-5 5-5 0-10m10 10c-5-5 5-5 0-10" strokeWidth="2.5"/><path d="M22 32h12" stroke={color} strokeWidth="2.5" opacity=".6"/></>}
 {iconId==="event"&&<><rect x="21" y="12" width="31" height="35" rx="6" fill="white" opacity=".25" stroke="none"/><rect x="13" y="20" width="34" height="32" rx="6" fill="white" stroke="none"/><path d="M14 30h32" stroke={color} strokeWidth="2" opacity=".35"/><path d="M22 15v9m15-9v9"/><path d="m26 35 2 4 5 .5-3.5 3.5 1 5-4.5-2.5-4.5 2.5 1-5-3.5-3.5 5-.5Z" fill={color} stroke="none"/></>}
 {iconId==="codex"&&<><rect x="21" y="13" width="31" height="31" rx="6" fill="white" opacity=".25" stroke="none"/><rect x="12" y="21" width="36" height="29" rx="6" fill="white" stroke="none"/><path d="m25 31-5 5 5 5m10-10 5 5-5 5m-4-13-3 16" stroke={color} strokeWidth="2.5"/><path d="M46 12v8m-4-4h8" strokeWidth="2.5"/></>}
 {iconId==="personal"&&<><rect x="21" y="13" width="29" height="35" rx="6" fill="white" opacity=".25" stroke="none"/><rect x="13" y="20" width="31" height="32" rx="6" fill="white" stroke="none"/><circle cx="28.5" cy="31" r="5" fill={color} stroke="none"/><path d="M20 45c0-10 17-10 17 0" fill={color} stroke="none"/><path d="m43 38 3 3 6-7" strokeWidth="3"/></>}
 {iconId==="work"&&<><rect x="17" y="17" width="30" height="34" rx="5" fill="white" opacity=".18" stroke="none"/><rect x="19" y="17" width="28" height="34" rx="5"/><rect x="25" y="13" width="16" height="8" rx="3" fill="white" stroke="none"/><path d="m25 32 3 3 5-6m4 4h5m-17 9h17"/></>}
 {iconId==="watch"&&<><path d="m25 19 2-9h10l2 9m-14 26 2 9h10l2-9" fill="white" opacity=".35" stroke="none"/><rect x="19" y="18" width="26" height="28" rx="10"/><path d="M32 25v8l6 4m7-7h3"/></>}
 {iconId==="technical"&&<><path d="M39 14a12 12 0 0 0-15 15L12 41a6 6 0 0 0 9 9l13-13a12 12 0 0 0 15-15l-8 8-7-7Z" fill="white" opacity=".22"/><path d="M39 14a12 12 0 0 0-15 15L12 41a6 6 0 0 0 9 9l13-13a12 12 0 0 0 15-15l-8 8-7-7Z"/><circle cx="18" cy="44" r="1" fill="white"/></>}
 {iconId==="media"&&<><rect x="18" y="12" width="34" height="32" rx="5" fill="white" opacity=".25" stroke="none"/><rect x="12" y="20" width="35" height="31" rx="5"/><circle cx="23" cy="30" r="3" fill="white" stroke="none"/><path d="m15 45 9-9 7 6 6-6 8 9"/></>}
 {iconId==="order"&&<><path d="M17 23h30l3 28H14Z" fill="white" opacity=".2"/><path d="M17 23h30l3 28H14Zm8 0v-5a7 7 0 0 1 14 0v5"/><path d="m25 36 5 5 9-10"/></>}
 {iconId==="acquisition"&&<><path d="M13 35v15h38V35H40l-4 7h-8l-4-7Z" fill="white" opacity=".2"/><path d="M13 35v15h38V35H40l-4 7h-8l-4-7Zm19-23v20m-7-7 7 7 7-7"/></>}
 </g>{!["notification","work","watch","technical","media","order","acquisition","watchshop","coffee","event","codex","personal"].includes(iconId)&&<><circle cx="32" cy="32" r="22" fill="white" opacity=".12"/><Glyph x={iconId==="strap"?10:15} y={iconId==="strap"?10:15} width={iconId==="strap"?44:34} height={iconId==="strap"?44:34} color="white" strokeWidth={f.icon.strokeWidth}/></>}</>}
 </g></svg>;
}
