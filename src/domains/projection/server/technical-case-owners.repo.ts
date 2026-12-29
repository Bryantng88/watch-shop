import {currentInternalTechnician} from "@/domains/service/server/technician/technical-operator.repo";
import type {DB} from "@/server/db/client";
import type {TechnicalCaseOwner} from "@/domains/service/shared/technical-cases";

/** Live identities for only the projected issues on the current page. No name matching. */
export async function technicalCaseOwners(db:DB,issueIds:string[]){
 const ids=Array.from(new Set(issueIds));
 const result=new Map<string,TechnicalCaseOwner>();
 if(!ids.length)return result;
 const issues=await db.technicalIssue.findMany({where:{id:{in:ids}},select:{
  id:true,actionMode:true,technicianId:true,vendorId:true,vendorNameSnap:true,
  user:{select:{id:true,name:true,avatarUrl:true}},
  vendor:{select:{id:true,name:true,technicalAccount:{select:{user:{select:{id:true,name:true,avatarUrl:true}}}}}},
 }});
 const fallback=issues.some(issue=>issue.actionMode!=="VENDOR"&&!issue.technicianId)?await currentInternalTechnician(db):null;
 for(const issue of issues){
  if(issue.actionMode==="VENDOR"){
   const vendor=issue.vendor,account=vendor?.technicalAccount?.user;
   result.set(issue.id,{id:issue.vendorId,label:vendor?.name||issue.vendorNameSnap||"Chưa gán NCC",kind:issue.vendorId?"VENDOR":"UNASSIGNED",avatarUrl:account?.avatarUrl??null});
  }else{
   const technician=issue.user??(!issue.technicianId?fallback:null);
   result.set(issue.id,{id:issue.technicianId??technician?.id??null,label:technician?.name||"Chưa gán kỹ thuật",kind:"INTERNAL",avatarUrl:technician?.avatarUrl??null});
  }
 }
 return result;
}
