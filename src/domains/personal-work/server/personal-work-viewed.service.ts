import { prisma, withDbTransaction, type DB } from "@/server/db/client";
import { getAuthUserId } from "@/server/auth/auth-user-id";
import { isPersonalWorkAdmin, personalWorkScopeWhere, personalWorkListAccessWhere } from "./personal-work-access";

/** Record first actual detail opening for the authenticated recipient only.
 * This is not an activity, completion, notification read, or task update. */
export async function recordPersonalWorkViewed(taskItemId: string, auth: unknown, db: DB = prisma) {
  const userId = getAuthUserId(auth);
  if (!userId || !/^[\w:-]{1,160}$/.test(taskItemId)) throw new Error("Công việc không hợp lệ.");
  return withDbTransaction(db, async tx => {
    // Sharing writes use this same lock, so a revoked/re-granted share cannot
    // inherit a receipt recorded concurrently against its previous grant.
    await tx.$queryRaw`SELECT "id" FROM "TaskItem" WHERE "id"=${taskItemId} FOR UPDATE`;
    const item = await tx.taskItem.findFirst({
      where: { id: taskItemId, ...personalWorkListAccessWhere(userId) },
      select: { id: true, checklists: { where: { personalShares: { some: { userId } } }, select: { id: true } } },
    });
    if (!item && await isPersonalWorkAdmin(tx,userId) && await tx.taskItem.findFirst({where:{id:taskItemId,...personalWorkScopeWhere},select:{id:true}})) return {ok:true};
    if (!item) throw new Error("Công việc không còn khả dụng hoặc quyền xem đã thay đổi.");
    const firstViewedAt = new Date();
    await tx.personalTaskShare.updateMany({ where: { taskItemId, userId, firstViewedAt: null }, data: { firstViewedAt } });
    if (item.checklists.length) await tx.personalChecklistShare.updateMany({
      where: { userId, firstViewedAt: null, checklistItemId: { in: item.checklists.map(entry => entry.id) } }, data: { firstViewedAt },
    });
    return { ok: true };
  });
}
