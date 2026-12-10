"use server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { saveTechnicalCaseNote } from "./technical-case-note.service";
import { technicalCaseItemCommand, technicalCaseNoteCommand } from "../../shared/technician-workspace";
import { prisma } from "@/server/db/client";
import { requirePermission } from "@/server/auth/requirePermission";
import {
  createTechnicalIssue,
  confirmTechnicalIssue,
  startTechnicalIssue,
  completeTechnicalIssue,
  updateTechnicalIssue,
} from "../issue-board";
import {
  technicianCommand,
  type TechnicianCommand,
} from "../../shared/technician-workspace";
export async function updateTechnicianIssue(
  raw: TechnicianCommand,
): Promise<{ ok: boolean; error?: string }> {
  const actor = await requirePermission("SERVICE_UPDATE");
  const parsed = technicianCommand.safeParse(raw);
  if (!parsed.success)
    return {
      ok: false,
      error: "Thông tin xử lý chưa hợp lệ. Kiểm tra các trường rồi thử lại.",
    };
  const input = parsed.data;
  try {
    await prisma.$transaction(async (tx) => {
      // Serialize changes so a stale/double completion cannot create a second payment.
      await tx.$queryRaw`SELECT "id" FROM "TechnicalIssue" WHERE "id" = ${input.id} FOR UPDATE`;
      const issue = await tx.technicalIssue.findUnique({
        where: { id: input.id },
        select: {
          updatedAt: true,
          executionStatus: true,
          isConfirmed: true,
          area: true,
        },
      });
      if (
        !issue ||
        issue.updatedAt.getTime() !== new Date(input.version).getTime()
      )
        throw new Error(
          "Phiếu đã thay đổi. Đóng và mở lại phiếu để xem dữ liệu mới nhất.",
        );
      if (
        issue.executionStatus === "DONE" ||
        issue.executionStatus === "CANCELED"
      )
        throw new Error(
          "Phiếu đã kết thúc, không thể cập nhật ở màn hình này.",
        );
      const common = {
        id: input.id,
        actorId: actor.id,
        actorName: actor.name,
        deferConsumers: (work: () => Promise<void>) => after(work),
      };
      const saveEditedNote = async () => {
        if (input.note !== undefined)
          await updateTechnicalIssue({ ...common, note: input.note }, tx);
      };
      if (input.action === "confirm") {
        if (issue.executionStatus !== "OPEN" || issue.isConfirmed)
          throw new Error("Phiếu không còn ở trạng thái chờ xác nhận.");
        await saveEditedNote();
        await confirmTechnicalIssue(common, tx);
      } else if (input.action === "start") {
        if (!issue.isConfirmed && issue.executionStatus !== "CONFIRMED" && !input.classifyAndStart)
          throw new Error("Cần xác nhận phiếu trước khi bắt đầu.");
        if (issue.executionStatus === "IN_PROGRESS")
          throw new Error("Phiếu đã được bắt đầu.");
        const detail = await tx.technicalDetailCatalog.findFirst({
          where: { id: input.technicalDetailCatalogId, isActive: true },
          select: { area: true },
        });
        if (!detail) throw new Error("Chi tiết kỹ thuật không còn khả dụng.");
        await saveEditedNote();
        if(input.classifyAndStart && !issue.isConfirmed && issue.executionStatus === "OPEN")
          await confirmTechnicalIssue(common, tx);
        await startTechnicalIssue(
          { ...common, ...input, technicalArea: detail.area ?? issue.area },
          tx,
        );
      } else if (input.action === "complete") {
        if (issue.executionStatus !== "IN_PROGRESS")
          throw new Error("Chỉ hoàn tất phiếu đang xử lý.");
        await saveEditedNote();
        await completeTechnicalIssue({ ...common, ...input }, tx);
      } else await updateTechnicalIssue({ ...common, note: input.note }, tx);
    });
    revalidatePath("/admin/coordination/operation");
    revalidatePath("/admin/services/technician");
    revalidatePath("/admin/services");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Chưa cập nhật được phiếu. Thử lại sau.",
    };
  }
}

export async function updateTechnicalCaseNote(raw:unknown):Promise<{ok:boolean;error?:string}>{
 await requirePermission("SERVICE_UPDATE");
 const parsed=technicalCaseNoteCommand.safeParse(raw);
 if(!parsed.success)return {ok:false,error:"Ghi chú chưa hợp lệ hoặc dài quá 4.000 ký tự."};
 try{
  await saveTechnicalCaseNote(parsed.data);
  revalidatePath("/admin/coordination/operation");
  revalidatePath("/admin/services/"+parsed.data.serviceRequestId);
  return {ok:true};
 }catch(error){return {ok:false,error:error instanceof Error?error.message:"Chưa lưu được ghi chú chung."};}
}

export async function createTechnicalCaseItem(raw:unknown):Promise<{ok:boolean;id?:string;error?:string}>{
 const actor=await requirePermission("SERVICE_UPDATE");
 const parsed=technicalCaseItemCommand.safeParse(raw);
 if(!parsed.success)return {ok:false,error:"Chọn hạng mục kỹ thuật; yêu cầu tối đa 4.000 ký tự."};
 try{
  const catalog=await prisma.technicalDetailCatalog.findFirst({where:{id:parsed.data.technicalDetailCatalogId,isActive:true},select:{id:true,name:true,area:true}});
  if(!catalog)return {ok:false,error:"Hạng mục kỹ thuật không còn khả dụng. Tải lại phiếu để chọn lại."};
  const issue=await createTechnicalIssue({serviceRequestId:parsed.data.serviceRequestId,technicalDetailCatalogId:catalog.id,summary:catalog.name,area:catalog.area||"GENERAL",issueType:"CHECK",actionMode:"INTERNAL",note:parsed.data.request.trim()||null,actorUserId:actor.id,deferConsumers:work=>after(work)});
  revalidatePath("/admin/coordination/operation");
  revalidatePath("/admin/services/"+parsed.data.serviceRequestId);
  return {ok:true,id:issue.id};
 }catch{return {ok:false,error:"Chưa xác nhận được hạng mục mới. Tải lại phiếu để kiểm tra trước khi thử lại."};}
}
