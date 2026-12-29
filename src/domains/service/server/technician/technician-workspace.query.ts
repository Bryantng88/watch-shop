import {currentInternalTechnician} from "./technical-operator.repo";
import { hasVendorTechnicalRole } from "@/domains/vendor/shared/vendor-business-roles";
import { VENDOR_TECHNICAL_PERMISSION } from "../../shared/vendor-technical";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/server/db/client";
import { requirePermission } from "@/server/auth/requirePermission";
import type {
  TechnicianData,
  TechnicianView,
} from "../../shared/technician-workspace";
export function technicianStageWhere(
  view: TechnicianView,
): Prisma.TechnicalIssueWhereInput {
  if (view === "IN_PROGRESS") return { executionStatus: "IN_PROGRESS" };
  if (view === "READY")
    return {
      OR: [
        { executionStatus: "CONFIRMED" },
        { executionStatus: "OPEN", isConfirmed: true },
      ],
    };
  if (view === "INSPECT")
    return { executionStatus: "OPEN", isConfirmed: false };
  if (view === "DONE") return { executionStatus: "DONE" };
  if (view === "CANCELED") return { executionStatus: "CANCELED" };
  if (view === "ALL") return {};
  return { executionStatus: { in: ["OPEN", "CONFIRMED", "IN_PROGRESS"] } };
}
export async function getTechnicianWorkspace(input: {
  serviceRequestId?:string;
  q: string;
  view: TechnicianView;
  page: number;
}): Promise<TechnicianData> {
  const actor = await requirePermission("SERVICE_VIEW");
  const textSearch: Prisma.TechnicalIssueWhereInput = input.q
    ? {
        OR: [
          { summary: { contains: input.q, mode: "insensitive" } },
          {
            serviceRequest: {
              refNo: { contains: input.q, mode: "insensitive" },
            },
          },
          {
            serviceRequest: {
              product: { title: { contains: input.q, mode: "insensitive" } },
            },
          },
          {
            serviceRequest: {
              product: { sku: { contains: input.q, mode: "insensitive" } },
            },
          },
        ],
      }
    : {};
  const search:Prisma.TechnicalIssueWhereInput={AND:[textSearch,...(input.serviceRequestId?[{serviceRequestId:input.serviceRequestId}]:[])]};
  const where = { AND: [search, technicianStageWhere(input.view)] };
  const pageSize = 25;
  const total = await prisma.technicalIssue.count({ where });
  const page = Math.max(
    1,
    Math.min(input.page, Math.ceil(total / pageSize) || 1),
  );
  const [rows, active, processing, ready, inspect, details, vendors] =
    await Promise.all([
      prisma.technicalIssue.findMany({
        where,
        take: pageSize,
        skip: (page - 1) * pageSize,
        orderBy: [
          { expectedCompletionAt: { sort: "asc", nulls: "last" } },
          { openedAt: "desc" },
          { id: "asc" },
        ],
        select: {
          id: true,
          summary: true,
          note: true,
          updatedAt: true,
          executionStatus: true,
          isConfirmed: true,
          area: true,
          actionMode: true,
          vendorId: true,
          vendorNameSnap: true,
          vendorReports:{select:{vendorId:true,technicalIssueId:true}},
          vendorWorkLines:{where:{isActive:true},select:{cost:true,completedAt:true,report:{select:{vendorId:true,technicalIssueId:true}}}},
          user: { select: { id: true, name: true, avatarUrl: true } },
          technicalDetailCatalogId: true,
          expectedWorkingDays: true,
          expectedCompletionAt: true,
          actualCost: true,
          estimatedCost: true,
          resolutionNote: true,
          priority: true,
          serviceRequest: {
            select: {
              id: true,
              refNo: true,
              product: {
                select: { title: true, sku: true, primaryImageUrl: true },
              },
            },
          },
        },
      }),
      prisma.technicalIssue.count({
        where: { AND: [search, technicianStageWhere("ACTIVE")] },
      }),
      prisma.technicalIssue.count({
        where: { AND: [search, technicianStageWhere("IN_PROGRESS")] },
      }),
      prisma.technicalIssue.count({
        where: { AND: [search, technicianStageWhere("READY")] },
      }),
      prisma.technicalIssue.count({
        where: { AND: [search, technicianStageWhere("INSPECT")] },
      }),
      prisma.technicalDetailCatalog.findMany({
        where: { isActive: true },
        orderBy: [{ area: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
        select: { id: true, area: true, code: true, name: true },
      }),
      prisma.vendor.findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true, isActive:true, role:true, businessRoles:true, technicalAccount:{select:{isActive:true,user:{select:{avatarUrl:true,isActive:true,roles:{select:{permissions:{select:{code:true}}}}}}}} },
      }),
    ]);
  const portalVendors = new Set(vendors.filter(vendor=>vendor.isActive && hasVendorTechnicalRole(vendor) && vendor.technicalAccount?.isActive && vendor.technicalAccount.user.isActive && vendor.technicalAccount.user.roles.some(role=>role.permissions.some(permission=>permission.code===VENDOR_TECHNICAL_PERMISSION))).map(vendor=>vendor.id));
  const fallback=rows.some(row=>row.actionMode!=="VENDOR"&&!row.user)?await currentInternalTechnician(prisma):null;
  return {
    items: rows.map((row) => ({
      ...row,
      vendorReports:undefined,vendorWorkLines:undefined,
      vendorPortalActive:!!row.vendorId && portalVendors.has(row.vendorId),
      vendorReportIssueId:row.vendorWorkLines.find(line=>line.report.vendorId===row.vendorId)?.report.technicalIssueId || row.vendorReports.find(report=>report.vendorId===row.vendorId)?.technicalIssueId || null,
      vendorReportedCost:row.vendorWorkLines.find(line=>line.report.vendorId===row.vendorId)?.cost==null?null:Number(row.vendorWorkLines.find(line=>line.report.vendorId===row.vendorId)!.cost),
      vendorReportedComplete:!!row.vendorWorkLines.find(line=>line.report.vendorId===row.vendorId)?.completedAt,
      summary: row.summary || "Phiếu kỹ thuật",
      note: row.note ?? "",
      updatedAt: row.updatedAt.toISOString(),
      vendorName: row.vendorNameSnap,
      technicianName: (row.user??(row.actionMode!=="VENDOR"?fallback:null))?.name ?? null,
      technicianId: (row.user??(row.actionMode!=="VENDOR"?fallback:null))?.id ?? null,
      technicianAvatarUrl: (row.user??(row.actionMode!=="VENDOR"?fallback:null))?.avatarUrl ?? null,
      vendorAvatarUrl: vendors.find(vendor=>vendor.id===row.vendorId)?.technicalAccount?.user.avatarUrl ?? null,
      actualCost: row.actualCost === null ? null : Number(row.actualCost),
      estimatedCost:
        row.estimatedCost === null ? null : Number(row.estimatedCost),
      resolutionNote: row.resolutionNote ?? "",
      expectedCompletionAt: row.expectedCompletionAt?.toISOString() ?? null,
      serviceRequest: {
        id: row.serviceRequest.id,
        refNo: row.serviceRequest.refNo ?? row.serviceRequest.id,
        productTitle: row.serviceRequest.product?.title ?? "Đồng hồ",
        sku: row.serviceRequest.product?.sku ?? null,
        imageUrl: row.serviceRequest.product?.primaryImageUrl ?? null,
      },
    })),
    total,
    page,
    pageSize,
    view: input.view,
    q: input.q,
    counts: { active, processing, ready, inspect },
    details,
    vendors:vendors.map(({id,name})=>({id,name})),
    canReadHistory:actor.roles.includes("ADMIN") || actor.permissions.includes("ACTIVITY_READ"),
    canReadActivity:actor.roles.includes("ADMIN") || actor.permissions.includes("TASK_VIEW"),
    canCreate:actor.roles.includes("ADMIN") || actor.permissions.includes("SERVICE_UPDATE"),
    canUpdate:
      actor.roles.includes("ADMIN") ||
      actor.permissions.includes("SERVICE_UPDATE"),
  };
}

export async function getTechnicianCase(input:{serviceRequestId?:string;issueId?:string;page:number}):Promise<TechnicianData>{
 await requirePermission("SERVICE_VIEW");
 let serviceRequestId=input.serviceRequestId,page=input.page;
 if(input.issueId){
  const issue=await prisma.technicalIssue.findUnique({where:{id:input.issueId},select:{serviceRequestId:true}});
  if(!issue)throw new Error("Không tìm thấy TI.");serviceRequestId=issue.serviceRequestId;
  const ids=await prisma.technicalIssue.findMany({where:{serviceRequestId},orderBy:[{expectedCompletionAt:{sort:"asc",nulls:"last"}},{openedAt:"desc"},{id:"asc"}],select:{id:true}});
  page=Math.floor(Math.max(0,ids.findIndex(row=>row.id===input.issueId))/25)+1;
 }
 if(!serviceRequestId)throw new Error("Không tìm thấy phiếu.");
 const [data,done,canceled,costs,assessment,vendorRoots]=await Promise.all([getTechnicianWorkspace({q:"",view:"ALL",page,serviceRequestId}),prisma.technicalIssue.count({where:{serviceRequestId,executionStatus:"DONE"}}),prisma.technicalIssue.count({where:{serviceRequestId,executionStatus:"CANCELED"}}),prisma.technicalIssue.findMany({where:{serviceRequestId,executionStatus:{not:"CANCELED"}},select:{actualCost:true,estimatedCost:true}}),prisma.technicalAssessment.findUnique({where:{serviceRequestId},select:{id:true,conclusion:true}}),prisma.technicalIssue.findMany({where:{serviceRequestId,actionMode:"VENDOR",vendorId:{not:null},vendorReportParentId:null,executionStatus:{not:"CANCELED"}},orderBy:{id:"asc"},select:{id:true,vendorNameSnap:true}})]);
 return {...data,caseVendorReports:vendorRoots.map(row=>({issueId:row.id,vendorName:row.vendorNameSnap})),...(assessment?{caseNote:{assessmentId:assessment.id,serviceRequestId,note:assessment.conclusion??""}}:{}),caseProgress:{total:data.total-canceled,done,canceled,cost:costs.some(row=>row.actualCost!==null||row.estimatedCost!==null)?costs.reduce((sum,row)=>sum+Number(row.actualCost??row.estimatedCost??0),0):null,unknownCosts:costs.filter(row=>row.actualCost===null&&row.estimatedCost===null).length}};
}
