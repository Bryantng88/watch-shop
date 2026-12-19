import type { DB } from "@/server/db/client";
import { assertChatStaff, ChatError, type ChatActor } from "./chat-access";
import { resolveChatReference } from "./chat-references";
import type { ChatReferenceInput } from "../shared/chat.types";
import type { ChatReferenceDetail } from "../shared/chat-reference-detail";
import { watchPreviewStatus } from "@/domains/shared/business/watch-preview-labels";
import { movementTitleLabel } from "@/domains/watch/shared/watch-title-format";
import { resolveProductDisplayImage } from "@/domains/shared/media/server/display-image";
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
  const section=(title:string,entries:Array<[string,string|null|undefined]>)=>{
    const facts=entries.filter((entry):entry is [string,string]=>Boolean(entry[1])).map(([label,value])=>({label,value}));
    if(facts.length)(result.sections??=[]).push({title,facts});
  };
  if(input.type==="WATCH"){
    const row=await db.product.findUnique({where:{id:input.id},select:{sku:true,status:true,primaryImageUrl:true,productImage:{select:{fileKey:true},orderBy:{sortOrder:"asc"},take:6},brand:{select:{name:true}},watch:{select:{yearText:true,movementType:true,movementCalibre:true,saleStage:true,serviceStage:true,stockStage:true,watchPrice:{select:{salePrice:true,listPrice:true}},watchSpecV2:{select:{model:true,referenceNumber:true,caseSizeMM:true,thicknessMM:true,dialColor:true,movementType:true,calibre:true,powerReserve:true,waterResistance:true}}}},watchSpec:{select:{model:true,ref:true,caseSize:true,movement:true,caliber:true,year:true,dialColor:true}}}});
    if(!row)throw new ChatError("Nghiệp vụ không khả dụng.",404);
    result.imageUrl=resolveProductDisplayImage(row);result.code=row.sku||undefined;result.status=status(row.status);fact("Thương hiệu",row.brand?.name);
    result.images=[...new Set([row.primaryImageUrl,...row.productImage.map(image=>image.fileKey)].filter((url):url is string=>Boolean(url)))].slice(0,6).map(url=>({url,label:reference.title}));
    const watch=row.watch,spec=watch?.watchSpecV2,legacy=row.watchSpec;
    const price=watch?.watchPrice?.salePrice??watch?.watchPrice?.listPrice;
    if(price!=null)result.amount={label:"Giá bán",value:money(price)};
    const movement=spec?.movementType||watch?.movementType||legacy?.movement;
    section("Thông số đồng hồ",[["Dòng / mẫu",spec?.model||legacy?.model],["Reference",spec?.referenceNumber||legacy?.ref],["Bộ máy",movement?movementTitleLabel(movement):null],["Calibre",spec?.calibre||watch?.movementCalibre||legacy?.caliber],["Kích thước",spec?.caseSizeMM?`${Number(spec.caseSizeMM)} mm`:legacy?.caseSize],["Độ dày",spec?.thicknessMM?`${Number(spec.thicknessMM)} mm`:null],["Mặt số",spec?.dialColor||legacy?.dialColor],["Năm",watch?.yearText||legacy?.year],["Trữ cót",spec?.powerReserve],["Chống nước",spec?.waterResistance]]);
    const serviceLabels:Record<string,string>={NOT_ASSESSED:"Chưa kiểm tra",NOT_REQUIRED:"Không cần xử lý",PENDING:"Chờ xử lý",IN_SERVICE:"Đang làm kỹ thuật",DONE:"Đã hoàn tất"};
    section("Tình trạng vận hành",[["Bán hàng",watch?.saleStage?watchPreviewStatus(watch.saleStage):null],["Kỹ thuật",watch?.serviceStage?serviceLabels[watch.serviceStage]||watch.serviceStage:null],["Kho",watch?.stockStage?watchPreviewStatus(watch.stockStage):null]]);
  }else if(input.type==="ORDER"){
    const row=await db.order.findUnique({where:{id:input.id},select:{status:true,paymentStatus:true,customerName:true,createdAt:true,subtotal:true,refNo:true,orderItem:{select:{title:true,quantity:true,unitPriceAgreed:true,img:true,product:{select:{primaryImageUrl:true,productImage:{select:{fileKey:true},orderBy:{sortOrder:"asc"},take:1}}}},orderBy:{createdAt:"asc"},take:20}}});
    if(!row)throw new ChatError("Nghiệp vụ không khả dụng.",404);
    result.code=row.refNo||undefined;result.status=status(row.status);result.amount={label:"Tiền hàng",value:money(row.subtotal)};fact("Thanh toán",status(row.paymentStatus));fact("Khách hàng",row.customerName);fact("Ngày tạo",date(row.createdAt));
    result.items=row.orderItem.map(item=>({title:item.title,detail:`${item.quantity} × ${money(item.unitPriceAgreed)}`,imageUrl:resolveProductDisplayImage(item.product,item.img)}));
  }else if(input.type==="WORK"){
    const row=await db.taskItem.findUnique({where:{id:input.id},select:{personalWorkNumber:true,status:true,dueAt:true,progressPercent:true,assignedToUser:{select:{name:true}},checklists:{select:{title:true,isDone:true},orderBy:[{sortOrder:"asc"},{id:"asc"}],take:20}}});
    if(!row)throw new ChatError("Nghiệp vụ không khả dụng.",404);
    result.code=row.personalWorkNumber?`CV-${row.personalWorkNumber}`:undefined;result.status=status(row.status);fact("Tiến độ",`${row.progressPercent}%`);fact("Người xử lý",row.assignedToUser?.name);fact("Hạn hoàn thành",row.dueAt?date(row.dueAt):"Chưa có hạn");
    result.items=row.checklists.map(item=>({title:item.title,done:item.isDone}));
    const images=await db.mediaBinding.findMany({where:{ownerType:"TASK_ITEM",ownerId:input.id,lifecycle:"ATTACHED",mediaObject:{mimeType:"image/webp",availability:"AVAILABLE"}},select:{id:true,mediaObject:{select:{originalFileName:true}}},orderBy:[{sortOrder:"asc"},{createdAt:"asc"},{id:"asc"}],take:20});
    result.images=images.map(image=>({url:`/api/admin/personal-work/images/${encodeURIComponent(image.id)}`,label:image.mediaObject.originalFileName||"Ảnh công việc"}));
  }else{
    const row=await db.serviceRequest.findUnique({where:{id:input.id},select:{status:true,refNo:true,skuSnapshot:true,modelSnapshot:true,technicianNameSnap:true,appointmentAt:true,primaryImageUrlSnapshot:true,product:{select:{title:true,primaryImageUrl:true,productImage:{select:{fileKey:true},orderBy:{sortOrder:"asc"},take:1}}},serviceCatalog:{select:{name:true}},technicalIssue:{select:{summary:true,executionStatus:true,serviceCatalog:{select:{name:true}}},orderBy:[{sortOrder:"asc"},{id:"asc"}],take:20}}});
    if(!row)throw new ChatError("Nghiệp vụ không khả dụng.",404);
    result.imageUrl=resolveProductDisplayImage(row.product,row.primaryImageUrlSnapshot);result.code=row.refNo||undefined;result.status=status(row.status);fact("Đồng hồ",row.product?.title||row.modelSnapshot);fact("SKU",row.skuSnapshot);fact("Dịch vụ",row.serviceCatalog?.name);fact("Kỹ thuật viên",row.technicianNameSnap);fact("Lịch hẹn",row.appointmentAt?date(row.appointmentAt):null);
    const issueLabels:Record<string,string>={OPEN:"Chưa làm",IN_PROGRESS:"Đang làm",DONE:"Đã xong",CANCELED:"Đã hủy"};
    result.items=row.technicalIssue.map(issue=>({title:issue.summary||issue.serviceCatalog?.name||"Hạng mục kỹ thuật",detail:issueLabels[issue.executionStatus]||issue.executionStatus,done:issue.executionStatus==="DONE"}));
  }
  return result;
}
