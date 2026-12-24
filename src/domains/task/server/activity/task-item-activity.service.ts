import { ActivitySourceType, type Prisma } from "@prisma/client";
import { prisma, withDbTransaction, type DB } from "@/server/db/client";
import {
  addActivityReplyRepo,
  createBusinessEventActivityRepo,
  createDiscussionActivityRepo,
  createSystemActivityRepo,
  findTaskItemActivityByIdRepo,
  findTaskItemActivityBySourceRepo,
  findTaskItemActivityTaskRepo,
  listTaskItemActivitiesRepo,
  countBusinessTargetActivitiesRepo,
  listBusinessTargetActivitiesRepo,
  updateTaskItemActivityMetadataRepo,
} from "./task-item-activity.repo";
import type {
  AddActivityReplyInput,
  CreateBusinessEventActivityInput,
  CreateDiscussionActivityInput,
  CreateSystemActivityInput,
  TaskItemActivityScope,
  TaskItemActivityFeedbackViewModel,
  TaskItemActivityViewModel,
} from "./task-item-activity.types";

function clean(value: unknown) {
  return String(value ?? "").trim();
}

function cleanNullable(value: unknown) {
  const text = clean(value);
  return text || null;
}

function assertPresent(value: unknown, message: string) {
  if (!clean(value)) throw new Error(message);
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function activityScopeKey(targetType?: string | null, targetId?: string | null) {
  const type = clean(targetType);
  const id = clean(targetId);

  return type && id ? `${type}:${id}` : null;
}

function activityTargetKeys(activity: { metadataJson?: unknown }) {
  const metadata = asRecord(activity.metadataJson);
  const targetType = clean(metadata.targetType);
  const targetId = clean(metadata.targetId);
  const keys = [activityScopeKey(targetType, targetId)].filter(Boolean) as string[];
  const targetAliasIds = Array.isArray(metadata.targetAliasIds)
    ? metadata.targetAliasIds.map(clean).filter(Boolean)
    : [];

  if (targetType === "WATCH" && targetId.includes(":")) {
    const parts = targetId.split(":").map((part) => part.trim()).filter(Boolean);

    for (const canonicalId of [parts[0], parts[parts.length - 1]]) {
      const canonicalKey = activityScopeKey(targetType, canonicalId);
      if (canonicalKey && !keys.includes(canonicalKey)) keys.push(canonicalKey);
    }
  }

  for (const aliasId of targetAliasIds) {
    const aliasKey = activityScopeKey(targetType, aliasId);
    if (aliasKey && !keys.includes(aliasKey)) keys.push(aliasKey);
  }

  return keys;
}

function activityEventKey(activity: { metadataJson?: unknown }) {
  return clean(asRecord(activity.metadataJson).eventKey).toLowerCase();
}

function isRolloverActivity(activity: { metadataJson?: unknown }) {
  const metadata = asRecord(activity.metadataJson);
  const direction = clean(metadata.rolloverDirection).toUpperCase();
  const rollover = asRecord(metadata.rollover);
  const nestedDirection = clean(rollover.direction).toUpperCase();

  return direction === "IN" ||
    direction === "OUT" ||
    nestedDirection === "IN" ||
    nestedDirection === "OUT";
}

function eventMatchesWorkspaceScope(eventKey: string, workspaceWorkTypeKey?: string | null) {
  const workTypeKey = clean(workspaceWorkTypeKey).toLowerCase();
  if (!eventKey || !workTypeKey) return true;

  if (workTypeKey === "photography") {
    return eventKey.startsWith("watch.media.photoshoot.");
  }

  if (workTypeKey === "media-processing") {
    return (
      eventKey === "watch.media.asset.attached" ||
      eventKey === "watch.media.ready_for_publish" ||
      eventKey === "watch.media.recalled" ||
      eventKey.startsWith("watch.content.") ||
      eventKey.startsWith("watch.image.")
    );
  }

  if (workTypeKey === "publish") {
    return (
      eventKey === "watch.media.ready_for_publish" ||
      eventKey === "watch.media.recalled" ||
      eventKey.startsWith("watch.publish.")
    );
  }

  return true;
}

function activityMatchesScope(
  activity: { metadataJson?: unknown },
  scope?: TaskItemActivityScope,
) {
  if (!scope) return true;

  if (isRolloverActivity(activity)) return true;

  const keys = activityTargetKeys(activity);
  const eventKey = activityEventKey(activity);

  if (!keys.length) {
    if (!eventMatchesWorkspaceScope(eventKey, scope.workspaceWorkTypeKey)) {
      return false;
    }

    return scope.includeWorkspaceLevel !== false;
  }

  if (!scope.targets?.length) return false;

  const allowedKeys = new Set(
    scope.targets
      .map((target) => activityScopeKey(target.targetType, target.targetId))
      .filter(Boolean),
  );

  const matchesTarget = keys.some((key) => allowedKeys.has(key));
  if (!matchesTarget) return false;

  return true;
}

function normalizeBusinessEventActivityMetadata(
  metadataJson: unknown,
): Prisma.InputJsonObject {
  const metadata = { ...asRecord(metadataJson) } as Record<string, unknown>;
  const feedbackId = clean(metadata.feedbackId);
  const feedbackMessage = clean(metadata.feedbackMessage);

  if (feedbackId && feedbackMessage) {
    metadata.feedbackId = feedbackId;
    metadata.feedbackMessage = feedbackMessage;
    metadata.feedback = {
      id: feedbackId,
      message: feedbackMessage,
    };
  }

  return metadata as Prisma.InputJsonObject;
}

function mergeBusinessEventActivityMetadata(
  existingMetadata: unknown,
  incomingMetadata: unknown,
): Prisma.InputJsonObject {
  const existing = { ...asRecord(existingMetadata) };
  const incoming = normalizeBusinessEventActivityMetadata(incomingMetadata);
  const merged = { ...existing } as Record<string, unknown>;

  for (const key of [
    "eventKey",
    "targetType",
    "targetId",
    "businessEventLogId",
  ]) {
    const value = incoming[key];
    if (value != null && clean(merged[key]) === "") {
      merged[key] = value;
    }
  }

  const feedbackId = clean(incoming.feedbackId);
  const feedbackMessage = clean(incoming.feedbackMessage);
  const existingFeedback = asRecord(merged.feedback);

  if (feedbackId && feedbackMessage) {
    if (!clean(merged.feedbackId)) merged.feedbackId = feedbackId;
    if (!clean(merged.feedbackMessage)) merged.feedbackMessage = feedbackMessage;

    if (!clean(existingFeedback.id) || !clean(existingFeedback.message)) {
      merged.feedback = {
        ...existingFeedback,
        id: clean(existingFeedback.id) || feedbackId,
        message: clean(existingFeedback.message) || feedbackMessage,
      };
    }
  }

  return merged as Prisma.InputJsonObject;
}

function metadataChanged(left: unknown, right: unknown) {
  return JSON.stringify(asRecord(left)) !== JSON.stringify(asRecord(right));
}

function actorLabel(user?: { name?: string | null; email?: string | null } | null) {
  return user?.name || user?.email || "System";
}

function actorAvatarUrl(
  user?: { avatarUrl?: string | null } | null,
) {
  return clean(user?.avatarUrl) || null;
}

function formatDateValue(value: Date | string | null | undefined) {
  if (value instanceof Date) return value.toISOString();
  if (value) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  return new Date().toISOString();
}

function getBusinessEventTone(activity: {
  title?: string | null;
  metadataJson?: unknown;
}): TaskItemActivityViewModel["tone"] {
  const metadata = asRecord(activity.metadataJson);
  const key = `${clean(metadata.eventKey)} ${clean(activity.title)}`.toLowerCase();

  if (key.includes("reject") || key.includes("rejected")) {
    return "rose";
  }

  if (key.includes("approve") || key.includes("approved")) {
    return "green";
  }

  if (key.includes("submit") || key.includes("submitted")) {
    return "blue";
  }

  return "slate";
}

function getActivityTone(activity: {
  sourceType: ActivitySourceType;
  title?: string | null;
  metadataJson?: unknown;
}): TaskItemActivityViewModel["tone"] {
  if (activity.sourceType === ActivitySourceType.BUSINESS_EVENT) {
    return getBusinessEventTone(activity);
  }

  return "slate";
}

function getActivityIcon(
  sourceType: ActivitySourceType,
): TaskItemActivityViewModel["icon"] {
  if (sourceType === ActivitySourceType.DISCUSSION) return "message";
  if (sourceType === ActivitySourceType.SYSTEM) return "system";
  return "event";
}

function getActivityFeedback(
  metadataJson: unknown,
): TaskItemActivityFeedbackViewModel | null {
  const metadata = asRecord(metadataJson);
  const feedback = asRecord(metadata.feedback);
  const id = clean(feedback.id) || clean(metadata.feedbackId);
  const message = clean(feedback.message) || clean(metadata.feedbackMessage);

  if (!id || !message) return null;

  return { id, message };
}

function toTaskItemActivityViewModel(
  activity: Awaited<ReturnType<typeof listTaskItemActivities>>[number],
): TaskItemActivityViewModel {
  return {
    id: activity.id,
    sourceType: activity.sourceType,
    sourceId: activity.sourceId ?? null,
    title: activity.title,
    body: activity.body ?? null,
    status: activity.status,
    actorUserId: activity.actorUserId ?? null,
    actorLabel: actorLabel(activity.actorUser),
    actorAvatarUrl: actorAvatarUrl(activity.actorUser),
    occurredAt: formatDateValue(activity.occurredAt),
    tone: getActivityTone(activity),
    icon: getActivityIcon(activity.sourceType),
    feedback: getActivityFeedback(activity.metadataJson),
    replies: (activity.replies ?? []).map((reply) => ({
      id: reply.id,
      body: reply.body,
      actorUserId: reply.actorUserId ?? null,
      actorLabel: actorLabel(reply.actorUser),
      actorAvatarUrl: actorAvatarUrl(reply.actorUser),
      createdAt: formatDateValue(reply.createdAt),
      metadataJson: reply.metadataJson ?? null,
    })),
    metadataJson: activity.metadataJson ?? null,
  };
}

async function assertTaskItemExists(db: DB, taskItemId: string) {
  const item = await findTaskItemActivityTaskRepo(db, taskItemId);
  if (!item) throw new Error("TaskItem khong ton tai.");
}

function assertDiscussionTargetEnabled(metadata: unknown) {
  if (metadata && typeof metadata === "object" && !Array.isArray(metadata) &&
      String((metadata as { targetType?: unknown }).targetType).trim().toUpperCase() === "TECHNICAL_ISSUE") {
    throw new Error("Bình luận Kỹ thuật đã ngừng sử dụng. Vui lòng dùng Trao đổi.");
  }
}

export async function createDiscussionActivity(
  input: CreateDiscussionActivityInput,
) {
  assertDiscussionTargetEnabled(input.metadataJson);
  const taskItemId = clean(input.taskItemId);
  const title = clean(input.title);

  assertPresent(taskItemId, "Missing taskItemId");
  assertPresent(title, "Vui long nhap tieu de activity.");

  return withDbTransaction(prisma, async (tx) => {
    await assertTaskItemExists(tx, taskItemId);

    return createDiscussionActivityRepo(tx, {
      ...input,
      taskItemId,
      title,
      body: cleanNullable(input.body),
      actorUserId: cleanNullable(input.actorUserId),
    });
  });
}

export async function createSystemActivity(
  input: CreateSystemActivityInput,
  db?: DB,
) {
  const taskItemId = clean(input.taskItemId);
  const title = clean(input.title);

  assertPresent(taskItemId, "Missing taskItemId");
  assertPresent(title, "Missing activity title");

  return withDbTransaction(db ?? prisma, async (tx) => {
    await assertTaskItemExists(tx, taskItemId);

    return createSystemActivityRepo(tx, {
      ...input,
      taskItemId,
      title,
      body: cleanNullable(input.body),
      actorUserId: cleanNullable(input.actorUserId),
      sourceId: cleanNullable(input.sourceId),
    });
  });
}

export async function createBusinessEventActivity(
  input: CreateBusinessEventActivityInput,
  db?: DB,
) {
  const taskItemId = clean(input.taskItemId);
  const sourceId = clean(input.sourceId);
  const title = clean(input.title);

  assertPresent(taskItemId, "Missing taskItemId");
  assertPresent(sourceId, "Missing businessEventLogId");
  assertPresent(title, "Missing activity title");

  return withDbTransaction(db ?? prisma, async (tx) => {
    await assertTaskItemExists(tx, taskItemId);

    const existing = await findTaskItemActivityBySourceRepo(tx, {
      taskItemId,
      sourceType: ActivitySourceType.BUSINESS_EVENT,
      sourceId,
    });

    const metadataJson = normalizeBusinessEventActivityMetadata(input.metadataJson);

    if (existing) {
      const mergedMetadata = mergeBusinessEventActivityMetadata(
        existing.metadataJson,
        metadataJson,
      );

      if (!metadataChanged(existing.metadataJson, mergedMetadata)) {
        return existing;
      }

      return updateTaskItemActivityMetadataRepo(tx, existing.id, mergedMetadata);
    }

    return createBusinessEventActivityRepo(tx, {
      ...input,
      taskItemId,
      sourceId,
      title,
      body: cleanNullable(input.body),
      actorUserId: cleanNullable(input.actorUserId),
      metadataJson,
    });
  });
}

export async function createBusinessEventActivityLoose(
  input: CreateBusinessEventActivityInput,
  db: DB = prisma,
) {
  const taskItemId = clean(input.taskItemId);
  const sourceId = clean(input.sourceId);
  const title = clean(input.title);

  assertPresent(taskItemId, "Missing taskItemId");
  assertPresent(sourceId, "Missing businessEventLogId");
  assertPresent(title, "Missing activity title");

  await assertTaskItemExists(db, taskItemId);

  const existing = await findTaskItemActivityBySourceRepo(db, {
    taskItemId,
    sourceType: ActivitySourceType.BUSINESS_EVENT,
    sourceId,
  });
  const metadataJson = normalizeBusinessEventActivityMetadata(input.metadataJson);

  if (existing) {
    const mergedMetadata = mergeBusinessEventActivityMetadata(
      existing.metadataJson,
      metadataJson,
    );

    if (!metadataChanged(existing.metadataJson, mergedMetadata)) {
      return existing;
    }

    return updateTaskItemActivityMetadataRepo(db, existing.id, mergedMetadata);
  }

  return createBusinessEventActivityRepo(db, {
    ...input,
    taskItemId,
    sourceId,
    title,
    body: cleanNullable(input.body),
    actorUserId: cleanNullable(input.actorUserId),
    metadataJson,
  });
}

export async function addActivityReply(input: AddActivityReplyInput) {
  const activityId = clean(input.activityId);
  const body = clean(input.body);

  assertPresent(activityId, "Missing activityId");
  assertPresent(body, "Vui long nhap noi dung reply.");

  return withDbTransaction(prisma, async (tx) => {
    const activity = await findTaskItemActivityByIdRepo(tx, activityId);
    if (!activity) throw new Error("Activity khong ton tai.");
    assertDiscussionTargetEnabled(activity.metadataJson);

    return addActivityReplyRepo(tx, {
      ...input,
      activityId,
      body,
      actorUserId: cleanNullable(input.actorUserId),
    });
  });
}

export async function listTaskItemActivities(taskItemId: string) {
  const cleanTaskItemId = clean(taskItemId);
  assertPresent(cleanTaskItemId, "Missing taskItemId");

  return listTaskItemActivitiesRepo(prisma, cleanTaskItemId);
}

export async function getTaskItemActivityViewModels(
  taskItemId: string,
  input?: number | { limit?: number; scope?: TaskItemActivityScope },
) {
  const cleanTaskItemId = clean(taskItemId);
  assertPresent(cleanTaskItemId, "Missing taskItemId");

  const items = await listTaskItemActivities(cleanTaskItemId);
  const limit = typeof input === "number" ? input : input?.limit;
  const scope = typeof input === "number" ? undefined : input?.scope;
  const scopedItems = items.filter((item) => activityMatchesScope(item, scope));
  const take = Number(limit);
  const limitedItems = Number.isFinite(take) && take > 0
    ? scopedItems.slice(0, Math.floor(take))
    : scopedItems;

  return limitedItems.map(toTaskItemActivityViewModel);
}

export async function getBusinessTargetActivityViewModels(
  targetType: string,
  targetId: string,
  limit?: number,
  mode: "ALL" | "DISCUSSION" | "HISTORY" = "ALL",
) {
  const cleanTargetType = clean(targetType);
  const cleanTargetId = clean(targetId);
  assertPresent(cleanTargetType, "Missing targetType");
  assertPresent(cleanTargetId, "Missing targetId");

  if (cleanTargetType === "TECHNICAL_ISSUE" && mode === "DISCUSSION") return [];

  const take = Number(limit);
  const limitedTake = Number.isFinite(take) && take > 0
    ? Math.floor(take)
    : undefined;
  const items = await listBusinessTargetActivitiesRepo(prisma, {
    targetType: cleanTargetType,
    targetId: cleanTargetId,
    take: limitedTake,
    sourceType: mode === "DISCUSSION" ? ActivitySourceType.DISCUSSION : undefined,
    excludeSourceType: mode === "HISTORY" ? ActivitySourceType.DISCUSSION : undefined,
  });

  return items.map(toTaskItemActivityViewModel);
}

export async function getBusinessTargetActivityPage(input: {
  targetType: string;
  targetId: string;
  page?: number;
  pageSize?: number;
  mode?: "ALL" | "DISCUSSION" | "HISTORY";
}) {
  const targetType = clean(input.targetType);
  const targetId = clean(input.targetId);
  assertPresent(targetType, "Missing targetType");
  assertPresent(targetId, "Missing targetId");
  const page = Math.max(1, Math.trunc(input.page ?? 1));
  const pageSize = Math.min(50, Math.max(5, Math.trunc(input.pageSize ?? 10)));
  if (targetType === "TECHNICAL_ISSUE" && input.mode === "DISCUSSION") {
    return { items: [], pagination: { page, pageSize, total: 0, totalPages: 1 } };
  }
  const [items, total] = await Promise.all([
    listBusinessTargetActivitiesRepo(prisma, {
      targetType,
      targetId,
      skip: (page - 1) * pageSize,
      take: pageSize,
      sourceType: input.mode === "DISCUSSION" ? ActivitySourceType.DISCUSSION : undefined,
      excludeSourceType: input.mode === "HISTORY" ? ActivitySourceType.DISCUSSION : undefined,
    }),
    countBusinessTargetActivitiesRepo(prisma, {
      targetType,
      targetId,
      sourceType: input.mode === "DISCUSSION" ? ActivitySourceType.DISCUSSION : undefined,
      excludeSourceType: input.mode === "HISTORY" ? ActivitySourceType.DISCUSSION : undefined,
    }),
  ]);
  return {
    items: items.map(toTaskItemActivityViewModel),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}
