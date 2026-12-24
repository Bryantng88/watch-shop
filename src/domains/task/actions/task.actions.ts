"use server";
import { queueWorkNotification } from "@/domains/notification/server/work-push.service";
import { workRoute, newShareRecipients } from "@/domains/notification/server/work-push-policy";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { Prisma, TaskExecutionActionType, TaskExecutionTargetType, TaskStatus, TaskPriority, TaskKind } from "@prisma/client";
import { requirePermission } from "@/server/auth/requirePermission";
import { PERMISSIONS } from "@/constants/permissions";
import { prisma, withDbTransaction } from "@/server/db/client";
import { upsertTaskNotification } from "@/domains/notification/notification.repo";
import {
  changeTaskStatus,
  completeTasksByIds,
  createTask,
  findOpenRelatedTasks,
  getTaskDetail,
  getTaskQuickCreateData,
  updateTask,
  quickCreateTaskItem,
  authCanViewAllTasks,
  getAuthUserId,
} from "../server/core/task.service";
import { getTaskWorkPanelData } from "../server/core/task-list.service";
import type {
  CreateTaskInput,
  FindOpenRelatedTasksInput,
  UpdateTaskItemInput,
  UpdateTaskInput,
} from "../server/task.types";
import {
  createTaskItemRepo,
  deleteTaskItemRepo,
  setTaskItemDoneRepo,
  setTaskItemStatusRepo,
  syncTaskStatusFromChecklistRepo,
  updateTaskItemRepo,
  createTaskItemChecklistRepo,
  updateTaskItemChecklistRepo,
  deleteTaskItemChecklistRepo,
  syncTaskItemStatusFromChecklistRepo,
  moveTaskItemRepo,
  buildAccessWhere,

} from "../server/core/task.repo";
import { recordBusinessEvent } from "@/domains/event/server/business-event.service";
import { parseWorkspaceDefinitionSnapshot, resolveWorkspaceCapabilities } from "@/domains/blueprint/shared/workspace-capabilities";
import { setTargetTagsRepo } from "../server/core/task.repo";

import {
  AppTagOwnerType,
  AppTagTargetType,
} from "@prisma/client";
import { addActivityReply, createDiscussionActivity } from "../server/activity";
import {
  applyManualWorkflowAction,
  resolveManualWorkflowAction,
} from "../server/business-binding-workflow.service";
import { processManualWorkspaceWorkflowTransition } from "../server/workspace-workflow-processor";
import {
  runServiceOperationBlueprintAction,
  runServiceOperationManualAction,
  type ServiceOperationActionAdapterResult,
} from "@/domains/service/server/operation/service-operation-action-adapter";
import { runPaymentOperationBlueprintAction } from "@/domains/payment/server/payment-operation-action-adapter";
import { authorizePaymentAccess } from "@/domains/payment/server";
import { runShipmentOperationBlueprintAction } from "@/domains/shipment/server/shipment-operation-action-adapter";
import {
  addManualQueueItem,
  searchManualQueueTargets,
} from "../server/business-binding.service";
import type { BusinessBindingTargetType } from "../server/business-binding.types";
import { isCoreWorkspaceBlueprint } from "../shared/workspace-flow-policy";
import { getProjectionDeliveryStatus } from "@/domains/projection/server";
import { requireWorkspaceTaskItem } from "../server/workspace-task-item";
import { getTaskItemDetailPageRepo } from "../server/core/task-item-detail.repo";

function authActorLabel(auth: unknown) {
  const root = auth && typeof auth === "object" && !Array.isArray(auth)
    ? (auth as Record<string, unknown>)
    : {};
  const user = root.user && typeof root.user === "object" && !Array.isArray(root.user)
    ? (root.user as Record<string, unknown>)
    : {};

  return {
    name: user.name ?? root.name ?? null,
    email: user.email ?? root.email ?? null,
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function collectProjectionDeliveryKeys(value: unknown) {
  const keys = new Set<string>();
  const seen = new Set<object>();
  const visit = (candidate: unknown) => {
    if (!candidate || typeof candidate !== "object") return;
    if (seen.has(candidate)) return;
    seen.add(candidate);
    if (Array.isArray(candidate)) {
      candidate.forEach(visit);
      return;
    }
    const record = candidate as Record<string, unknown>;
    const key = String(record.projectionDeliveryKey ?? "").trim();
    if (key) keys.add(key);
    Object.values(record).forEach(visit);
  };
  visit(value);
  return [...keys];
}

const PAYMENT_OPERATION_BLUEPRINT_ACTION_KEYS = new Set([
  "mark_payment_paid",
  "reconcile_payment",
  "review_payment",
  "mark_payment_exception",
]);
const SHIPMENT_OPERATION_BLUEPRINT_ACTION_KEYS = new Set([
  "dispatch_shipment",
  "mark_shipment_delivered",
  "mark_shipment_returning",
  "receive_shipment_return",
]);

function normalizeTextKey(value: unknown) {
  return String(value ?? "").trim().toLowerCase();
}

function cleanText(value: unknown) {
  return String(value ?? "").trim();
}

function activityContextLabel(targetType: string) {
  if (targetType === TaskExecutionTargetType.TECHNICAL_ISSUE) return "Board TI kỹ thuật";
  if (targetType === TaskExecutionTargetType.WATCH) return "Workspace đồng hồ";
  return "Workspace nghiệp vụ";
}

function manualActionKeyForBlueprintAction(actionKey: string) {
  if (actionKey === "classify_technical_issue") return "confirm-issue";
  if (actionKey === "close_no_issue") return "close-no-issue";
  if (actionKey === "skip_processing") return "skip-work";
  if (actionKey === "start_processing") return "start-work";
  if (actionKey === "complete_processing") return "mark-done";
  if (actionKey === "cancel_processing") return "cancel-work";
  return null;
}

async function resolveActivityTargetTitle(input: {
  targetType: string;
  targetId: string;
  metadata: Record<string, unknown>;
}) {
  const metadataTitle = cleanText(input.metadata.targetTitle) ||
    cleanText(input.metadata.title);

  if (metadataTitle) return metadataTitle;

  if (input.targetType === TaskExecutionTargetType.WATCH && input.targetId) {
    const watch = await prisma.watch.findUnique({
      where: { id: input.targetId },
      select: {
        product: {
          select: {
            title: true,
          },
        },
      },
    });

    return cleanText(watch?.product?.title) || null;
  }

  if (input.targetType === TaskExecutionTargetType.TECHNICAL_ISSUE && input.targetId) {
    const issue = await prisma.technicalIssue.findUnique({
      where: { id: input.targetId },
      select: {
        serviceRequest: {
          select: {
            modelSnapshot: true,
            skuSnapshot: true,
            product: { select: { title: true, sku: true } },
          },
        },
      },
    });

    return cleanText(
      issue?.serviceRequest?.product?.title ??
      issue?.serviceRequest?.modelSnapshot ??
      issue?.serviceRequest?.skuSnapshot ??
      issue?.serviceRequest?.product?.sku,
    ) || null;
  }

  return null;
}

function blueprintIdentityFromNote(note?: string | null) {
  const snapshot = parseWorkspaceDefinitionSnapshot(note);
  const blueprintKey =
    snapshot?.blueprintKey ??
    String(note ?? "").match(/blueprintKey:\s*([^\r\n]+)/i)?.[1]?.trim();
  const blueprintSource =
    snapshot?.blueprintSource ??
    String(note ?? "").match(/blueprintSource:\s*([^\r\n]+)/i)?.[1]?.trim();

  if (!blueprintKey) return null;

  return {
    key: normalizeTextKey(blueprintKey),
    source: String(blueprintSource || "REGISTRY").trim().toUpperCase(),
  };
}

function serviceOperationWorkspaceRoleFromNote(note?: string | null) {
  const snapshot = parseWorkspaceDefinitionSnapshot(note);
  return cleanText(
    snapshot?.operationWorkspaceRole ??
      snapshot?.workspaceRole?.key ??
      String(note ?? "").match(/^serviceOperationWorkspaceRole:\s*([A-Z_]+)\s*$/im)?.[1] ??
      String(note ?? "").match(/^operationWorkspaceRole:\s*([A-Z_]+)\s*$/im)?.[1],
  ).toUpperCase();
}

async function moveServiceOperationDoneBinding(input: {
  bindingId: string;
  actorUserId?: string | null;
}) {
  const binding = await prisma.taskExecution.findUnique({
    where: { id: input.bindingId },
    select: {
      id: true,
      taskId: true,
      taskItemId: true,
      targetType: true,
      targetId: true,
      actionType: true,
    },
  });

  if (!binding || binding.targetType !== TaskExecutionTargetType.TECHNICAL_ISSUE) {
    return null;
  }

  const taskItems = await prisma.taskItem.findMany({
    where: {
      taskId: binding.taskId,
      status: { not: TaskStatus.CANCELLED },
    },
    select: {
      id: true,
      note: true,
    },
  });
  const doneTaskItem = taskItems.find(
    (item) => serviceOperationWorkspaceRoleFromNote(item.note) === "DONE",
  );

  if (!doneTaskItem) return null;

  const existingDoneBinding = await prisma.taskExecution.findFirst({
    where: {
      taskId: binding.taskId,
      taskItemId: doneTaskItem.id,
      targetType: binding.targetType,
      targetId: binding.targetId,
      actionType: { not: TaskExecutionActionType.CANCELLED },
    },
    select: { id: true },
    orderBy: { createdAt: "desc" },
  });
  const keepBindingId = existingDoneBinding?.id ?? binding.id;

  if (existingDoneBinding?.id && existingDoneBinding.id !== binding.id) {
    await prisma.taskExecution.update({
      where: { id: binding.id },
      data: { taskItemId: null },
    });
  } else if (binding.taskItemId !== doneTaskItem.id) {
    await prisma.taskExecution.update({
      where: { id: binding.id },
      data: { taskItemId: doneTaskItem.id },
    });
  }

  await prisma.taskExecution.updateMany({
    where: {
      taskId: binding.taskId,
      targetType: binding.targetType,
      targetId: binding.targetId,
      actionType: { not: TaskExecutionActionType.CANCELLED },
      taskItemId: { not: null },
      id: { not: keepBindingId },
    },
    data: { taskItemId: null },
  });

  return {
    taskItemId: doneTaskItem.id,
    bindingId: keepBindingId,
    moved: binding.taskItemId !== doneTaskItem.id,
  };
}

async function assertWorkspaceCreationAllowed(input: {
  taskId: string;
  title: string;
  note?: string | null;
  allowDuplicateBlueprint?: boolean;
}) {
  const parent = await prisma.task.findUnique({ where: { id: input.taskId }, select: { kind: true } });
  if (!parent || parent.kind === "PERSONAL") throw new Error("Personal work is created independently");
  const existingItems = await prisma.taskItem.findMany({
    where: {
      taskId: input.taskId,
      status: { not: TaskStatus.CANCELLED },
    },
    select: {
      title: true,
      note: true,
      status: true,
    },
  });
  const nextBlueprint = blueprintIdentityFromNote(input.note);
  if (!nextBlueprint) return;

  const duplicateTitle = existingItems.find(
    (item) => normalizeTextKey(item.title) === normalizeTextKey(input.title),
  );

  if (duplicateTitle) {
    throw new Error("Workspace name already exists in this Space.");
  }

  const duplicateBlueprint = existingItems.find((item) => {
    if (item.status === TaskStatus.DONE) return false;
    const current = blueprintIdentityFromNote(item.note);

    return (
      current?.key === nextBlueprint.key &&
      current.source === nextBlueprint.source
    );
  });

  if (duplicateBlueprint) {
    if (isCoreWorkspaceBlueprint(nextBlueprint)) {
      throw new Error(
        "This core Blueprint can only have one active Workspace in this Space.",
      );
    }

    if (input.allowDuplicateBlueprint) return;

    throw new Error(
      "This Blueprint already has an active Workspace in this Space. Confirm duplicate Blueprint creation before trying again.",
    );
  }
}

async function getTaskAuth() {
  return requirePermission("TASK_VIEW");
}

function operationalPermission(targetType?: string | null) {
  const normalized = String(targetType ?? "").trim().toUpperCase();
  if (normalized === TaskExecutionTargetType.PAYMENT) return null;
  if (normalized === TaskExecutionTargetType.SHIPMENT) return PERMISSIONS.SHIPMENT_UPDATE;
  if (normalized === TaskExecutionTargetType.ORDER) return PERMISSIONS.ORDER_UPDATE;
  if (
    normalized === TaskExecutionTargetType.WATCH ||
    normalized === TaskExecutionTargetType.MEDIA_POST
  ) return PERMISSIONS.PRODUCT_UPDATE;
  if (
    normalized === TaskExecutionTargetType.SERVICE_REQUEST ||
    normalized === TaskExecutionTargetType.TECHNICAL_ISSUE
  ) {
    return PERMISSIONS.SERVICE_UPDATE;
  }
  return PERMISSIONS.TASK_MANAGE;
}

async function requireOperationalPermission(targetType?: string | null, targetId?: string | null) {
  if (String(targetType ?? "").trim().toUpperCase() === TaskExecutionTargetType.PAYMENT) {
    const access = await authorizePaymentAccess(String(targetId ?? ""), "UPDATE");
    if (!access.ok) throw new Error("FORBIDDEN");
    return access.user;
  }
  const permission = operationalPermission(targetType);
  if (!permission) throw new Error("FORBIDDEN");
  return requirePermission(permission);
}

async function getActivityAuth(permission: typeof PERMISSIONS.ACTIVITY_READ | typeof PERMISSIONS.ACTIVITY_EDIT) {
  await requirePermission(PERMISSIONS.TASK_VIEW);
  return requirePermission(permission);
}

export async function getTaskQuickCreateDataAction() {
  const auth = await getTaskAuth();
  return getTaskQuickCreateData(prisma, auth);
}

export async function getTaskDetailAction(id: string) {
  const auth = await getTaskAuth();
  const task = await getTaskDetail(prisma, id, auth);
  return { ok: true, task };
}

export async function getTaskWorkPanelAction(id: string) {
  const auth = await getTaskAuth();
  const task = await getTaskWorkPanelData(prisma, { id, auth });
  return { ok: true, task };
}

export async function createTaskAction(input: CreateTaskInput) {
  const auth = await getTaskAuth();

  const result = await createTask(prisma, input, auth);

  revalidatePath("/admin/tasks");
  revalidatePath("/admin/task-items");
  revalidatePath("/admin/coordination/operation");

  return {
    ok: true,
    task: result.task,
    wasExistingPeriodTask: result.wasExistingPeriodTask,
  };
}

export async function updateTaskAction(id: string, input: UpdateTaskInput) {
  const auth = await getTaskAuth();
  const task = await updateTask(prisma, id, input, auth);
  revalidatePath("/admin/tasks");
  revalidatePath(`/admin/tasks/${id}`);
  return { ok: true, task };
}

export async function changeTaskStatusAction(id: string, status: TaskStatus) {
  const auth = await getTaskAuth();
  const task = await changeTaskStatus(prisma, id, status, auth);
  revalidatePath("/admin/tasks");
  revalidatePath(`/admin/tasks/${id}`);
  return { ok: true, task };
}

export async function findOpenRelatedTasksAction(
  input: FindOpenRelatedTasksInput,
) {
  await getTaskAuth();
  const items = await findOpenRelatedTasks(prisma, input);
  return { ok: true, items };
}

export async function completeTasksByIdsAction(ids: string[]) {
  const auth = await getTaskAuth();
  const result = await completeTasksByIds(prisma, ids, auth);
  revalidatePath("/admin/tasks");
  return { ok: true, count: result.count };
}

export async function createTaskItemAction(input: {
  taskId: string;
  title: string;
  note?: string | null;
  assignedToUserId?: string | null;
  priority?: TaskPriority | null;
  dueAt?: string | null;
  tagNames?: string[];
  allowDuplicateBlueprint?: boolean;
}) {
  const auth = await getTaskAuth();

  const cleanTaskId = String(input?.taskId || "").trim();
  const cleanTitle = String(input?.title || "").trim();

  if (!cleanTaskId) throw new Error("Missing taskId");
  if (!cleanTitle) throw new Error("Vui lòng nhập nội dung subtask.");

  await assertWorkspaceCreationAllowed({
    taskId: cleanTaskId,
    title: cleanTitle,
    note: input.note ?? null,
    allowDuplicateBlueprint: input.allowDuplicateBlueprint ?? false,
  });

  const item = await createTaskItemRepo(prisma, {
    taskId: cleanTaskId,
    title: cleanTitle,
    note: input.note ?? null,
    ownerUserId: getAuthUserId(auth),
    assignedToUserId: input.assignedToUserId || null,
    priority: input.priority || "MEDIUM",
    dueAt: input.dueAt || null,
    tagNames: input.tagNames ?? [],
  });

  const task = await prisma.task.findUnique({
    where: { id: item.taskId },
    select: {
      id: true,
      title: true,
      kind: true,
      assignedToUser: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  });

  const creator = auth.userId
    ? await prisma.user.findUnique({
      where: { id: auth.userId },
      select: {
        id: true,
        name: true,
        email: true,
      },
    })
    : null;

  const assignedUser = item.assignedToUserId
    ? await prisma.user.findUnique({
      where: { id: item.assignedToUserId },
      select: {
        id: true,
        name: true,
        email: true,
      },
    })
    : task?.assignedToUser ?? null;

  const taskKindLabel =
    task?.kind === "BUSINESS"
      ? "Kinh doanh"
      : task?.kind === "OPERATION"
        ? "Vận hành"
        : task?.kind === "SERVICE"
          ? "Kỹ thuật / Service"
          : task?.kind === "PERSONAL"
            ? "Cá nhân"
            : task?.kind === "FREE"
              ? "Tự do"
              : "-";

  const tagNames = input.tagNames ?? [];

  await recordBusinessEvent(prisma, {
    eventKey: "task.item.created",
    targetType: "TASK_ITEM",
    targetId: item.id,
    actorUserId: auth.userId,
    payload: {
      taskId: item.taskId,
      taskTitle: task?.title ?? "-",
      taskKind: task?.kind ?? null,
      taskKindLabel,

      taskItemId: item.id,
      taskItemTitle: item.title,

      creatorUserId: auth.userId,
      creatorName: creator?.name || creator?.email || "-",

      assignedToUserId: assignedUser?.id ?? item.assignedToUserId ?? null,
      assignedToName: assignedUser?.name || assignedUser?.email || "-",

      priority: item.priority ?? "MEDIUM",

      dueAt: item.dueAt,
      dueLabel: item.dueAt
        ? new Date(item.dueAt).toLocaleString("vi-VN")
        : "-",

      tagNames,
      tagLabel: tagNames.length ? tagNames.join(", ") : "-",
    },
  });
  revalidatePath("/admin/tasks");
  revalidatePath(`/admin/tasks/${cleanTaskId}`);
  revalidatePath("/admin/task-items");
  revalidatePath("/admin/coordination/operation");
  revalidatePath("/admin/coordination/sales");
  revalidatePath("/admin/coordination/technical");
  revalidatePath("/admin/coordination/general");

  return { ok: true, item };
}
// Backward-compatible alias if old UI still calls createTaskItemAction(taskId, title).
export async function createTaskItemLegacyAction(
  taskId: string,
  title: string,
) {
  return createTaskItemAction({ taskId, title });
}

export async function updateTaskItemAction(
  itemId: string,
  input: UpdateTaskItemInput,
) {
  const mutationAuth = await getTaskAuth();

  const cleanItemId = String(itemId || "").trim();
  if (!cleanItemId) throw new Error("Missing checklist item id");

  const scope = await requireWorkspaceTaskItem(prisma, cleanItemId);
  const item = await updateTaskItemRepo(prisma, cleanItemId, input, getAuthUserId(mutationAuth));

  let tags: Awaited<ReturnType<typeof setTargetTagsRepo>> = [];

  if (Array.isArray(input.tagNames)) {
    tags = await setTargetTagsRepo(prisma, {
      ownerType: AppTagOwnerType.TASK,
      ownerId: scope.taskId,
      targetType: AppTagTargetType.TASK_ITEM,
      targetId: item.id,
      names: input.tagNames,
    });
  }

  await syncTaskStatusFromChecklistRepo(prisma, scope.taskId);

  revalidatePath("/admin/tasks");
  revalidatePath(`/admin/tasks/${item.taskId}`);
  revalidatePath("/admin/task-items");
  revalidatePath("/admin/coordination/operation");

  return {
    ok: true,
    item: {
      ...item,
      tags,
    },
  };
}

function uniqueShareIds(userIds: string[]) {
  return Array.from(
    new Set(userIds.map((id) => String(id ?? "").trim()).filter(Boolean)),
  );
}

function setShareUserIdsInNote(
  note: string | null | undefined,
  lineKey: string,
  userIds: string[],
) {
  const cleanIds = Array.from(
    new Set(userIds.map((id) => String(id ?? "").trim()).filter(Boolean)),
  );
  const escapedKey = lineKey.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const linePattern = new RegExp(`^${escapedKey}:\\s*`, "i");
  const lines = String(note ?? "")
    .split(/\r?\n/)
    .filter((line) => !linePattern.test(line.trim()));

  if (cleanIds.length) {
    lines.push(`${lineKey}: ${cleanIds.join(",")}`);
  }

  return lines.join("\n").trim() || null;
}

export async function updateTaskItemSharingAction(input: {
  taskItemId: string;
  sharedUserIds: string[];
}) {
  const auth = await getTaskAuth();
  const actorUserId = getAuthUserId(auth);
  const canViewAll = authCanViewAllTasks(auth);

  const taskItemId = String(input.taskItemId ?? "").trim();
  if (!taskItemId) throw new Error("Missing taskItemId");

  const requestedIds = uniqueShareIds(input.sharedUserIds ?? []);

  const users = requestedIds.length
    ? await prisma.user.findMany({
      where: { id: { in: requestedIds }, isActive: true },
      select: { id: true },
    })
    : [];
  const validIds = users.map((user) => user.id);

  const item = await prisma.taskItem.findUnique({
    where: { id: taskItemId },
    select: {
      id: true,
      taskId: true,
      note: true,
      userId: true,
      assignedToUserId: true,
      task: {
        select: {
          createdByUserId: true,
          assignedToUserId: true,
          taskItems: {
            select: {
              id: true,
              note: true,
            },
          },
        },
      },
    },
  });

  if (!item) throw new Error("Phiếu xử lý không tồn tại.");
  if (!item.task || !item.taskId) throw new Error("Personal work uses explicit personal shares");
  await requireWorkspaceTaskItem(prisma, item.id);
  if (
    !canViewAll &&
    actorUserId !== item.userId &&
    actorUserId !== item.assignedToUserId &&
    actorUserId !== item.task.createdByUserId &&
    actorUserId !== item.task.assignedToUserId
  ) {
    throw new Error("Bạn không có quyền chia sẻ phiếu xử lý này.");
  }

  await withDbTransaction(prisma, async tx => {
    await tx.$queryRaw`SELECT "id" FROM "TaskItem" WHERE "id"=${item.id} FOR UPDATE`;
    const current = await tx.taskItem.findUniqueOrThrow({where:{id:item.id}});
    const previous = String(current.note ?? "").split(/\r?\n/).find(line=>line.startsWith("sharedUserIds:"))?.slice(14).split(",").map(v=>v.trim()) ?? [];
    await tx.taskItem.update({where:{id:item.id},data:{note:setShareUserIdsInNote(current.note,"sharedUserIds",validIds)}});
    for (const userId of newShareRecipients(previous,validIds,actorUserId || "")) await queueWorkNotification(tx,{
      key:`work:share:${item.id}:${userId}:${crypto.randomUUID()}`,userId,actorId:actorUserId,taskItemId:item.id,kind:"SHARED",title:current.title,route:workRoute(item.id,false)});
  });

  revalidatePath("/admin/coordination/operation");
  revalidatePath(`/admin/task-items/${taskItemId}`);
  revalidatePath("/admin/task-items");

  return { ok: true, sharedUserIds: validIds };
}

export async function changeTaskItemStatusAction(
  itemId: string,
  status: TaskStatus,
) {
  await getTaskAuth();

  const cleanItemId = String(itemId || "").trim();
  if (!cleanItemId) throw new Error("Missing task item id");

  const scope = await requireWorkspaceTaskItem(prisma, cleanItemId);
  const item = await setTaskItemStatusRepo(prisma, {
    itemId: cleanItemId,
    status,
  });
  await syncTaskStatusFromChecklistRepo(prisma, scope.taskId);

  revalidatePath("/admin/tasks");
  revalidatePath(`/admin/tasks/${item.taskId}`);
  revalidatePath("/admin/task-items");
  revalidatePath("/admin/coordination/operation");

  return { ok: true, item };
}

export async function changeTaskItemDoneAction(
  itemId: string,
  isDone: boolean,
) {
  await getTaskAuth();

  const cleanItemId = String(itemId || "").trim();
  if (!cleanItemId) throw new Error("Missing checklist item id");

  const scope = await requireWorkspaceTaskItem(prisma, cleanItemId);
  const item = await setTaskItemDoneRepo(prisma, {
    itemId: cleanItemId,
    isDone,
  });

  await syncTaskStatusFromChecklistRepo(prisma, scope.taskId);

  revalidatePath("/admin/tasks");
  revalidatePath(`/admin/tasks/${item.taskId}`);
  revalidatePath("/admin/task-items");
  revalidatePath("/admin/coordination/operation");

  return { ok: true, item };
}

export async function deleteTaskItemAction(itemId: string) {
  await getTaskAuth();

  const cleanItemId = String(itemId || "").trim();
  if (!cleanItemId) throw new Error("Missing checklist item id");

  await requireWorkspaceTaskItem(prisma, cleanItemId);
  const taskItem = await prisma.taskItem.findUnique({
    where: { id: cleanItemId },
    select: { taskId: true },
  });

  const item = await deleteTaskItemRepo(prisma, cleanItemId);

  if (taskItem?.taskId) {
    await syncTaskStatusFromChecklistRepo(prisma, taskItem.taskId);
    revalidatePath(`/admin/tasks/${taskItem.taskId}`);
  }

  revalidatePath("/admin/tasks");
  revalidatePath("/admin/task-items");

  return { ok: true, item };
}

export async function createTaskItemChecklistAction(input: {
  taskItemId: string;
  title: string;
  note?: string | null;
}) {
  await getTaskAuth();

  const taskItemId = String(input.taskItemId || "").trim();
  const title = String(input.title || "").trim();

  if (!taskItemId) throw new Error("Missing taskItemId");
  if (!title) throw new Error("Vui lòng nhập checklist.");

  await requireWorkspaceTaskItem(prisma, taskItemId);
  const checklist = await createTaskItemChecklistRepo(prisma, {
    taskItemId,
    title,
    note: input.note || null,
  });

  return { ok: true, checklist };
}
export async function changeTaskItemChecklistDoneAction(
  checklistId: string,
  isDone: boolean,
) {
  const auth = await getTaskAuth();

  const cleanId = String(checklistId || "").trim();
  if (!cleanId) throw new Error("Missing checklist id");

  const row = await prisma.taskItemChecklist.findUnique({
    where: { id: cleanId },
    select: { taskItemId: true, taskItem: { select: { taskId: true } } },
  });

  if (!row) throw new Error("Checklist không tồn tại.");

  const scope = await requireWorkspaceTaskItem(prisma, row.taskItemId);
  const checklist = await updateTaskItemChecklistRepo(prisma, cleanId, {
    isDone,
    actorUserId: auth.userId,
  });

  await syncTaskItemStatusFromChecklistRepo(
    prisma,
    row.taskItemId,
    auth.userId,
  );
  await syncTaskStatusFromChecklistRepo(prisma, scope.taskId);

  revalidatePath("/admin/tasks");
  revalidatePath("/admin/task-items");
  revalidatePath(`/admin/tasks/${row.taskItem.taskId}`);

  return { ok: true, checklist };
}


export async function quickCreateTaskItemAction(
  input: {
    kind: TaskKind;
    title: string;

    assignedToUserId?: string | null;
    priority?: TaskPriority;
    dueAt?: string | null;
  },
) {
  const auth = await getTaskAuth();

  const result = await quickCreateTaskItem(
    prisma,
    input,
    auth,
  );

  revalidatePath("/admin/tasks");
  revalidatePath("/admin/task-items");

  return {
    ok: true,
    ...result,
  };
}
export async function updateTaskItemChecklistTitleAction(
  checklistId: string,
  title: string,
) {
  await getTaskAuth();

  const cleanId = String(checklistId || "").trim();
  const cleanTitle = String(title || "").trim();

  if (!cleanId) throw new Error("Missing checklist id");
  if (!cleanTitle) throw new Error("Vui lòng nhập nội dung checklist.");

  const existing = await prisma.taskItemChecklist.findUnique({
    where: { id: cleanId },
    select: { id: true, taskItemId: true },
  });

  if (!existing) {
    return { ok: true, checklist: null, alreadyDeleted: true };
  }

  await requireWorkspaceTaskItem(prisma, existing.taskItemId);
  const checklist = await updateTaskItemChecklistRepo(prisma, cleanId, {
    title: cleanTitle,
  });

  return { ok: true, checklist, alreadyDeleted: false };
}

export async function deleteTaskItemChecklistAction(checklistId: string) {
  await getTaskAuth();

  const cleanId = String(checklistId || "").trim();
  if (!cleanId) throw new Error("Missing checklist id");

  const existing = await prisma.taskItemChecklist.findUnique({
    where: { id: cleanId },
    select: { id: true, taskItemId: true },
  });

  if (!existing) {
    return { ok: true, checklist: null, alreadyDeleted: true };
  }

  await requireWorkspaceTaskItem(prisma, existing.taskItemId);
  const checklist = await deleteTaskItemChecklistRepo(prisma, cleanId);

  return { ok: true, checklist, alreadyDeleted: false };
}

export async function moveTaskItemAction(input: {
  itemId: string;
  toTaskId: string;
}) {
  const auth = await getTaskAuth();

  const itemId = String(input.itemId || "").trim();
  const toTaskId = String(input.toTaskId || "").trim();

  if (!itemId) throw new Error("Missing taskItemId");
  if (!toTaskId) throw new Error("Vui lòng chọn task đích.");

  await requireWorkspaceTaskItem(prisma, itemId);
  const target = await prisma.task.findUnique({ where: { id: toTaskId }, select: { kind: true } });
  if (!target || target.kind === "PERSONAL") throw new Error("Personal work cannot be moved into a parent task");
  const result = await moveTaskItemRepo(prisma, { itemId, toTaskId });

  await Promise.all([
    syncTaskStatusFromChecklistRepo(prisma, result.fromTaskId),
    syncTaskStatusFromChecklistRepo(prisma, result.toTaskId),
  ]);

  await recordBusinessEvent(prisma, {
    eventKey: "task.item.moved",
    targetType: "TASK_ITEM",
    targetId: result.item.id,
    actorUserId: getAuthUserId(auth),
    payload: {
      taskItemId: result.item.id,
      title: result.item.title,
      fromTaskId: result.fromTaskId,
      toTaskId: result.toTaskId,
      message: `Đã move task item: ${result.item.title}`,
    },
  });

  revalidatePath("/admin/tasks");
  revalidatePath(`/admin/tasks/${result.fromTaskId}`);
  revalidatePath(`/admin/tasks/${result.toTaskId}`);

  return { ok: true, ...result };
}

export async function addTaskItemActivityReplyAction(input: {
  activityId: string;
  body: string;
  mentionedUserIds?: string[];
}) {
  const auth = await getActivityAuth(PERMISSIONS.ACTIVITY_EDIT);
  const activityId = String(input.activityId ?? "").trim();
  const body = String(input.body ?? "").trim();

  if (!activityId) throw new Error("Missing activityId");
  if (!body) throw new Error("Vui lòng nhập nội dung trao đổi.");
  const requestedMentionIds = Array.from(new Set((input.mentionedUserIds ?? []).map(cleanText).filter(Boolean)));
  const mentionedUsers = requestedMentionIds.length
    ? await prisma.user.findMany({
        where: { id: { in: requestedMentionIds }, isActive: true },
        select: { id: true, name: true, email: true },
      })
    : [];

  const activity = await prisma.taskItemActivity.findUnique({
    where: { id: activityId },
    select: {
      id: true,
      title: true,
      body: true,
      sourceType: true,
      sourceId: true,
      metadataJson: true,
      taskItemId: true,
      taskItem: {
        select: {
          id: true,
          title: true,
          note: true,
          userId: true,
          assignedToUserId: true,
          status: true,
          taskId: true,
          task: {
            select: {
              id: true,
              title: true,
              periodKey: true,
              kind: true,
              createdByUserId: true,
              assignedToUserId: true,
            },
          },
        },
      },
    },
  });

  if (!activity?.taskItem?.task || activity.taskItem.task.kind === "PERSONAL") throw new Error("Activity không tồn tại.");
  if (asRecord(activity.metadataJson).targetType === "TECHNICAL_ISSUE") {
    throw new Error("Bình luận Kỹ thuật đã ngừng sử dụng. Vui lòng dùng Trao đổi.");
  }
  const workspaceTask = activity.taskItem.task;
  if (!resolveWorkspaceCapabilities({ note: activity.taskItem.note }).discussion) {
    throw new Error("Workspace này không bật trao đổi.");
  }

  const reply = await addActivityReply({
    activityId,
    body,
    actorUserId: getAuthUserId(auth),
    metadataJson: {
      mentionedUserIds: mentionedUsers.map((user) => user.id),
      mentions: mentionedUsers.map((user) => ({ id: user.id, label: user.name || user.email })),
    },
  });

  if (activity?.taskItemId) {
    const actor = authActorLabel(auth);
    const actorName = String(actor.name || actor.email || "System");
    const activityMetadata = asRecord(activity.metadataJson);
    const targetType = cleanText(activityMetadata.targetType);
    const targetId = cleanText(activityMetadata.targetId);
    const targetTitle = await resolveActivityTargetTitle({
      targetType,
      targetId,
      metadata: activityMetadata,
    });
    const watchTitle = targetType === TaskExecutionTargetType.WATCH ||
      targetType === TaskExecutionTargetType.TECHNICAL_ISSUE
      ? targetTitle
      : null;

    await recordBusinessEvent(prisma, {
      eventKey: "task.item.activity.commented",
      targetType: "TASK_ITEM",
      targetId: reply.id,
      actorUserId: getAuthUserId(auth),
      payload: {
        taskItemId: activity.taskItemId,
        targetTaskItemId: activity.taskItemId,
        taskItemTitle: activity.taskItem?.title ?? null,
        taskItemStatus: activity.taskItem?.status ?? null,
        targetType: targetType || null,
        targetId: targetId || null,
        targetTitle,
        watchTitle,
        contextTitle: activityContextLabel(targetType),
        route: "/admin/coordination/operation",
        taskId: activity.taskItem?.taskId ?? null,
        taskTitle: activity.taskItem?.task?.title ?? null,
        periodKey: activity.taskItem?.task?.periodKey ?? null,
        activityId: activity.id,
        activityTitle: activity.title,
        activityBody: activity.body ?? null,
        activitySourceType: activity.sourceType,
        activitySourceId: activity.sourceId ?? null,
        replyId: reply.id,
        replyBody: reply.body,
        mentionedUserIds: mentionedUsers.map((user) => user.id),
        mentionedUsers: mentionedUsers.map((user) => ({ id: user.id, label: user.name || user.email })),
        actorName,
        message: `${actorName} commented on ${activity.taskItem?.title ?? "workspace activity"}: ${reply.body}`,
      },
    });

    await Promise.all(mentionedUsers
      .filter((user) => user.id !== getAuthUserId(auth))
      .map((user) => upsertTaskNotification(prisma, {
        userId: user.id,
        taskId: workspaceTask.id,
        type: "DISCUSSION_MENTION",
        title: `${actorName} đã nhắc đến bạn`,
        message: body,
        priority: "HIGH",
        metadata: {
          route: "/admin/coordination/operation",
          taskItemId: activity.taskItemId,
          activityId: activity.id,
          replyId: reply.id,
        },
      })));
  }

  revalidatePath("/admin/task-items");
  if (activity?.taskItemId) {
    revalidatePath(`/admin/task-items/${activity.taskItemId}`);
  }

  return { ok: true, reply };
}

export async function addTaskItemDiscussionAction(input: {
  taskItemId: string;
  targetType: string;
  targetId: string;
  body: string;
  mentionedUserIds?: string[];
}) {
  const auth = await getActivityAuth(PERMISSIONS.ACTIVITY_EDIT);
  const taskItemId = cleanText(input.taskItemId);
  const targetType = cleanText(input.targetType);
  const targetId = cleanText(input.targetId);
  const body = cleanText(input.body);
  if (targetType.toUpperCase() === "TECHNICAL_ISSUE") {
    throw new Error("Bình luận Kỹ thuật đã ngừng sử dụng. Vui lòng dùng Trao đổi.");
  }

  if (!taskItemId || !targetType || !targetId) throw new Error("Thiếu ngữ cảnh trao đổi.");
  if (!body) throw new Error("Vui lòng nhập nội dung trao đổi.");
  const requestedMentionIds = Array.from(new Set((input.mentionedUserIds ?? []).map(cleanText).filter(Boolean)));
  const mentionedUsers = requestedMentionIds.length
    ? await prisma.user.findMany({
        where: { id: { in: requestedMentionIds }, isActive: true },
        select: { id: true, name: true, email: true },
      })
    : [];

  const taskItem = await prisma.taskItem.findUnique({
    where: { id: taskItemId },
    select: {
      id: true,
      title: true,
      status: true,
      note: true,
      userId: true,
      assignedToUserId: true,
      task: {
        select: {
          id: true,
          title: true,
          periodKey: true,
          kind: true,
          createdByUserId: true,
          assignedToUserId: true,
        },
      },
    },
  });

  if (!taskItem?.task || taskItem.task.kind === "PERSONAL") throw new Error("Workspace không tồn tại.");
  const workspaceTask = taskItem.task;
  if (!resolveWorkspaceCapabilities({ note: taskItem.note }).discussion) {
    throw new Error("Workspace này không bật trao đổi.");
  }

  const activity = await createDiscussionActivity({
    taskItemId,
    title: "Trao đổi nghiệp vụ",
    body,
    actorUserId: getAuthUserId(auth),
    metadataJson: {
      targetType,
      targetId,
      mentionedUserIds: mentionedUsers.map((user) => user.id),
      mentions: mentionedUsers.map((user) => ({ id: user.id, label: user.name || user.email })),
    },
  });

  const actor = authActorLabel(auth);
  const actorName = String(actor.name || actor.email || "System");
  const targetTitle = await resolveActivityTargetTitle({
    targetType,
    targetId,
    metadata: {},
  });
  const watchTitle = targetType === TaskExecutionTargetType.WATCH
    ? targetTitle
    : null;

  await recordBusinessEvent(prisma, {
    eventKey: "task.item.activity.commented",
    targetType: "TASK_ITEM",
    targetId: activity.id,
    actorUserId: getAuthUserId(auth),
    payload: {
      taskItemId,
      targetTaskItemId: taskItemId,
      taskItemTitle: taskItem.title,
      taskItemStatus: taskItem.status,
      targetType,
      targetId,
      targetTitle,
      watchTitle,
      contextTitle: activityContextLabel(targetType),
      route: "/admin/coordination/operation",
      taskId: workspaceTask.id,
      taskTitle: taskItem.task.title,
      periodKey: taskItem.task.periodKey,
      activityId: activity.id,
      activityTitle: activity.title,
      activityBody: activity.body ?? null,
      activitySourceType: activity.sourceType,
      activitySourceId: activity.sourceId ?? null,
      replyId: activity.id,
      replyBody: body,
      actorName,
      mentionedUserIds: mentionedUsers.map((user) => user.id),
      mentionedUsers: mentionedUsers.map((user) => ({ id: user.id, label: user.name || user.email })),
      message: `${actorName} commented on ${taskItem.title}: ${body}`,
    },
  });

  await Promise.all(mentionedUsers
    .filter((user) => user.id !== getAuthUserId(auth))
    .map((user) => upsertTaskNotification(prisma, {
      userId: user.id,
      taskId: workspaceTask.id,
      type: "DISCUSSION_MENTION",
      title: `${actorName} đã nhắc đến bạn`,
      message: body,
      priority: "HIGH",
      metadata: {
        route: "/admin/coordination/operation",
        taskItemId,
        activityId: activity.id,
        targetType,
        targetId,
      },
    })));

  revalidatePath(`/admin/task-items/${taskItemId}`);
  return { ok: true, activityId: activity.id };
}

export async function markTaskItemMentionsReadAction(input: {
  taskItemId: string;
  targetType?: string;
  targetId?: string;
}) {
  const auth = await getActivityAuth(PERMISSIONS.ACTIVITY_READ);
  const userId = getAuthUserId(auth);
  const taskItemId = cleanText(input.taskItemId);
  const targetType = cleanText(input.targetType);
  const targetId = cleanText(input.targetId);
  if (targetType.toUpperCase() === "TECHNICAL_ISSUE") return { ok: true, updated: 0 };
  if (!userId || !taskItemId) return { ok: true, updated: 0 };

  const taskItem = await prisma.taskItem.findUnique({
    where: { id: taskItemId },
    select: { id: true, note: true, userId: true, assignedToUserId: true, task: { select: { id: true, createdByUserId: true, assignedToUserId: true } } },
  });
  if (!taskItem?.task) return { ok: true, updated: 0 };
  const activities = await prisma.taskItemActivity.findMany({
    where: { taskItemId },
    select: { id: true, metadataJson: true, replies: { select: { id: true, metadataJson: true } } },
  });
  let updated = 0;
  const readActivityIds: string[] = [];
  const readReplyIds: string[] = [];
  await prisma.$transaction(async (tx) => {
    for (const activity of activities) {
      const metadata = asRecord(activity.metadataJson);
      if (metadata.targetType === "TECHNICAL_ISSUE") continue;
      if (targetType && targetId && (
        cleanText(metadata.targetType) !== targetType || cleanText(metadata.targetId) !== targetId
      )) continue;
      const mentionedIds = Array.isArray(metadata.mentionedUserIds) ? metadata.mentionedUserIds.map(String) : [];
      const readIds = Array.isArray(metadata.mentionReadByUserIds) ? metadata.mentionReadByUserIds.map(String) : [];
      if (mentionedIds.includes(userId) && !readIds.includes(userId)) {
        await tx.taskItemActivity.update({ where: { id: activity.id }, data: { metadataJson: { ...metadata, mentionReadByUserIds: [...readIds, userId] } } });
        updated += 1;
        readActivityIds.push(activity.id);
      }
      for (const reply of activity.replies) {
        const replyMetadata = asRecord(reply.metadataJson);
        const replyMentionIds = Array.isArray(replyMetadata.mentionedUserIds) ? replyMetadata.mentionedUserIds.map(String) : [];
        const replyReadIds = Array.isArray(replyMetadata.mentionReadByUserIds) ? replyMetadata.mentionReadByUserIds.map(String) : [];
        if (!replyMentionIds.includes(userId) || replyReadIds.includes(userId)) continue;
        await tx.taskItemActivityReply.update({ where: { id: reply.id }, data: { metadataJson: { ...replyMetadata, mentionReadByUserIds: [...replyReadIds, userId] } } });
        updated += 1;
        readReplyIds.push(reply.id);
      }
    }
  });
  if (updated) {
    const mentionNotifications = await prisma.notification.findMany({
      where: { userId, taskId: taskItem.task.id, type: "DISCUSSION_MENTION", isRead: false },
      select: { id: true, metadata: true },
    });
    const notificationIds = mentionNotifications
      .filter((notification) => {
        const metadata = asRecord(notification.metadata);
        return readActivityIds.includes(cleanText(metadata.activityId)) ||
          readReplyIds.includes(cleanText(metadata.replyId));
      })
      .map((notification) => notification.id);
    await prisma.notification.updateMany({
      where: { id: { in: notificationIds } },
      data: { isRead: true, updatedAt: new Date() },
    });
  }
  return { ok: true, updated };
}

export async function applyQueueItemManualTransitionAction(input: {
  bindingId: string;
  actionKey?: string | null;
  toState?: string | null;
  note?: string | null;
}) {
  const auth = await getTaskAuth();
  const bindingId = String(input.bindingId ?? "").trim();
  const actionKey = String(input.actionKey ?? "").trim();
  const toState = String(input.toState ?? "").trim();

  if (!bindingId) throw new Error("Missing bindingId");
  if (!actionKey && !toState) throw new Error("Missing manual workflow action");

  const bindingAccess = await prisma.taskExecution.findUnique({
    where: { id: bindingId },
    select: { targetType: true, targetId: true, taskId: true, taskItemId: true },
  });
  if (!bindingAccess) throw new Error("BINDING_NOT_FOUND");
  if (bindingAccess.taskItemId) await requireWorkspaceTaskItem(prisma, bindingAccess.taskItemId);
  else if (!bindingAccess.taskId) throw new Error("WORKSPACE_SCOPE_REQUIRED");
  await requireOperationalPermission(bindingAccess.targetType, bindingAccess.targetId);

  const actorUserId = getAuthUserId(auth);
  if (!actorUserId) throw new Error("AUTHENTICATED_ACTOR_REQUIRED");
  const actorLabel = auth?.user?.name ?? auth?.name ?? auth?.user?.email ?? auth?.email ?? null;
  const transitionInput = {
    bindingId,
    actionKey,
    toState,
    actorUserId,
    actorLabel,
    note: input.note ?? null,
  };
  const resolvedTransition = await resolveManualWorkflowAction(prisma, transitionInput);

  let serviceActionResult: ServiceOperationActionAdapterResult | null = null;
  if (
    resolvedTransition.applied &&
    resolvedTransition.workflowKey === "service-operation-technical-bench"
  ) {
    serviceActionResult = await runServiceOperationManualAction(prisma, {
      bindingId,
      transition: resolvedTransition,
      actorUserId,
      actorName: actorLabel,
      note: input.note ?? null,
      deferConsumers: (work) => after(work),
    });

    if (!serviceActionResult.ok) {
      throw new Error(serviceActionResult.error ?? "Service Operation action failed");
    }
  }

  const { result, workflowProcessorResult } = await prisma.$transaction(
    async (tx) => {
      if (bindingAccess.targetType === "WATCH") {
        await tx.$queryRaw`SELECT "id" FROM "TaskExecution" WHERE "id" = ${bindingId} FOR UPDATE`;
      }
      let transactionResult = await applyManualWorkflowAction(tx, {
        ...transitionInput,
      });

      if (
        transactionResult.applied &&
        transactionResult.workflowKey === "watch-photography" &&
        transactionResult.toState === "IN_PROGRESS"
      ) {
        const nextResult = await applyManualWorkflowAction(tx, {
          bindingId,
          actionKey: "mark-done",
          actorUserId,
          actorLabel,
          note: input.note ?? null,
        });

        if (nextResult.applied) {
          transactionResult = nextResult;
        }
      }

      const processorResult = await processManualWorkspaceWorkflowTransition(tx, {
        bindingId,
        transition: transactionResult,
        actorUserId,
        actorLabel,
        note: input.note ?? null,
        deferConsumers: (work) => after(work),
      });

      return {
        result: transactionResult,
        workflowProcessorResult: processorResult,
      };
    },
    { maxWait: 10000, timeout: 30000 },
  );
  const serviceDoneMove =
    result.applied &&
    result.workflowKey === "service-operation-technical-bench" &&
    result.toState === "DONE"
      ? await moveServiceOperationDoneBinding({
          bindingId,
          actorUserId,
        })
      : null;

  if (workflowProcessorResult.affectedProductIds.length) {
    revalidatePath("/admin/watches");
    for (const productId of workflowProcessorResult.affectedProductIds) {
      revalidatePath(`/admin/watches/${productId}`);
      revalidatePath(`/admin/watches/${productId}/edit`);
    }
  }

  revalidatePath("/admin/task-items");
  if (result.applied && result.taskItemId) {
    revalidatePath(`/admin/task-items/${result.taskItemId}`);
  }
  if (serviceDoneMove?.taskItemId) {
    revalidatePath(`/admin/task-items/${serviceDoneMove.taskItemId}`);
  }

  return {
    ok: true,
    result,
    mediaProcessingResult: workflowProcessorResult.mediaProcessingResult,
    workflowProcessorResult,
    serviceDoneMove,
    serviceActionResult,
  };
}

export async function addPhotoshootReshootNoteAction(input: {
  bindingId: string;
  note: string;
}) {
  await getTaskAuth();
  const bindingId = String(input.bindingId ?? "").trim();
  const note = String(input.note ?? "").trim();
  if (!bindingId) throw new Error("Missing bindingId");
  if (!note) throw new Error("Vui lòng nhập nội dung note.");

  const binding = await prisma.taskExecution.findUnique({
    where: { id: bindingId },
    select: {
      metadataJson: true,
      taskItemId: true,
      taskItem: { select: { note: true } },
    },
  });
  if (!binding?.taskItemId) throw new Error("Không tìm thấy Photoshoot item.");
  await requireWorkspaceTaskItem(prisma, binding.taskItemId);
  if (!/workTypeKey:\s*photography/i.test(String(binding.taskItem?.note ?? ""))) {
    throw new Error("Item không thuộc Photoshoot Workspace.");
  }

  const metadata = asRecord(binding.metadataJson);
  await prisma.taskExecution.update({
    where: { id: bindingId },
    data: {
      metadataJson: {
        ...metadata,
        reshootNote: note,
        reshootNoteAddedAt: metadata.reshootNoteAddedAt ?? new Date().toISOString(),
        reshootNoteUpdatedAt: new Date().toISOString(),
      },
    },
  });

  revalidatePath(`/admin/task-items/${binding.taskItemId}`);
  return { ok: true };
}

export async function applyQueueItemManualTransitionsAction(input: {
  items: Array<{
    bindingId: string;
    actionKey?: string | null;
    toState?: string | null;
    note?: string | null;
  }>;
}) {
  const items = (input.items ?? [])
    .map((item) => ({
      bindingId: String(item.bindingId ?? "").trim(),
      actionKey: String(item.actionKey ?? "").trim(),
      toState: String(item.toState ?? "").trim(),
      note: item.note ?? null,
    }))
    .filter((item) => item.bindingId && (item.actionKey || item.toState));

  if (!items.length) throw new Error("Missing manual workflow items");

  const results: Array<{
    bindingId: string;
    ok: boolean;
    reason?: string;
    toState?: string | null;
    serviceActionResult?: ServiceOperationActionAdapterResult | null;
    projectionDeliveryKeys?: string[];
    reconciliationMode?: "ASYNC_DELIVERY" | "SOURCE_RELOAD";
  }> = [];

  for (const item of items) {
    try {
      const result = await applyQueueItemManualTransitionAction(item);
      const projectionDeliveryKeys = collectProjectionDeliveryKeys(result);
      results.push({
        bindingId: item.bindingId,
        ok: Boolean(result.result.applied),
        reason: result.result.applied ? undefined : result.result.reason,
        toState: result.result.toState ?? null,
        serviceActionResult: result.serviceActionResult,
        projectionDeliveryKeys,
        reconciliationMode: projectionDeliveryKeys.length
          ? "ASYNC_DELIVERY"
          : "SOURCE_RELOAD",
      });
    } catch (error) {
      results.push({
        bindingId: item.bindingId,
        ok: false,
        reason: error instanceof Error ? error.message : "UNKNOWN_ERROR",
      });
    }
  }

  revalidatePath("/admin/task-items");

  return {
    ok: results.every((result) => result.ok),
    applied: results.filter((result) => result.ok).length,
    failed: results.filter((result) => !result.ok).length,
    results,
  };
}

export async function reloadTaskItemQueueAction(input: { taskItemId: string }) {
  await getTaskAuth();
  const taskItemId = String(input.taskItemId ?? "").trim();
  if (!taskItemId) throw new Error("Missing taskItemId");
  const detail = await getTaskItemDetailPageRepo(prisma, taskItemId);
  if (!detail) throw new Error("TASK_ITEM_NOT_FOUND");
  return { items: detail.queueItems };
}

export async function submitOperationalBlueprintActionAction(input: {
  taskItemId: string;
  actionKey: string;
  targetType?: string | null;
  targetId?: string | null;
  fields?: Record<string, unknown>;
}) {
  const auth = await getTaskAuth();
  const taskItemId = String(input.taskItemId ?? "").trim();
  const actionKey = String(input.actionKey ?? "").trim();
  if (!taskItemId) throw new Error("Missing taskItemId");
  if (!actionKey) throw new Error("Missing Blueprint action");

  const actionTargetType = PAYMENT_OPERATION_BLUEPRINT_ACTION_KEYS.has(actionKey)
    ? TaskExecutionTargetType.PAYMENT
    : SHIPMENT_OPERATION_BLUEPRINT_ACTION_KEYS.has(actionKey)
      ? TaskExecutionTargetType.SHIPMENT
      : input.targetType;
  await requireOperationalPermission(actionTargetType, input.targetId);

  const actorUserId = getAuthUserId(auth);
  if (!actorUserId) throw new Error("AUTHENTICATED_ACTOR_REQUIRED");
  const actorLabel =
    auth?.user?.name ?? auth?.name ?? auth?.user?.email ?? auth?.email ?? null;
  const actionInput = {
    taskItemId,
    actionKey,
    targetType: input.targetType ?? null,
    targetId: input.targetId ?? null,
    fields: input.fields ?? {},
    actorUserId,
    actorName: actorLabel,
    deferConsumers: (work: () => Promise<void>) => after(work),
  };
  const result = PAYMENT_OPERATION_BLUEPRINT_ACTION_KEYS.has(actionKey)
    ? await runPaymentOperationBlueprintAction(prisma, actionInput)
    : SHIPMENT_OPERATION_BLUEPRINT_ACTION_KEYS.has(actionKey)
      ? await runShipmentOperationBlueprintAction(prisma, actionInput)
      : await runServiceOperationBlueprintAction(prisma, actionInput);

  if (!result.ok) {
    throw new Error(result.error ?? "Operational Blueprint action failed");
  }

  const manualActionKey = manualActionKeyForBlueprintAction(actionKey);
  if (manualActionKey && input.targetType && input.targetId) {
    const binding = await prisma.taskExecution.findFirst({
      where: {
        taskItemId,
        targetType: input.targetType as TaskExecutionTargetType,
        targetId: String(input.targetId),
      },
      select: { id: true },
      orderBy: { createdAt: "desc" },
    });

    if (binding?.id) {
      const workflowResult = await prisma.$transaction(async (tx) => {
        const transactionResult = await applyManualWorkflowAction(tx, {
          bindingId: binding.id,
          actionKey: manualActionKey,
          actorUserId,
          actorLabel,
        });

        await processManualWorkspaceWorkflowTransition(tx, {
          bindingId: binding.id,
          transition: transactionResult,
          actorUserId,
          actorLabel,
          deferConsumers: (work) => after(work),
        });

        return transactionResult;
      });

      if (
        workflowResult.applied &&
        workflowResult.workflowKey === "service-operation-technical-bench" &&
        workflowResult.toState === "DONE"
      ) {
        const serviceDoneMove = await moveServiceOperationDoneBinding({
          bindingId: binding.id,
          actorUserId,
        });
        if (serviceDoneMove?.taskItemId) {
          revalidatePath(`/admin/task-items/${serviceDoneMove.taskItemId}`);
        }
      }
    }
  }

  revalidatePath("/admin/task-items");
  revalidatePath(`/admin/task-items/${taskItemId}`);
  if (PAYMENT_OPERATION_BLUEPRINT_ACTION_KEYS.has(actionKey)) {
    revalidatePath("/admin/coordination/payment");
    revalidatePath("/admin/coordination/operation");
  }

  return { ok: true, result };
}

export async function getOperationProjectionDeliveriesAction(input: {
  projectionDeliveryKeys: string[];
}) {
  await getTaskAuth();
  const keys = [...new Set(
    (input.projectionDeliveryKeys ?? [])
      .map((key) => String(key ?? "").trim())
      .filter(Boolean),
  )];

  const rows: Array<{
    projectionDeliveryKey: string;
    delivery: Awaited<ReturnType<typeof getProjectionDeliveryStatus>>;
  }> = [];
  for (let index = 0; index < keys.length; index += 8) {
    rows.push(...await Promise.all(
      keys.slice(index, index + 8).map(async (projectionDeliveryKey) => ({
        projectionDeliveryKey,
        delivery: await getProjectionDeliveryStatus(prisma, projectionDeliveryKey),
      })),
    ));
  }
  return rows;
}

export async function searchManualQueueTargetsAction(input: {
  targetType: string;
  keyword?: string | null;
  limit?: number | null;
}) {
  await getTaskAuth();
  const items = await searchManualQueueTargets(prisma, {
    targetType: String(input.targetType ?? "").trim() as BusinessBindingTargetType,
    keyword: input.keyword ?? null,
    limit: input.limit ?? null,
  });

  return { ok: true, items };
}

export async function addManualQueueItemAction(input: {
  taskItemId: string;
  targetType: string;
  targetId: string;
  intakeNote?: string | null;
}) {
  const auth = await getTaskAuth();
  const taskItemId = String(input.taskItemId ?? "").trim();
  const targetId = String(input.targetId ?? "").trim();
  const targetType = String(input.targetType ?? "").trim();

  if (!taskItemId) throw new Error("Missing taskItemId");
  if (!targetType) throw new Error("Vui lòng chọn loại nghiệp vụ.");
  if (!targetId) throw new Error("Vui lòng chọn nghiệp vụ.");

  const result = await addManualQueueItem(prisma, {
    taskItemId,
    targetType: targetType as BusinessBindingTargetType,
    targetId,
    intakeNote: input.intakeNote ?? null,
    actorUserId: getAuthUserId(auth),
    actor: authActorLabel(auth),
  });

  revalidatePath("/admin/task-items");
  revalidatePath(`/admin/task-items/${taskItemId}`);

  return { ok: true, result };
}
export async function searchTasksForTaskItemMoveAction(input: {
  keyword?: string | null;
  excludeTaskId?: string | null;
  limit?: number | null;
}) {
  const auth = await getTaskAuth();
  const userId = getAuthUserId(auth);
  if (!userId) throw new Error("Không xác định được user hiện tại.");

  const keyword = String(input.keyword ?? "").trim();
  const excludeTaskId = String(input.excludeTaskId ?? "").trim();
  const limit = Math.min(30, Math.max(5, Number(input.limit || 15)));
  const canViewAll = authCanViewAllTasks(auth);

  const where: Prisma.TaskWhereInput = {
    AND: [
      buildAccessWhere(userId, canViewAll),
      excludeTaskId ? { id: { not: excludeTaskId } } : {},
      { status: { not: TaskStatus.CANCELLED } },
      keyword
        ? {
          OR: [
            { id: keyword },
            { title: { contains: keyword, mode: "insensitive" } },
            { description: { contains: keyword, mode: "insensitive" } },
          ],
        }
        : {},
    ],
  };

  const items = await prisma.task.findMany({
    where,
    select: {
      id: true,
      title: true,
      status: true,
      priority: true,
      kind: true,
      dueAt: true,
      assignedToUser: {
        select: { id: true, name: true, email: true },
      },
      _count: {
        select: { taskItems: true },
      },
    },
    orderBy: [
      { status: "asc" },
      { priority: "desc" },
      { updatedAt: "desc" },
    ],
    take: limit,
  });

  return { ok: true, items };
}
