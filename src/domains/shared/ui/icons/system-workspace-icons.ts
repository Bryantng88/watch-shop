import type {SystemIdentityIconId} from "./SystemIdentityIcon";

/** Route identities shared by workspace headers and the System catalogue. */
export const SYSTEM_WORKSPACE_ICONS:readonly {path:string;label:string;iconId:SystemIdentityIconId}[]=[
 {path:"/admin",label:"Trang chủ",iconId:"home"},
 {path:"/admin/watches",label:"Đồng hồ",iconId:"watch"},
 {path:"/admin/straps",label:"Dây đồng hồ",iconId:"strap"},
 {path:"/admin/acquisitions",label:"Phiếu nhập",iconId:"acquisition"},
 {path:"/admin/orders",label:"Đơn hàng",iconId:"order"},
 {path:"/admin/consignments",label:"Ký gửi",iconId:"consignment"},
 {path:"/admin/purchase-requests",label:"Yêu cầu mua",iconId:"acquisition"},
 {path:"/admin/sales-intake",label:"Tiếp nhận bán hàng",iconId:"order"},
 {path:"/admin/operations",label:"Vận hành",iconId:"operations"},
 {path:"/admin/technical",label:"Kỹ thuật",iconId:"technical"},
 {path:"/admin/services",label:"Dịch vụ",iconId:"technical"},
 {path:"/admin/shipments",label:"Vận chuyển",iconId:"shipment"},
 {path:"/admin/payments",label:"Thanh toán",iconId:"payment"},
 {path:"/admin/customers",label:"Khách hàng",iconId:"contacts"},
 {path:"/admin/vendors",label:"Nhà cung cấp",iconId:"contacts"},
 {path:"/admin/contacts",label:"Danh bạ",iconId:"contacts"},
 {path:"/admin/users",label:"Người dùng và vai trò",iconId:"users"},
 {path:"/admin/personal-work",label:"Công việc",iconId:"work"},
 {path:"/admin/tasks",label:"Công việc",iconId:"work"},
 {path:"/admin/events",label:"Lịch",iconId:"work"},
 {path:"/admin/media",label:"Media",iconId:"media"},
 {path:"/admin/reports",label:"Báo cáo",iconId:"report"},
 {path:"/admin/dashboard",label:"Tổng quan",iconId:"report"},
 {path:"/admin/storefront",label:"Website",iconId:"website"},
 {path:"/admin/notifications",label:"Thông báo",iconId:"notification"},
 {path:"/admin/activity",label:"Nhật ký hoạt động",iconId:"activity"},
 {path:"/admin/categories",label:"Danh mục",iconId:"category"},
 {path:"/admin/workflows",label:"Quy trình",iconId:"operations"},
 {path:"/admin/system",label:"System",iconId:"system"},
 {path:"/admin/products",label:"Sản phẩm",iconId:"watch"},
 {path:"/admin/directory",label:"Danh bạ",iconId:"contacts"},
 {path:"/admin/trading",label:"Mua bán",iconId:"order"},
 {path:"/admin/coordination",label:"Vận hành",iconId:"operations"},
 {path:"/admin/coordination/technical",label:"Điều phối kỹ thuật",iconId:"technical"},
 {path:"/admin/coordination/media",label:"Điều phối Media",iconId:"media"},
 {path:"/admin/coordination/payment",label:"Điều phối thanh toán",iconId:"payment"},
 {path:"/admin/work-cases",label:"Hồ sơ xử lý",iconId:"technical"},
 {path:"/admin/task-items",label:"Hạng mục công việc",iconId:"work"},
 {path:"/admin/media-posts",label:"Bài đăng Media",iconId:"media"},
 {path:"/admin/ben",label:"Ben",iconId:"work"},
 {path:"/admin/catalogs",label:"Danh mục",iconId:"category"},
 {path:"/admin/profile",label:"Hồ sơ",iconId:"users"},
 {path:"/admin/settings/storefront",label:"Cài đặt Website",iconId:"website"},
 {path:"/admin/settings",label:"Cài đặt",iconId:"system"},
];
export function systemWorkspaceIcon(pathname:string):SystemIdentityIconId {
 return SYSTEM_WORKSPACE_ICONS.filter(item=>pathname===item.path||(item.path!=="/admin"&&pathname.startsWith(item.path+"/"))).sort((a,b)=>b.path.length-a.path.length)[0]?.iconId||"system";
}

/** In-place Operations tabs share a pathname; their selected domain owns identity. */
export function systemOperationWorkspaceIcon(domainKey:string):SystemIdentityIconId {
 const key=domainKey.toLowerCase();
 if(key.includes("technical")||key.includes("service"))return "technical";
 if(key.includes("payment"))return "payment";
 if(key.includes("media"))return "media";
 if(key.includes("shipment")||key.includes("shipping"))return "shipment";
 return "operations";
}
