"use server";
import { z } from "zod";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/server/db/client";
import { requirePermission } from "@/server/auth/requirePermission";
import { updateTechnicalIssue } from "../issue-board";
const ids=z.array(z.string().min(1).max(100)).min(1).max(50);
export async function prepareBulkTechnicalVendor(raw:unknown){
 await requirePermission("SERVICE_UPDATE");
 const caseIds=ids.parse(raw);
 const [items,vendors]=await Promise.all([
  prisma.technicalIssue.findMany({where:{serviceRequestId:{in:caseIds},executionStatus:{in:["OPEN","CONFIRMED"]}},select:{id:true,summary:true,updatedAt:true,serviceRequest:{select:{refNo:true}},vendorNameSnap:true},orderBy:{id:"asc"}}),
  prisma.vendor.findMany({where:{isActive:true,businessRoles:{has:"TECHNICAL"}},select:{id:true,name:true},orderBy:{name:"asc"}}),
 ]);
 return {items:items.map(item=>({id:item.id,title:`${item.serviceRequest.refNo ?? "Phiếu"} · ${item.summary || "Hạng mục kỹ thuật"}`,version:item.updatedAt.toISOString(),vendor:item.vendorNameSnap})),vendors};
}
export async function assignBulkTechnicalVendor(raw:unknown){
 const actor=await requirePermission("SERVICE_UPDATE");
 const parsed=z.object({vendorId:z.string().min(1),items:z.array(z.object({id:z.string().min(1),version:z.string().datetime()})).min(1).max(200)}).safeParse(raw);
 if(!parsed.success)return {ok:false,error:"Chọn NCC và các hạng mục hợp lệ."};
 try{
  await prisma.$transaction(async tx=>{
   const vendor=await tx.vendor.findFirst({where:{id:parsed.data.vendorId,isActive:true,businessRoles:{has:"TECHNICAL"}},select:{id:true}});
   if(!vendor)throw Error("NCC kỹ thuật không còn hoạt động.");
   for(const item of [...parsed.data.items].sort((a,b)=>a.id.localeCompare(b.id))){
    await tx.$queryRaw`SELECT id FROM "TechnicalIssue" WHERE id=${item.id} FOR UPDATE`;
    const issue=await tx.technicalIssue.findUnique({where:{id:item.id},select:{updatedAt:true,executionStatus:true}});
    if(!issue||!["OPEN","CONFIRMED"].includes(issue.executionStatus)||issue.updatedAt.toISOString()!==item.version)throw Error("Có hạng mục đã thay đổi hoặc đã bắt đầu. Tải lại danh sách trước khi giao.");
    await updateTechnicalIssue({id:item.id,vendorId:vendor.id,actionMode:"VENDOR",technicianId:null,actorId:actor.id,deferConsumers:work=>after(work)},tx);
   }
  },{timeout:30000});
  revalidatePath("/admin/coordination/operation");return {ok:true};
 }catch(error){return {ok:false,error:error instanceof Error?error.message:"Chưa giao được hạng mục."};}
}
