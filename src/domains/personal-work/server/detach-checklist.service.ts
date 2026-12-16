import {
  assertPersonalWorkAccess,
  createPersonalWorkItem,
} from "./personal-work.service";
import { runBusinessEventTransaction } from "@/domains/event/server/business-event-transaction";
import { mediaChecklistContext } from "../shared/media-daily";
import { queuePersonalUpdate } from "@/domains/notification/server/work-push.service";

export async function detachPersonalChecklist(
  input: {
    taskItemId: string;
    checklistItemId: string;
    title: string;
    categoryKey: string;
    expectedUpdatedAt?: string;
  },
  auth: unknown,
  deferConsumers?: (work: () => Promise<void>) => void,
) {
  if (["MEDIA", "WATCHSHOP_MEDIA"].includes(input.categoryKey))
    throw new Error("Hãy tạo yêu cầu media từ màn hình vận hành media.");
  const title = input.title.trim();
  if (!title || title.length > 500)
    throw new Error("Tên công việc cần từ 1 đến 500 ký tự.");
  return runBusinessEventTransaction(
    async (tx, delivery) => {
      await tx.$queryRaw`SELECT "id" FROM "TaskItem" WHERE "id"=${input.taskItemId} FOR UPDATE`;
      const parent = await assertPersonalWorkAccess(
        input.taskItemId,
        auth,
        "EDIT",
        tx,
      );
      if (parent.workTypeId === "EVENT")
        throw new Error("Sự kiện không có thao tác tách đầu việc.");
      if (
        parent.status === "DONE" ||
        parent.status === "CANCELLED" ||
        parent.checklistLockedAt
      )
        throw new Error("Mở lại công việc trước khi tách đầu việc.");
      const entry = await tx.taskItemChecklist.findFirst({
        where: { id: input.checklistItemId, taskItemId: parent.id },
        include: { personalShares: true },
      });
      if (!entry) throw new Error("Không tìm thấy đầu việc.");
      if (entry.detachedWorkItemId)
        return { id: entry.detachedWorkItemId, existing: true };
      if (entry.isDone)
        throw new Error("Đầu việc đã hoàn thành; hãy mở lại trước khi tách.");
      if (
        input.expectedUpdatedAt &&
        input.expectedUpdatedAt !== entry.updatedAt.toISOString()
      )
        throw new Error("Đầu việc đã thay đổi. Mở lại form trước khi tách.");
      if (
        mediaChecklistContext(entry.note) ||
        parent.personalCategory?.key === "WATCHSHOP_MEDIA" ||
        [
          "PHOTOGRAPHY",
          "IMAGE_PROCESSING",
          "CONTENT_REVIEW",
          "MEDIA_POST",
        ].includes(parent.workTypeId || "") ||
        parent.id.startsWith("media-daily-") ||
        (await tx.taskExecution.count({
          where: {
            taskItemId: parent.id,
            targetType: "PURCHASE_REQUEST",
            actionType: { not: "CANCELLED" },
          },
        }))
      )
        throw new Error(
          "Đầu việc này thuộc luồng vận hành riêng; hãy tiếp tục xử lý tại màn hình nghiệp vụ.",
        );
      const source = await tx.taskItem.findUniqueOrThrow({
        where: { id: parent.id },
        include: { personalShares: true },
      });
      const child = await createPersonalWorkItem(
        {
          title,
          note: entry.note,
          categoryKey: input.categoryKey,
          workType:
            input.categoryKey === "GENERAL" ? "REMINDER" : "GENERAL_TASK",
          priority: source.priority,
          dueAt:
            entry.startAt?.toISOString() ||
            entry.deadlineAt?.toISOString() ||
            null,
          scheduledEndAt: entry.deadlineAt?.toISOString() || null,
          reminderMinutes: 60,
        },
        auth,
        tx,
        {
          assignedToUserId: source.assignedToUserId || parent.userId,
          onEvent: (event) => delivery.track(event),
        },
      );
      const inherited = new Map<string, "VIEWER" | "EDITOR">();
      for (const share of [...source.personalShares, ...entry.personalShares])
        if (inherited.get(share.userId) !== "EDITOR")
          inherited.set(share.userId, share.accessLevel);
      if (source.personalOwnerUserId)
        inherited.set(source.personalOwnerUserId, "EDITOR");
      if (source.assignedToUserId)
        inherited.set(source.assignedToUserId, "EDITOR");
      if (parent.task?.kind === "PERSONAL") {
        if (parent.task.createdByUserId)
          inherited.set(parent.task.createdByUserId, "EDITOR");
        if (parent.task.assignedToUserId)
          inherited.set(parent.task.assignedToUserId, "EDITOR");
      }
      inherited.delete(parent.userId);
      const active = await tx.user.findMany({
        where: { id: { in: [...inherited.keys()] }, isActive: true },
        select: { id: true },
      });
      if (active.length)
        await tx.personalTaskShare.createMany({
          data: active.map((user) => ({
            taskItemId: child.id,
            userId: user.id,
            accessLevel: inherited.get(user.id)!,
            sharedByUserId: parent.userId,
          })),
        });
      await tx.taskItemChecklist.update({
        where: { id: entry.id },
        data: { detachedWorkItemId: child.id },
      });
      const activity = await tx.taskItemActivity.create({
        data: {
          taskItemId: parent.id,
          actorUserId: parent.userId,
          sourceType: "DISCUSSION",
          title: "Tách đầu việc thành công việc",
          body: entry.title,
          metadataJson: { checklistItemId: entry.id, linkedWorkId: child.id },
        },
      });
      await tx.taskItemActivity.create({
        data: {
          taskItemId: child.id,
          actorUserId: parent.userId,
          sourceType: "SYSTEM",
          title: "Tách từ đầu việc",
          body: entry.title,
          metadataJson: { parentWorkId: parent.id, checklistItemId: entry.id },
        },
      });
      await queuePersonalUpdate(tx, {
        taskItemId: parent.id,
        checklistItemId: entry.id,
        actorId: parent.userId,
        activityId: activity.id,
      });
      return { id: child.id, existing: false };
    },
    { deferConsumers, allowNoEvents: true, timeout: 30000 },
  );
}
