import { normalizeTechnicalArea } from "../../shared/technical-area";
import type { Prisma } from "@prisma/client";
import { prisma, type DB } from "@/server/db/client";
import { VENDOR_TECHNICAL_VIEWS, vendorShopProposal, type VendorTechnicalItem, type VendorTechnicalPage, type VendorTechnicalView } from "../../shared/vendor-technical";
import { requireVendorPortalAccount, vendorIssueScope } from "./vendor-portal-access";

export function vendorListFilters(vendorId: string, q: string, view: VendorTechnicalView): Prisma.TechnicalIssueWhereInput {
  const scope = vendorIssueScope(vendorId);
  const stage: Prisma.TechnicalIssueWhereInput = view === "DONE" ? { executionStatus: "DONE" } : view === "WAITING_REVIEW" ? { executionStatus: "IN_PROGRESS", vendorReports: { some: { vendorId, status: "SUBMITTED" } } } : view === "ALL" ? {} : { executionStatus: { in: ["OPEN", "CONFIRMED", "IN_PROGRESS"] } };
  return { AND: [scope, stage, ...(q ? [{ OR: [{ summary: { contains: q, mode: "insensitive" as const } }, { serviceRequest: { refNo: { contains: q, mode: "insensitive" as const } } }, { serviceRequest: { product: { title: { contains: q, mode: "insensitive" as const } } } }] }] : [])] };
}

export async function getVendorTechnicalPage(userId: string, params: URLSearchParams, db: DB = prisma): Promise<VendorTechnicalPage> {
  const account = await requireVendorPortalAccount(db, userId);
  const q = (params.get("q") || "").trim().slice(0, 150);
  const requestedView = params.get("view");
  const view: VendorTechnicalView = VENDOR_TECHNICAL_VIEWS.includes(requestedView as VendorTechnicalView) ? requestedView as VendorTechnicalView : "ACTIVE";
  const where = vendorListFilters(account.vendorId, q, view);
  const total = await db.technicalIssue.count({ where });
  const requestedPage = Number(params.get("page") || 1);
  const page = Number.isSafeInteger(requestedPage) ? Math.max(1, Math.min(requestedPage, Math.ceil(total / 25) || 1)) : 1;
  const [rows, active, waiting, done, details] = await Promise.all([
    db.technicalIssue.findMany({ where, take: 25, skip: (page - 1) * 25, orderBy: [{ expectedCompletionAt: { sort: "asc", nulls: "last" } }, { id: "asc" }],
      select: { id: true, summary: true, area: true, updatedAt: true, executionStatus: true, isConfirmed: true, technicalDetailCatalogId: true, expectedCompletionAt: true, actualCost: true,
        technicalDetailCatalog: { select: { name: true } },
        serviceRequest: { select: { refNo: true, product: { select: { title: true, sku: true } } } },
        vendorReports: { where: { vendorId: account.vendorId }, take: 1, select: { shopProposal:true, items:{where:{isActive:true},orderBy:{position:"asc"},select:{cost:true,completedAt:true,isPrimary:true,replacementPartCodes:true,technicalDetailCatalogId:true,technicalDetailCatalog:{select:{name:true,area:true}}}}, version: true, startedAt: true, replacementPartCodes:true, instructions: true, progressNote: true, resolutionNote: true, proposedCost: true, status: true, reviewNote: true, submittedAt: true } },
      },
    }),
    db.technicalIssue.count({ where: vendorListFilters(account.vendorId, "", "ACTIVE") }),
    db.technicalIssue.count({ where: vendorListFilters(account.vendorId, "", "WAITING_REVIEW") }),
    db.technicalIssue.count({ where: vendorListFilters(account.vendorId, "", "DONE") }),
    db.technicalDetailCatalog.findMany({where:{isActive:true},select:{id:true,area:true,code:true,name:true},orderBy:[{area:"asc"},{sortOrder:"asc"},{name:"asc"}]}),
  ]);
  const items: VendorTechnicalItem[] = rows.map(row => {
    const report = row.vendorReports[0];
    const stage = row.executionStatus === "DONE" ? "DONE" : row.executionStatus === "CANCELED" ? "CANCELED" : report?.status === "SUBMITTED" ? "WAITING_REVIEW" : report?.status === "RETURNED" ? "RETURNED" : report?.startedAt ? "PROCESSING" : "READY";
    return { id: row.id, area: normalizeTechnicalArea(row.area) || "GENERAL", technicalDetailCatalogId: row.technicalDetailCatalogId, imageUrl: `/api/vendor/technical/${encodeURIComponent(row.id)}/image`, title: row.summary || "Phiếu kỹ thuật", watchTitle: row.serviceRequest.product?.title || "Đồng hồ", sku: row.serviceRequest.product?.sku || null, reference: row.serviceRequest.refNo || "Phiếu kỹ thuật", stage, detail: row.technicalDetailCatalog?.name || null, dueAt: row.expectedCompletionAt?.toISOString() || null, issueVersion: row.updatedAt.toISOString(),
      finalCost: row.executionStatus === "DONE" && report?.status === "ACCEPTED" && row.actualCost !== null ? Number(report.proposedCost ?? row.actualCost) : null,
      report: { shopProposal:vendorShopProposal(report?.shopProposal) || {summary:row.summary || "",area:row.area || "GENERAL",technicalDetailCatalogId:row.technicalDetailCatalogId,name:row.technicalDetailCatalog?.name || null}, items:report?.items.map(line=>({technicalDetailCatalogId:line.technicalDetailCatalogId,name:line.technicalDetailCatalog.name,area:line.technicalDetailCatalog.area,isPrimary:line.isPrimary,source:vendorShopProposal(report.shopProposal)?.technicalDetailCatalogId===line.technicalDetailCatalogId?"SHOP":"VENDOR",cost:line.cost===null?null:Number(line.cost),completed:!!line.completedAt,replacementPartCodes:line.replacementPartCodes as import("../../shared/vendor-technical").VendorWorkItemInput["replacementPartCodes"]})) || [], replacementPartCodes: report?.replacementPartCodes || [], version: report?.version || 0, instructions: report?.instructions || "", progressNote: report?.progressNote || "", resolutionNote: report?.resolutionNote || "", proposedCost: report?.proposedCost == null ? null : Number(report.proposedCost), status: report?.status || "DRAFT", reviewNote: report?.reviewNote || null, submittedAt: report?.submittedAt?.toISOString() || null },
    };
  });
  return { items, total, page, pageSize: 25, q, view, details, vendorName: account.vendor.name, counts: { active, waiting, done } };
}
