import type { BusinessEventTransactionDelivery } from "@/domains/event/server/business-event-transaction";
import type { DB } from "@/server/db/client";
import type { VendorReportCommand } from "../../shared/vendor-technical";
import { createTechnicalIssue, startTechnicalIssue, updateTechnicalIssue, cancelTechnicalIssue } from "../issue-board";
import { lockVendorIssue, VendorPortalError } from "./vendor-portal-access";

type Context=Awaited<ReturnType<typeof lockVendorIssue>>;
export async function updateVendorWorkItems(db:DB,delivery:BusinessEventTransactionDelivery,input:Context & {
 current:{id:string;status:string;version:number;startedAt:Date|null;shopProposal:unknown}|null;
 command:VendorReportCommand;deferConsumers:(work:()=>Promise<void>)=>void;
}) {
 const {account,issue,current,command,deferConsumers}=input;
 const items=command.items!;
 if((current?.version || 0)!==command.reportVersion)throw new VendorPortalError("Bản cập nhật vừa thay đổi. Vui lòng tải lại.",409);
 if(current && ["SUBMITTED","ACCEPTED"].includes(current.status))throw new VendorPortalError("Phiếu đang chờ shop hoặc đã nghiệm thu, không thể sửa.",409);
 const catalogs=await db.technicalDetailCatalog.findMany({where:{id:{in:items.map(item=>item.technicalDetailCatalogId)},isActive:true},select:{id:true,name:true,area:true,code:true}});
 if(catalogs.length!==items.length)throw new VendorPortalError("Có hạng mục không còn hoạt động. Vui lòng chọn lại.");
 for(const item of items){
  const catalog=catalogs.find(c=>c.id===item.technicalDetailCatalogId)!;
  if(catalog.code==="MOVEMENT_REPLACE_PARTS" && !item.replacementPartCodes.length)throw new VendorPortalError("Vui lòng chọn linh kiện máy cần thay.");
  if(catalog.code!=="MOVEMENT_REPLACE_PARTS")item.replacementPartCodes=[];
 }
 const total=items.every(item=>item.cost!==null)?items.reduce((sum,item)=>sum+item.cost!,0):null;
 if(total!==null && total>999999999999)throw new VendorPortalError("Tổng chi phí vượt giới hạn.");
 if(command.action==="submit" && items.some(item=>!item.completed || item.cost===null))throw new VendorPortalError("Cần hoàn thành và nhập giá cho tất cả hạng mục trước khi gửi shop.");
 const original=issue.technicalDetailCatalogId?await db.technicalDetailCatalog.findUnique({where:{id:issue.technicalDetailCatalogId},select:{name:true}}):null;
 const proposal={summary:issue.summary || "",area:issue.area || "GENERAL",technicalDetailCatalogId:issue.technicalDetailCatalogId,name:original?.name || null};
 const report= current || await db.vendorTechnicalReport.create({data:{technicalIssueId:issue.id,vendorId:account.vendorId,shopProposal:proposal,updatedByUserId:account.userId}});
 const old=await db.vendorTechnicalReportItem.findMany({where:{reportId:report.id}});
 for(const id of [...new Set(old.map(line=>line.technicalIssueId).filter((id):id is string=>!!id && id!==issue.id))].sort())await db.$queryRaw`SELECT "id" FROM "TechnicalIssue" WHERE "id" = ${id} FOR UPDATE`;
 const used=new Set<string>();
 const mappings:Array<{item:typeof items[number];id:string;position:number}>=[];
 for(let position=0;position<items.length;position++){
  const item=items[position],catalog=catalogs.find(c=>c.id===item.technicalDetailCatalogId)!;
  let id=position===0?issue.id:old.find(line=>line.technicalDetailCatalogId===item.technicalDetailCatalogId && line.technicalIssueId!==issue.id)?.technicalIssueId;
  let target=id?await db.technicalIssue.findUnique({where:{id},select:{id:true,vendorId:true,actionMode:true,serviceRequestId:true,executionStatus:true}}):null;
  if(target && (target.vendorId!==account.vendorId || target.actionMode!=="VENDOR" || target.serviceRequestId!==issue.serviceRequestId))throw new VendorPortalError("Hạng mục đã được giao lại. Hãy bỏ mục đó và tải lại phiếu.",409);
  if(target && target.executionStatus==="CANCELED" && position>0){id=null;target=null;}
  if(target?.executionStatus==="DONE")throw new VendorPortalError("Hạng mục đã được nghiệm thu. Vui lòng tải lại.",409);
  if(!id){
   const created=await createTechnicalIssue({serviceRequestId:issue.serviceRequestId,assessmentId:issue.assessmentId,area:catalog.area,actionMode:"VENDOR",vendorId:account.vendorId,technicalDetailCatalogId:catalog.id,summary:catalog.name,actorUserId:account.userId,deferConsumers},db);
   id=created.id;
   await db.technicalIssue.update({where:{id},data:{vendorReportParentId:report.id}});
  }
  const common={id,actorId:account.userId,technicalArea:catalog.area,technicalDetailCatalogId:catalog.id,replacementPartCodes:item.replacementPartCodes,deferConsumers};
  if(target?.executionStatus==="IN_PROGRESS")await updateTechnicalIssue({...common,area:catalog.area,...(!current?.startedAt?{expectedWorkingDays:command.expectedWorkingDays || issue.expectedWorkingDays || 1}:{})},db);
  else await startTechnicalIssue({...common,actorName:account.user.name,actionMode:"VENDOR",vendorId:account.vendorId,expectedWorkingDays:command.expectedWorkingDays || issue.expectedWorkingDays || 1},db);
  used.add(id);mappings.push({item,id,position});
 }
 for(const line of old){
  if(!line.isActive || !line.technicalIssueId || line.technicalIssueId===issue.id || used.has(line.technicalIssueId))continue;
  const target=await db.technicalIssue.findUnique({where:{id:line.technicalIssueId},select:{vendorId:true,actionMode:true,executionStatus:true,serviceRequestId:true}});
  if(target?.vendorId===account.vendorId && target.actionMode==="VENDOR" && target.serviceRequestId===issue.serviceRequestId && !["DONE","CANCELED"].includes(target.executionStatus))await cancelTechnicalIssue(line.technicalIssueId,{reason:"NCC bỏ hạng mục khỏi phiếu trước nghiệm thu",actorId:account.userId,deferConsumers},db);
 }
 await db.vendorTechnicalReportItem.updateMany({where:{reportId:report.id},data:{isActive:false}});
 for(const {item,id,position} of mappings){
  const previous=old.find(line=>line.technicalDetailCatalogId===item.technicalDetailCatalogId);
  const data={technicalIssueId:id,isActive:true,isPrimary:position===0,position,cost:item.cost,completedAt:item.completed?(previous?.completedAt || new Date()):null,replacementPartCodes:item.replacementPartCodes};
  await db.vendorTechnicalReportItem.upsert({where:{reportId_technicalDetailCatalogId:{reportId:report.id,technicalDetailCatalogId:item.technicalDetailCatalogId}},create:{reportId:report.id,technicalDetailCatalogId:item.technicalDetailCatalogId,...data},update:data});
 }
 const updated=await db.vendorTechnicalReport.update({where:{id:report.id},data:{shopProposal:current?.shopProposal?undefined:proposal,startedAt:current?.startedAt || new Date(),replacementPartCodes:items[0].replacementPartCodes,progressNote:command.progressNote.trim(),resolutionNote:command.resolutionNote.trim() || items.filter(item=>item.completed).map(item=>catalogs.find(c=>c.id===item.technicalDetailCatalogId)!.name).join("; "),proposedCost:total,version:{increment:1},updatedByUserId:account.userId,...(command.action==="submit"?{status:"SUBMITTED",submittedAt:new Date(),reviewNote:null,reviewedAt:null}:{})}});
 if(command.action==="submit")await delivery.emit({eventKey:"technical_issue.vendor_report.submitted",targetType:"TECHNICAL_ISSUE",targetId:issue.id,actorUserId:account.userId,payload:{reportId:report.id,vendorId:account.vendorId,sourceId:`vendor-report:${report.id}:${updated.version}`,eventInstanceId:`vendor-report:${report.id}:${updated.version}`}});
 return {ok:true,unchanged:false};
}
