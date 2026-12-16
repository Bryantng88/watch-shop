import { prisma } from "@/server/db/client";
import { assertPersonalWorkAccess } from "./personal-work.service";
import { queuePersonalUpdate } from "@/domains/notification/server/work-push.service";

const targetType = "PERSONAL_WORK";
export async function listWorkComments(
  taskItemId: string,
  auth: unknown,
  before?: string,
) {
  await assertPersonalWorkAccess(taskItemId, auth);
  const cursor = before
    ? await prisma.userComment.findFirst({
        where: { id: before, targetType, targetId: taskItemId },
      })
    : null;
  if (before && !cursor) throw new Error("Mốc bình luận không hợp lệ.");
  const rows = await prisma.userComment.findMany({
    where: {
      targetType,
      targetId: taskItemId,
      ...(cursor
        ? {
            OR: [
              { createdAt: { lt: cursor.createdAt } },
              { createdAt: cursor.createdAt, id: { lt: cursor.id } },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 21,
  });
  const page = rows.slice(0, 20),
    users = await prisma.user.findMany({
      where: {
        id: {
          in: [
            ...new Set(
              page.flatMap((row) => (row.actorUserId ? [row.actorUserId] : [])),
            ),
          ],
        },
      },
      select: { id: true, name: true, avatarUrl: true },
    });
  const actors = new Map(users.map((user) => [user.id, user]));
  return {
    items: page.map((row) => ({
      id: row.id,
      body: row.body,
      createdAt: row.createdAt.toISOString(),
      actor: row.actorUserId ? (actors.get(row.actorUserId) ?? null) : null,
    })),
    nextCursor: rows.length > 20 ? page.at(-1)!.id : null,
  };
}

export async function postWorkComment(
  input: { taskItemId: string; body: string; requestId: string },
  auth: unknown,
) {
  const body = input.body.trim();
  if (!body || body.length > 10000)
    throw new Error("Bình luận cần từ 1 đến 10.000 ký tự.");
  if (!/^[0-9a-f-]{36}$/i.test(input.requestId))
    throw new Error("Mã gửi bình luận không hợp lệ.");
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "TaskItem" WHERE "id"=${input.taskItemId} FOR UPDATE`;
    const current = await assertPersonalWorkAccess(
      input.taskItemId,
      auth,
      "VIEW",
      tx,
    );
    if (current.status === "CANCELLED")
      throw new Error("Công việc đã hủy chỉ được xem.");
    if (current.access === "VIEWER" && !current.personalShares.length)
      throw new Error("Chỉ thành viên của công việc mới được bình luận.");
    const id = `work-comment:${current.userId}:${input.requestId}`;
    const previous = await tx.userComment.findUnique({ where: { id } });
    if (previous) {
      if (previous.targetId !== input.taskItemId || previous.body !== body)
        throw new Error("Yêu cầu gửi đã được dùng. Hãy tải lại bình luận.");
      return { id };
    }
    await tx.userComment.create({
      data: {
        id,
        targetType,
        targetId: input.taskItemId,
        actorUserId: current.userId,
        body,
      },
    });
    const activity = await tx.taskItemActivity.create({
      data: {
        taskItemId: input.taskItemId,
        actorUserId: current.userId,
        sourceType: "DISCUSSION",
        title: "Bình luận mới",
        body,
        metadataJson: { kind: "WORK_COMMENT", commentId: id },
      },
    });
    await queuePersonalUpdate(tx, {
      taskItemId: input.taskItemId,
      actorId: current.userId,
      activityId: activity.id,
    });
    return { id };
  });
}
