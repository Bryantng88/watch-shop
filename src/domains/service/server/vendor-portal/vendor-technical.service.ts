import { normalizeTechnicalArea } from "../../shared/technical-area";
import { prisma } from "@/server/db/client";
import { expandPermissions } from "@/server/auth/permission-implications";
import { runBusinessEventTransaction } from "@/domains/event/server/business-event-transaction";
import { startTechnicalIssue, updateTechnicalIssue } from "../issue-board";
import { updateVendorWorkItems } from "./vendor-work-items.service";
import { vendorReportCommand } from "../../shared/vendor-technical";
import { lockVendorIssue, VendorPortalError } from "./vendor-portal-access";

export async function updateVendorTechnicalReport(input: { userId: string; issueId: string; command: unknown; deferConsumers: (work: () => Promise<void>) => void }) {
  const parsed = vendorReportCommand.safeParse(input.command);
  if (!parsed.success) throw new VendorPortalError("Thông tin cập nhật chưa hợp lệ.");
  const command = parsed.data;
  return runBusinessEventTransaction(async (tx, delivery) => {
    const { account, issue } = await lockVendorIssue(tx, input.userId, input.issueId);
    if (["DONE", "CANCELED"].includes(issue.executionStatus)) throw new VendorPortalError("Phiếu đã kết thúc. Vui lòng tải lại.", 409);
    if (issue.updatedAt.getTime() !== new Date(command.issueVersion).getTime()) throw new VendorPortalError("Phiếu vừa thay đổi. Vui lòng tải lại trước khi cập nhật.", 409);
    const where = { technicalIssueId_vendorId: { technicalIssueId: issue.id, vendorId: account.vendorId } };
    const current = await tx.vendorTechnicalReport.findUnique({ where });
    if(command.items) return updateVendorWorkItems(tx, delivery, {account,issue,current,command,deferConsumers:input.deferConsumers});
    if(current && await tx.vendorTechnicalReportItem.count({where:{reportId:current.id,isActive:true}}))throw new VendorPortalError("Phiếu đã có hạng mục riêng. Vui lòng tải lại để dùng form mới.",409);
    const fields = { progressNote: command.progressNote.trim(), resolutionNote: command.resolutionNote.trim(), proposedCost: command.proposedCost, replacementPartCodes: command.replacementPartCodes ?? current?.replacementPartCodes ?? [] };
    const unchanged = current && (!command.technicalDetailCatalogId || command.technicalDetailCatalogId === issue.technicalDetailCatalogId) && current.progressNote === fields.progressNote && current.resolutionNote === fields.resolutionNote
      && (current.proposedCost == null ? null : Number(current.proposedCost)) === fields.proposedCost
      && JSON.stringify(current.replacementPartCodes || []) === JSON.stringify(fields.replacementPartCodes);
    if (command.action === "submit" && current?.status === "SUBMITTED" && unchanged) return { ok: true, unchanged: true };
    if ((current?.version || 0) !== command.reportVersion) throw new VendorPortalError("Bản cập nhật vừa thay đổi. Vui lòng tải lại.", 409);
    if (current && ["SUBMITTED", "ACCEPTED"].includes(current.status)) throw new VendorPortalError("Báo cáo đang chờ shop hoặc đã nghiệm thu, không thể sửa.", 409);
    const firstUpdate = !current?.startedAt;
    const detailId = command.technicalDetailCatalogId || issue.technicalDetailCatalogId;
    const detail = detailId ? await tx.technicalDetailCatalog.findFirst({where:{id:detailId,isActive:true,area:normalizeTechnicalArea(issue.area) || "GENERAL"},select:{id:true,code:true}}) : null;
    if (!detail) throw new VendorPortalError("Vui lòng chọn danh mục kỹ thuật phù hợp với khu vực được giao.");
    if (detail.code === "MOVEMENT_REPLACE_PARTS" && !fields.replacementPartCodes.length) throw new VendorPortalError("Vui lòng chọn linh kiện máy cần thay.");
    if(detail.code !== "MOVEMENT_REPLACE_PARTS") fields.replacementPartCodes=[];
    if (firstUpdate) {
      const days = command.expectedWorkingDays || issue.expectedWorkingDays || 1;
      if (issue.executionStatus === "IN_PROGRESS") {
        await updateTechnicalIssue({id:issue.id,actorId:account.userId,technicalDetailCatalogId:detail.id,expectedWorkingDays:days,replacementPartCodes:fields.replacementPartCodes,deferConsumers:input.deferConsumers},tx);
      } else {
        await startTechnicalIssue({ id: issue.id, actorId: account.userId, actorName: account.user.name,
          actionMode: "VENDOR", vendorId: account.vendorId, technicalArea: issue.area,
          technicalDetailCatalogId: detail.id, expectedWorkingDays: days,
          replacementPartCodes: command.replacementPartCodes || [], startedNote: fields.progressNote, deferConsumers: input.deferConsumers,
        }, tx);
      }
    } else if (detail.id !== issue.technicalDetailCatalogId || JSON.stringify(current?.replacementPartCodes || []) !== JSON.stringify(fields.replacementPartCodes)) {
      await updateTechnicalIssue({id:issue.id,actorId:account.userId,technicalDetailCatalogId:detail.id,replacementPartCodes:fields.replacementPartCodes,deferConsumers:input.deferConsumers},tx);
    }
    if (command.action === "submit") {
      if (!firstUpdate && issue.executionStatus !== "IN_PROGRESS") throw new VendorPortalError("Chỉ báo hoàn tất phiếu đang xử lý.", 409);
      if (fields.proposedCost === null || !fields.resolutionNote) throw new VendorPortalError("Cần nhập kết quả và tiền công/chi phí của bạn (có thể bằng 0).");
    }
    if (command.action === "save" && unchanged && !firstUpdate && detail.id === issue.technicalDetailCatalogId) return { ok: true, unchanged: true };
    const report = await tx.vendorTechnicalReport.upsert({ where,
      create: { technicalIssueId: issue.id, vendorId: account.vendorId, ...fields, startedAt: new Date(), version: 1, updatedByUserId: account.userId,
        ...(command.action === "submit" ? { status: "SUBMITTED", submittedAt: new Date() } : {}) },
      update: { ...fields, ...(firstUpdate ? {startedAt:new Date()} : {}), version: { increment: 1 }, updatedByUserId: account.userId,
        ...(command.action === "submit" ? { status: "SUBMITTED", submittedAt: new Date(), reviewNote: null, reviewedAt: null } : {}) },
    });
    if (command.action === "submit") {
      await delivery.emit({ eventKey: "technical_issue.vendor_report.submitted", targetType: "TECHNICAL_ISSUE", targetId: issue.id, actorUserId: account.userId,
        payload: { reportId: report.id, vendorId: account.vendorId, sourceId: `vendor-report:${report.id}:${report.version}`, eventInstanceId: `vendor-report:${report.id}:${report.version}` },
      });
    }
    return { ok: true, unchanged: false };
  }, { allowNoEvents: true, timeout:command.items?30000:undefined, deferConsumers: input.deferConsumers });
}

/** Staff endpoints require both capability and non-external identity, even if roles were accidentally broadened. */
export async function assertInternalTechnicalActor(userId: string, manageAccounts = false) {
  if (await prisma.vendorTechnicalAccount.findUnique({ where: { userId }, select: { userId: true } }))
    throw new VendorPortalError("Tài khoản vendor không có quyền quản lý nội bộ.", 403);
  const user = await prisma.user.findFirst({ where: { id: userId, isActive: true }, select: { roles: { select: { name: true, permissions: { select: { code: true } } } } } });
  if (!user) throw new VendorPortalError("Không có quyền quản lý kỹ thuật.", 403);
  if (user.roles.some(role => role.name === "ADMIN")) return;
  const permissions = expandPermissions(user.roles.flatMap(role => role.permissions.map(permission => permission.code)));
  if (!permissions.has("SERVICE_UPDATE") || manageAccounts && !permissions.has("USER_MANAGE")) throw new VendorPortalError("Không có quyền quản lý kỹ thuật.", 403);
}
