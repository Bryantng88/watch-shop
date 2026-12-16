import { TaskProgressMode, TaskStatus, type Prisma } from "@prisma/client";
export async function updateChecklistProgress(
  tx: Prisma.TransactionClient,
  taskItemId: string,
) {
  const [total, done, item] = await Promise.all([
    tx.taskItemChecklist.count({ where: { taskItemId } }),
    tx.taskItemChecklist.count({ where: { taskItemId, isDone: true } }),
    tx.taskItem.findUniqueOrThrow({
      where: { id: taskItemId },
      select: { status: true, startedAt: true },
    }),
  ]);
  const progressPercent = total ? Math.round((done / total) * 100) : 0;
  await tx.taskItem.update({
    where: { id: taskItemId },
    data: {
      progressMode: TaskProgressMode.CHECKLIST,
      progressPercent,
      ...(progressPercent > 0 && item.status === TaskStatus.TODO
        ? {
            status: TaskStatus.IN_PROGRESS,
            startedAt: item.startedAt || new Date(),
          }
        : {}),
    },
  });
  return { total, done, progressPercent };
}
