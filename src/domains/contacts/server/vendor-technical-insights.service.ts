import {prisma,type DB} from "@/server/db/client";
import {hasVendorTechnicalRole} from "@/domains/vendor/shared/vendor-business-roles";
import {technicalInsightQuery} from "../shared/vendor-technical-insights";
import type {VendorReadScope} from "../shared/contact-directory";
import {ContactDirectoryError} from "./contact-directory.service";
import {vendorTechnicalInsightsRepo} from "./vendor-technical-insights.repo";

export async function getVendorTechnicalInsights(id:string,raw:unknown,scope:VendorReadScope|null,db:DB=prisma){
 if(!scope?.services)throw new ContactDirectoryError("Không có quyền xem chi phí kỹ thuật nhà cung cấp.",403);
 const query=technicalInsightQuery.parse(raw);
 const vendor=await db.vendor.findUnique({where:{id},select:{role:true,businessRoles:true}});
 if(!vendor)return null;
 if(!hasVendorTechnicalRole(vendor))throw new ContactDirectoryError("Nhà cung cấp không có vai trò Kỹ thuật.",400);
 return vendorTechnicalInsightsRepo(db,id,query);
}
