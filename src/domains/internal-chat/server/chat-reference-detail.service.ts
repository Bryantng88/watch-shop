import type { DB } from "@/server/db/client";
import { assertChatStaff, ChatError, type ChatActor } from "./chat-access";
import { resolveChatReference } from "./chat-references";
import type { ChatReferenceInput } from "../shared/chat.types";
import type { ChatReferenceDetail } from "../shared/chat-reference-detail";
import { watchPreviewStatus } from "@/domains/shared/business/watch-preview-labels";
const labels:Record<string,string>={TODO:"Chưa làm",IN_PROGRESS:"Đang làm",DONE:"Đã xong",CANCELLED:"Đã hủy",CANCELED:"Đã hủy",DRAFT:"Bản nháp",PAID:"Đã thanh toán",UNPAID:"Chưa thanh toán",PROCESSING:"Đang xử lý",SHIPPED:"Đã giao vận chuyển",COMPLETED:"Hoàn tất",POSTED:"Đã ghi nhận",RESERVED:"Đang giữ",RETURNING:"Đang hoàn trả",RETURNED:"Đã hoàn trả",REFUNDED:"Đã hoàn tiền",COLLECTED:"Đã thu",DIAGNOSING:"Đang kiểm tra",WAIT_APPROVAL:"Chờ duyệt",DELIVERED:"Đã bàn giao"};
const status=(value:string)=>labels[value]||watchPreviewStatus(value);
const date=(value:Date)=>new Intl.DateTimeFormat("vi-VN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Ho_Chi_Minh"}).format(value);
const money=(value:unknown)=>`${Number(value).toLocaleString("vi-VN")} ₫`;
/** Small read-only projection; sharing a chat never grants business access. */
export async function chatReferenceDetail(db:DB,input:ChatReferenceInput,actor:ChatActor):Promise<ChatReferenceDetail>{
  await assertChatStaff(db,actor);
  const reference=await resolveChatReference(db,input,actor);
  if(!reference.available)throw new ChatError("Nghiệp vụ không khả dụng hoặc bạn không có quyền xem.",404);
  const result:ChatReferenceDetail={reference,facts:[],items:[]};
  const fact=(label:string,value:string|null|undefined)=>{if(value)result.facts.push({label,value});};
  if(input.type==="WATCH"){
    const row=await db.product.findUnique({where:{id:input.id},select:{sku:true,status:true,primaryImageUrl:true,brand:{select:{name:true}}}});
    if(!row)throw new ChatError("Nghiệp vụ không khả dụng.",404);
    result.imageUrl=row.primaryImageUrl;fact("SKU",row.sku);fact("Tình trạng",status(row.status));fact("Thương hiệu",row.brand?.name);
  }else if(input.type==="ORDER"){
    const row=await db.order.findUnique({where:{id:input.id},select:{status:true,paymentStatus:true,customerName:true,createdAt:true,subtotal:true,orderItem:{select:{title:true,quantity:true},orderBy:{createdAt:"asc"},take:20}}});
    if(!row)throw new ChatError("Nghiệp vụ không khả dụng.",404);
    fact("Trạng thái",status(row.status));fact("Thanh toán",status(row.paymentStatus));fact("Khách hàng",row.customerName);fact("Tiền hàng",money(row.subtotal));fact("Ngày tạo",date(row.createdAt));
    result.items=row.orderItem.map(item=>({title:item.title,detail:`Số lượng: ${item.quantity}`}));
  }else if(input.type==="WORK"){
    const row=await db.taskItem.findUnique({where:{id:input.id},select:{personalWorkNumber:true,status:true,dueAt:true,progressPercent:true,assignedToUser:{select:{name:true}},checklists:{select:{title:true,isDone:true},orderBy:[{sortOrder:"asc"},{id:"asc"}],take:20}}});
    if(!row)throw new ChatError("Nghiệp vụ không khả dụng.",404);
    fact("Mã công việc",row.personalWorkNumber?`CV-${row.personalWorkNumber}`:null);fact("Trạng thái",status(row.status));fact("Tiến độ",`${row.progressPercent}%`);fact("Người xử lý",row.assignedToUser?.name);fact("Hạn hoàn thành",row.dueAt?date(row.dueAt):"Chưa có hạn");
    result.items=row.checklists.map(item=>({title:item.title,done:item.isDone}));
  }else{
    const row=await db.serviceRequest.findUnique({where:{id:input.id},select:{status:true,skuSnapshot:true,modelSnapshot:true,technicianNameSnap:true,appointmentAt:true,primaryImageUrlSnapshot:true,product:{select:{title:true}},serviceCatalog:{select:{name:true}}}});
    if(!row)throw new ChatError("Nghiệp vụ không khả dụng.",404);
    result.imageUrl=row.primaryImageUrlSnapshot;fact("Đồng hồ",row.product?.title||row.modelSnapshot);fact("SKU",row.skuSnapshot);fact("Trạng thái",status(row.status));fact("Dịch vụ",row.serviceCatalog?.name);fact("Kỹ thuật viên",row.technicianNameSnap);fact("Lịch hẹn",row.appointmentAt?date(row.appointmentAt):null);
  }
  return result;
}
