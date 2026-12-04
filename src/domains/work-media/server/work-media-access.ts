import { getAuthUserId } from "@/server/auth/auth-user-id";
import { prisma, type DB } from "@/server/db/client";
import { assertPersonalChecklistAccess, assertPersonalWorkAccess } from "@/domains/personal-work/server/personal-work.service";
import type { WorkMediaTarget } from "../shared/work-media";
import { WorkMediaError } from "../shared/work-media-error";
export { WorkMediaError } from "../shared/work-media-error";
export async function authorizeWorkMedia(target: WorkMediaTarget, auth: unknown, edit = false, db: DB = prisma) {
  if (!/^[a-zA-Z0-9:_-]{1,160}$/.test(target.workId) || target.entryId && !/^[a-zA-Z0-9:_-]{1,160}$/.test(target.entryId)) throw new WorkMediaError("Công việc không hợp lệ.");
  // A live child share grants read-only access to the parent's common attachments,
  // not to the parent's private detail, sibling entries, or attachment mutations.
  if (!target.entryId && !edit) {
    try {
      const parent = await assertPersonalWorkAccess(target.workId,auth,"VIEW",db);
      return {userId:parent.userId,canEdit:parent.access!=="VIEWER"&&parent.status!=="DONE"&&parent.status!=="CANCELLED"&&!parent.checklistLockedAt,ownerType:"TASK_ITEM" as const,ownerId:target.workId};
    } catch (error) {
      if (!error || typeof error!=="object" || !("status" in error) || error.status!==403) throw error;
      const userId=getAuthUserId(auth);
      if(!userId)throw error;
      const entry=await db.taskItemChecklist.findFirst({where:{taskItemId:target.workId,personalShares:{some:{userId}}},select:{id:true},orderBy:{id:"asc"}});
      if(!entry)throw error;
      const shared=await assertPersonalChecklistAccess(target.workId,entry.id,auth,"VIEW",db);
      return {userId:shared.userId,canEdit:false,ownerType:"TASK_ITEM" as const,ownerId:target.workId};
    }
  }
  const item = target.entryId
    ? await assertPersonalChecklistAccess(target.workId,target.entryId,auth,edit ? "EDIT" : "VIEW",db)
    : await assertPersonalWorkAccess(target.workId,auth,edit ? "EDIT" : "VIEW",db);
  const editor = "canEdit" in item ? item.canEdit : item.access !== "VIEWER";
  const canEdit = Boolean(editor) && item.status !== "DONE" && item.status !== "CANCELLED" && !item.checklistLockedAt;
  if (edit && !canEdit) throw new WorkMediaError("Công việc đã khóa; hãy mở lại trước khi thay đổi ảnh.",409);
  return { userId:item.userId, canEdit, ownerType:target.entryId ? "TASK_CHECKLIST" as const : "TASK_ITEM" as const, ownerId:target.entryId || target.workId };
}
