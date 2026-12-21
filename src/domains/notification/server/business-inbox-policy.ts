import {expandPermissions} from "@/server/auth/permission-implications";

// Explicit business milestones; ordinary field saves do not broadcast.
export const BUSINESS_INBOX_EVENTS:Record<string,{label:string;target:string;permission:string}>={
 "technical_issue.vendor_report.submitted":{label:"Vendor báo hoàn tất · cần nghiệm thu",target:"TECHNICAL_ISSUE",permission:"SERVICE_UPDATE"},
 ...Object.fromEntries(Object.entries({created:"Tạo vận đơn",shipped:"Đã gửi hàng",delivered:"Đã giao hàng",returning:"Đang hoàn hàng",returned:"Đã hoàn hàng",cancelled:"Đã hủy vận đơn"}).map(([key,label])=>[`shipment.${key}`,{label,target:"SHIPMENT",permission:"SHIPMENT_VIEW"}])),
 ...Object.fromEntries(Object.entries({created:"Tạo khoản thanh toán",paid:"Đã thanh toán",status_updated:"Cập nhật thanh toán",exception_marked:"Thanh toán cần xử lý",refunded:"Đã hoàn tiền"}).map(([key,label])=>[`payment.${key}`,{label,target:"PAYMENT",permission:""}])),
 ...Object.fromEntries(Object.entries({created:"Tạo yêu cầu kỹ thuật",confirmed:"Xác nhận kỹ thuật",started:"Bắt đầu xử lý kỹ thuật",completed:"Hoàn tất kỹ thuật",reopened:"Mở lại yêu cầu kỹ thuật",canceled:"Hủy yêu cầu kỹ thuật"}).map(([key,label])=>[`technical_issue.${key}`,{label,target:"TECHNICAL_ISSUE",permission:"SERVICE_VIEW"}])),
 ...Object.fromEntries(Object.entries({created:"Tạo yêu cầu dịch vụ",status_changed:"Cập nhật trạng thái dịch vụ",completed:"Hoàn tất dịch vụ"}).map(([key,label])=>[`service_request.${key}`,{label,target:"SERVICE_REQUEST",permission:"SERVICE_VIEW"}])),
 ...Object.fromEntries(Object.entries({"watch.media.photoshoot.requested":"Yêu cầu chụp ảnh","watch.media.photoshoot.completed":"Hoàn tất chụp ảnh","watch.content.submitted":"Nội dung chờ duyệt","watch.content.approved":"Đã duyệt nội dung","watch.content.rejected":"Nội dung cần sửa","watch.image.submitted":"Hình ảnh chờ duyệt","watch.image.approved":"Đã duyệt hình ảnh","watch.image.rejected":"Hình ảnh cần sửa","watch.media.ready_for_publish":"Media sẵn sàng đăng","watch.media.recalled":"Media cần xử lý lại","watch.saleStage.posted":"Đã đăng bán"}).map(([key,label])=>[key,{label,target:"WATCH",permission:"MEDIA_VIEW"}])),
 "media.post.published":{label:"Bài media đã đăng",target:"MEDIA_POST",permission:"MEDIA_VIEW"},
 "media.post.ready_for_publish":{label:"Bài media sẵn sàng đăng",target:"MEDIA_POST",permission:"MEDIA_VIEW"},
 "order.created":{label:"Tạo đơn hàng",target:"ORDER",permission:"ORDER_VIEW"},
 "order.completed":{label:"Hoàn tất đơn hàng",target:"ORDER",permission:"ORDER_VIEW"},
};
export function businessInboxRecipient(user:{roles:string[];permissions:string[]},permissions:string[]){
 return user.roles.includes("ADMIN")||permissions.length>0&&permissions.some(permission=>expandPermissions(user.permissions).has(permission));
}
export function paymentInboxPermissions(type:string):string[]{
 const permission:Record<string,string>={ORDER:"ORDER_PAYMENT_VIEW",ACQUISITION:"ACQUISITION_PAYMENT_VIEW",SERVICE:"SERVICE_PAYMENT_VIEW",SHIPMENT:"SHIPMENT_PAYMENT_VIEW"};
 return permission[type]?[permission[type]]:["PAYMENT_VIEW_ALL"];
}
