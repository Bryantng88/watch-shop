import { ActivitySourceType, type Prisma } from "@prisma/client";
import { dbOrTx, type DB } from "@/server/db/client";
import type {
  CreateBusinessEventActivityInput,
  CreateSystemActivityInput,
  TaskItemActivitySourceIdentity,
} from "./task-item-activity.types";

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  avatarUrl: true,
} satisfies Prisma.UserSelect;

export const TASK_ITEM_ACTIVITY_INCLUDE = {
  actorUser: { select: USER_SELECT },
} satisfies Prisma.TaskItemActivityInclude;

export async function findTaskItemActivityTaskRepo(db: DB, taskItemId: string) {
  return dbOrTx(db).taskItem.findUnique({
    where: { id: taskItemId },
    select: { id: true },
  });
}

export async function findTaskItemActivityBySourceRepo(
  db: DB,
  input: TaskItemActivitySourceIdentity,
) {
  return dbOrTx(db).taskItemActivity.findFirst({
    where: {
      taskItemId: input.taskItemId,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
    },
    include: TASK_ITEM_ACTIVITY_INCLUDE,
  });
}

export async function createSystemActivityRepo(
  db: DB,
  input: CreateSystemActivityInput,
) {
  return dbOrTx(db).taskItemActivity.create({
    data: {
      taskItemId: input.taskItemId,
      sourceType: ActivitySourceType.SYSTEM,
      sourceId: input.sourceId ?? null,
      title: input.title,
      body: input.body ?? null,
      actorUserId: input.actorUserId ?? null,
      metadataJson: input.metadataJson ?? undefined,
    },
    include: TASK_ITEM_ACTIVITY_INCLUDE,
  });
}

export async function createBusinessEventActivityRepo(
  db: DB,
  input: CreateBusinessEventActivityInput,
) {
  return dbOrTx(db).taskItemActivity.create({
    data: {
      taskItemId: input.taskItemId,
      sourceType: ActivitySourceType.BUSINESS_EVENT,
      sourceId: input.sourceId,
      title: input.title,
      body: input.body ?? null,
      actorUserId: input.actorUserId ?? null,
      metadataJson: input.metadataJson ?? undefined,
    },
    include: TASK_ITEM_ACTIVITY_INCLUDE,
  });
}

export async function updateTaskItemActivityMetadataRepo(
  db: DB,
  activityId: string,
  metadataJson: Prisma.InputJsonValue,
) {
  return dbOrTx(db).taskItemActivity.update({
    where: { id: activityId },
    data: { metadataJson },
    include: TASK_ITEM_ACTIVITY_INCLUDE,
  });
}

export async function findTaskItemActivityByIdRepo(db: DB, activityId: string) {
  return dbOrTx(db).taskItemActivity.findUnique({
    where: { id: activityId },
    select: { id: true, metadataJson: true },
  });
}

export async function listTaskItemActivitiesRepo(db: DB, taskItemId: string) {
  return dbOrTx(db).taskItemActivity.findMany({
    where: { taskItemId, sourceType: { not: ActivitySourceType.DISCUSSION } },
    include: TASK_ITEM_ACTIVITY_INCLUDE,
    orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
  });
}

type BusinessTargetActivityQuery = {
  targetType: string;
  targetId: string;
  skip?: number;
  take?: number;
  sourceType?: ActivitySourceType;
  excludeSourceType?: ActivitySourceType;
};

function businessTargetActivityWhere(input: BusinessTargetActivityQuery) {
  return {
    taskItem: { personalOwnerUserId: null, task: { kind: { not: "PERSONAL" } } },
    AND: [
      { metadataJson: { path: ["targetType"], equals: input.targetType } },
      { metadataJson: { path: ["targetId"], equals: input.targetId } },
    ],
    sourceType: { not: ActivitySourceType.DISCUSSION },
  } satisfies Prisma.TaskItemActivityWhereInput;
}

export async function listBusinessTargetActivitiesRepo(db: DB, input: BusinessTargetActivityQuery) {
  return dbOrTx(db).taskItemActivity.findMany({
    where: businessTargetActivityWhere(input),
    include: TASK_ITEM_ACTIVITY_INCLUDE,
    orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
    skip: input.skip,
    take: input.take,
  });
}

export async function countBusinessTargetActivitiesRepo(
  db: DB,
  input: BusinessTargetActivityQuery,
) {
  return dbOrTx(db).taskItemActivity.count({
    where: businessTargetActivityWhere(input),
  });
}
