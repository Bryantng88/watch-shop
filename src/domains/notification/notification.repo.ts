import { prisma, type DB, dbOrTx } from "@/server/db/client";

export type NotificationPriority = "LOW" | "NORMAL" | "HIGH";

export async function createNotification(data: {
  userId: string;
  type: string;
  title: string;
  message: string;
  priority?: NotificationPriority;
  metadata?: any;
  taskId?: string | null;
}) {
  return prisma.notification.create({
    data: {
      userId: data.userId,
      type: data.type,
      title: data.title,
      message: data.message,
      priority: data.priority ?? "NORMAL",
      metadata: data.metadata ?? undefined,
      taskId: data.taskId ?? null,
    },
  });
}

export async function upsertTaskNotification(db: DB, data: {
  userId: string;
  taskId: string;
  type: string;
  title: string;
  message: string;
  priority?: NotificationPriority;
  metadata?: any;
}) {
  const client = dbOrTx(db);
  return client.notification.upsert({
    where: {
      userId_taskId_type: {
        userId: data.userId,
        taskId: data.taskId,
        type: data.type,
      },
    },
    create: {
      userId: data.userId,
      taskId: data.taskId,
      type: data.type,
      title: data.title,
      message: data.message,
      priority: data.priority ?? "NORMAL",
      metadata: data.metadata ?? undefined,
      isRead: false,
    },
    update: {
      title: data.title,
      message: data.message,
      priority: data.priority ?? "NORMAL",
      metadata: data.metadata ?? undefined,
      isRead: false,
      updatedAt: new Date(),
    },
  });
}
