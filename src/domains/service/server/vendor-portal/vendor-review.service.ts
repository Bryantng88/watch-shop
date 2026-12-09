import { z } from "zod";
import { prisma } from "@/server/db/client";
import { runBusinessEventTransaction } from "@/domains/event/server/business-event-transaction";
import { completeTechnicalIssue } from "../issue-board";
import { assertInternalTechnicalActor } from "./vendor-technical.service";
import { VendorPortalError } from "./vendor-portal-access";

const commandSchema = z.object({ action: z.enum(["instructions", "return", "accept"]), issueVersion: z.string().datetime(), reportVersion: z.number().int().min(0), note: z.string().trim().max(4000), actualCost: z.number().finite().int().min(0).max(999999999999).optional() }).strict();

export async function getStaffVendorReport(actorId: string, issueId: string) {
  await assertInternalTechnicalActor(actorId);
  const issue = await prisma.technicalIssue.findFirst({ where: { id: issueId, actionMode: "VENDOR", vendorId: { not: null } }, select: { id: true, summary: true, vendorId: true, vendorNameSnap: true, executionStatus: true, actualCost: true, updatedAt: true } });
  if (!issue?.vendorId) throw new VendorPortalError("Phiếu không còn giao cho vendor.", 404);
  const report = await prisma.vendorTechnicalReport.findUnique({ where: { technicalIssueId_vendorId: { technicalIssueId: issue.id, vendorId: issue.vendorId } }, select: { items:{where:{isActive:true},orderBy:{position:"asc"},select:{cost:true,completedAt:true,technicalDetailCatalog:{select:{name:true}}}}, version: true, replacementPartCodes:true, instructions: true, progressNote: true, resolutionNote: true, proposedCost: true, status: true, reviewNote: true, submittedAt: true } });
  return { issueId: issue.id, title: issue.summary || "Phiếu kỹ thuật", vendorName: issue.vendorNameSnap, executionStatus: issue.executionStatus, finalCost: report?.status === "ACCEPTED" && report.proposedCost!==null?Number(report.proposedCost):issue.actualCost == null ? null : Number(issue.actualCost), issueVersion: issue.updatedAt.toISOString(), report: report ? { ...report, items:report.items.map(item=>({name:item.technicalDetailCatalog.name,cost:item.cost===null?null:Number(item.cost),completed:!!item.completedAt})), proposedCost: report.proposedCost == null ? null : Number(report.proposedCost), submittedAt: report.submittedAt?.toISOString() || null } : null };
}

export async function reviewVendorTechnicalReport(input: { actorId: string; actorName?: string | null; issueId: string; command: unknown; deferConsumers: (work: () => Promise<void>) => void }) {
  await assertInternalTechnicalActor(input.actorId);
  const parsed = commandSchema.safeParse(input.command);
  if (!parsed.success) throw new VendorPortalError("Thông tin nghiệm thu chưa hợp lệ.");
  const command = parsed.data;
  return runBusinessEventTransaction(async tx => {
    await tx.$queryRaw`SELECT "id" FROM "TechnicalIssue" WHERE "id" = ${input.issueId} FOR UPDATE`;
    const issue = await tx.technicalIssue.findUnique({ where: { id: input.issueId }, select: { id: true, vendorId: true, actionMode: true, executionStatus: true, updatedAt: true } });
    if (!issue?.vendorId || issue.actionMode !== "VENDOR") throw new VendorPortalError("Phiếu không còn giao cho vendor.", 404);
    if (issue.updatedAt.getTime() !== new Date(command.issueVersion).getTime()) throw new VendorPortalError("Phiếu đã thay đổi. Vui lòng tải lại.", 409);
    if (["DONE", "CANCELED"].includes(issue.executionStatus)) throw new VendorPortalError("Phiếu đã kết thúc.", 409);
    const where = { technicalIssueId_vendorId: { technicalIssueId: issue.id, vendorId: issue.vendorId } };
    const report = await tx.vendorTechnicalReport.findUnique({ where });
    if ((report?.version || 0) !== command.reportVersion) throw new VendorPortalError("Vendor vừa cập nhật báo cáo. Vui lòng tải lại.", 409);
    if (command.action === "instructions") {
      await tx.vendorTechnicalReport.upsert({ where, create: { technicalIssueId: issue.id, vendorId: issue.vendorId, instructions: command.note, version: 1, updatedByUserId: input.actorId }, update: { instructions: command.note, version: { increment: 1 }, updatedByUserId: input.actorId } });
      return { ok: true };
    }
    if (!report || report.status !== "SUBMITTED") throw new VendorPortalError("Chưa có báo cáo đang chờ nghiệm thu.", 409);
    if (issue.executionStatus !== "IN_PROGRESS") throw new VendorPortalError("Phiếu không còn đang xử lý.", 409);
    if (command.action === "return") {
      if (!command.note) throw new VendorPortalError("Cần ghi rõ nội dung cần bổ sung.");
      await tx.vendorTechnicalReport.update({ where: { id: report.id }, data: { status: "RETURNED", reviewNote: command.note, reviewedAt: new Date(), version: { increment: 1 }, updatedByUserId: input.actorId } });
      return { ok: true };
    }
    if (report.proposedCost === null) throw new VendorPortalError("NCC chưa cập nhật chi phí.");
    if (command.actualCost !== undefined && command.actualCost !== Number(report.proposedCost)) throw new VendorPortalError("Chi phí do NCC cập nhật. Hãy trả lại báo cáo nếu cần điều chỉnh.",409);
    const lines=await tx.vendorTechnicalReportItem.findMany({where:{reportId:report.id,isActive:true},orderBy:{position:"desc"}});
    if(lines.length){
      if(lines.some(line=>!line.completedAt || line.cost===null || !line.technicalIssueId) || lines.reduce((sum,line)=>sum+Number(line.cost),0)!==Number(report.proposedCost))throw new VendorPortalError("Hạng mục chưa đầy đủ hoặc tổng chi phí không khớp.",409);
      for(const line of lines){
        await tx.$queryRaw`SELECT "id" FROM "TechnicalIssue" WHERE "id" = ${line.technicalIssueId} FOR UPDATE`;
        const target=await tx.technicalIssue.findUnique({where:{id:line.technicalIssueId!},select:{vendorId:true,actionMode:true,serviceRequestId:true}});
        const parent=await tx.technicalIssue.findUnique({where:{id:issue.id},select:{serviceRequestId:true}});
        if(!target || target.vendorId!==issue.vendorId || target.actionMode!=="VENDOR" || target.serviceRequestId!==parent?.serviceRequestId)throw new VendorPortalError("Có hạng mục đã được giao lại. Hãy trả phiếu để NCC cập nhật.",409);
        await completeTechnicalIssue({id:line.technicalIssueId!,vendorReviewReportId:report.id,actorId:input.actorId,actorName:input.actorName,actualCost:Number(line.cost),resolutionNote:command.note || report.resolutionNote,deferConsumers:input.deferConsumers},tx);
      }
    }else{
      await completeTechnicalIssue({ id: issue.id, actorId: input.actorId, actorName: input.actorName, actualCost: Number(report.proposedCost), resolutionNote: command.note || report.resolutionNote, deferConsumers: input.deferConsumers }, tx);
    }
    // The owner completion command also synchronizes reports for other internal completion entry points.
    return { ok: true };
  }, { allowNoEvents: true, timeout:30000, deferConsumers: input.deferConsumers });
}
