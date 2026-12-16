import type { Prisma } from "@prisma/client";
import { isPersonalWorkOwner } from "./personal-work-access";
import { updateChecklistProgress } from "./checklist-progress.service";
import { enqueueLinkedCalendarSync } from "./calendar-sync-outbox.repo";
import { queuePersonalUpdate } from "@/domains/notification/server/work-push.service";

/** The stored link delegates completion only; content and schedules stay independent. */
export async function syncDetachedChecklistWork(
  tx: Prisma.TransactionClient,
  childId: string,
  actorId: string,
  depth = 0,
): Promise<void> {
  if (depth > 32)
    throw new Error(
      "Liên kết công việc quá sâu. Hãy kiểm tra lại cấu trúc công việc.",
    );
  const source = await tx.taskItemChecklist.findUnique({
    where: { detachedWorkItemId: childId },
  });
  if (!source) return;
  await tx.$queryRaw`SELECT "id" FROM "TaskItem" WHERE "id"=${source.taskItemId} FOR UPDATE`;
  const [parent, child] = await Promise.all([
    tx.taskItem.findUniqueOrThrow({
      where: { id: source.taskItemId },
      include: {
        task: {
          select: { kind: true, createdByUserId: true, assignedToUserId: true },
        },
      },
    }),
    tx.taskItem.findUniqueOrThrow({ where: { id: childId } }),
  ]);
  const done = child.status === "DONE";
  if (parent.status === "CANCELLED" && done !== source.isDone)
    throw new Error(
      "Công việc gốc đã hủy. Mở lại công việc gốc trước khi thay đổi tiến độ liên kết.",
    );
  if (source.isDone === done && child.status !== "CANCELLED") return;
  const sourceAccess =
    isPersonalWorkOwner(parent, actorId) ||
    (await tx.personalTaskShare.count({
      where: { taskItemId: parent.id, userId: actorId, accessLevel: "EDITOR" },
    })) > 0 ||
    (await tx.personalChecklistShare.count({
      where: {
        checklistItemId: source.id,
        userId: actorId,
        accessLevel: "EDITOR",
      },
    })) > 0;
  if (!sourceAccess)
    throw new Error(
      "Bạn không còn quyền cập nhật đầu việc gốc. Liên hệ chủ sở hữu trước khi đổi trạng thái công việc liên kết.",
    );
  await tx.taskItemChecklist.update({
    where: { id: source.id },
    data: {
      isDone: done,
      doneAt: done ? child.completedAt || new Date() : null,
    },
  });
  const reopening = parent.status === "DONE" && !done;
  if (reopening)
    await tx.taskItem.update({
      where: { id: parent.id },
      data: {
        status: "IN_PROGRESS",
        isDone: false,
        completedAt: null,
        checklistLockedAt: null,
      },
    });
  await updateChecklistProgress(tx, parent.id);
  const activity = await tx.taskItemActivity.create({
    data: {
      taskItemId: parent.id,
      actorUserId: actorId,
      sourceType: "SYSTEM",
      title:
        child.status === "CANCELLED"
          ? "Công việc tách đã hủy"
          : done
            ? "Hoàn thành đầu việc từ công việc liên kết"
            : "Mở lại đầu việc từ công việc liên kết",
      body: source.title,
      metadataJson: {
        checklistItemId: source.id,
        linkedWorkId: child.id,
        status: child.status,
        reopenedParent: reopening,
      },
    },
  });
  await queuePersonalUpdate(tx, {
    taskItemId: parent.id,
    checklistItemId: source.id,
    actorId,
    activityId: activity.id,
  });
  await enqueueLinkedCalendarSync(tx, parent.id);
  if (reopening)
    await syncDetachedChecklistWork(tx, parent.id, actorId, depth + 1);
}
