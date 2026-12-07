"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { randomUUID } from "node:crypto";
import { mediaIntakeBatchId } from "@/domains/watch/shared/media-intake-batch";
import { PERMISSIONS } from "@/constants/permissions";
import { routeWatchesToMedia } from "@/domains/media/pipeline";
import { listSelectedWatchMedia } from "@/domains/media/application";
import { ensureOperationSpace } from "@/domains/coordination/server";
import {
  getWatchMediaWorkspaceContext,
  markWatchMediaAssetAttachedFromQueueItem,
  markWatchMediaAssetAttachedFromWatch,
  saveWatchMediaWorkDraftFromQueueItem,
  saveWatchMediaWorkDraftFromWatch,
} from "@/domains/watch/server";
import { requirePermission } from "@/server/auth/requirePermission";
import { prisma } from "@/server/db/client";
import { getProjectionDeliveryStatus } from "@/domains/projection/server";
import { withdrawWatchFromMedia } from "@/domains/watch/server/media-work/withdraw-watch-media.service";
import { intakeWatchMediaBatch } from "@/domains/watch/server/media-work/watch-media-batch.service";

export async function intakeWatchMediaBatchAction(input: { requestId: string; watchIds: string[] }) {
  const user = await requirePermission(PERMISSIONS.PRODUCT_UPDATE);
  const startedAt = Date.now();
  const result = await intakeWatchMediaBatch({ ...input, actorUserId: user.id, deferConsumers: work => after(work) });
  console.info(`[perf:media-batch] batchId=${result.batchId} accepted=${result.items.filter(item => item.status === "ACCEPTED").length} total=${result.items.length} commitMs=${Date.now() - startedAt}`);
  revalidatePath("/admin/watches");
  revalidatePath("/admin/coordination/media");
  return result;
}

export async function withdrawMediaQueueWatchAction(input: { bindingId: string }) {
  await requirePermission(PERMISSIONS.PRODUCT_UPDATE);
  const binding = await prisma.taskExecution.findUnique({ where: { id: input.bindingId, targetType: "WATCH" }, select: { targetId: true } });
  if (!binding) throw new Error("Không tìm thấy watch trong quy trình media.");
  const watch = await prisma.watch.findUnique({ where: { id: binding.targetId }, select: { productId: true } });
  if (!watch) throw new Error("Không tìm thấy watch.");
  return withdrawWatchFromMediaAction({ productId: watch.productId, bindingId: input.bindingId });
}

export async function withdrawWatchFromMediaAction(input: { productId: string; bindingId: string }) {
  const user = await requirePermission(PERMISSIONS.PRODUCT_UPDATE);
  const result = await withdrawWatchFromMedia({ ...input, actorUserId: user.id, deferConsumers: (work) => after(work) });
  revalidatePath("/admin/coordination/media");
  revalidatePath("/admin/watches");
  revalidatePath(`/admin/watches/${result.productId}`);
  // Let the open editor finish waiting for the read models, then close itself.
  // Revalidating its binding URL here races with that close after retirement.
  return result;
}

export async function loadWatchMediaPoolAction(input: { productId: string }) {
  await requirePermission(PERMISSIONS.PRODUCT_UPDATE);
  return listSelectedWatchMedia({ productId: input.productId });
}

export async function requestWatchPhotoshootAction(input: {
  watchIds: string[];
  note?: string | null;
}) {
  const user = await requirePermission(PERMISSIONS.PRODUCT_UPDATE);

  await ensureOperationSpace(prisma, {
    context: "MEDIA",
  });

  const result = await routeWatchesToMedia(
    {
      watchIds: input.watchIds,
      batchId: input.watchIds.length > 1 ? mediaIntakeBatchId(user.id, randomUUID()) : null,
      actorUserId: user.id,
      reason: input.note ?? null,
      deferConsumers: (work) => after(work),
    },
    prisma,
  );

  revalidatePath("/admin/watches");
  revalidatePath("/admin/coordination/media");

  for (const item of result.items) {
    if (!item.productId) continue;
    revalidatePath(`/admin/watches/${item.productId}`);
    revalidatePath(`/admin/watches/${item.productId}/edit`);
  }

  return result;
}
export async function markWatchMediaAssetAttachedAction(input: {
  bindingId: string;
  taskItemId?: string | null;
  note?: string | null;
}) {
  const user = await requirePermission(PERMISSIONS.PRODUCT_UPDATE);

  const result = await prisma.$transaction((tx) =>
    markWatchMediaAssetAttachedFromQueueItem(
      {
        bindingId: input.bindingId,
        actorUserId: user.id,
        note: input.note ?? null,
        deferConsumers: (work) => after(work),
      },
      tx,
    ),
  );

  revalidatePath("/admin/watches");
  revalidatePath("/admin/coordination/media");
  if (input.taskItemId) revalidatePath(`/admin/task-items/${input.taskItemId}`);
  if ("productId" in result && result.productId) {
    revalidatePath(`/admin/watches/${result.productId}`);
    revalidatePath(`/admin/watches/${result.productId}/edit`);
  }

  return result;
}

export async function markWatchMediaAssetAttachedFromWatchAction(input: {
  productId: string;
  note?: string | null;
  origin?: "WATCH_LIST" | "WATCH_DETAIL";
}) {
  const startedAt = Date.now();
  const user = await requirePermission(PERMISSIONS.PRODUCT_UPDATE);
  const authorizedAt = Date.now();

  const result = await prisma.$transaction((tx) =>
    markWatchMediaAssetAttachedFromWatch(
      {
        productId: input.productId,
        actorUserId: user.id,
        note: input.note ?? null,
        origin: input.origin ?? "WATCH_DETAIL",
        deferConsumers: (work) => after(work),
      },
      tx,
    ),
  );
  console.info(
    `[perf:watch-media-intake-action] auth=${authorizedAt - startedAt}ms domain=${Date.now() - authorizedAt}ms total=${Date.now() - startedAt}ms productId=${input.productId}`,
  );

  revalidatePath("/admin/watches");
  revalidatePath("/admin/coordination/media");
  revalidatePath(`/admin/watches/${input.productId}`);
  revalidatePath(`/admin/watches/${input.productId}/edit`);

  return result;
}

export async function getWatchMediaIntakeStatusAction(input: {
  projectionDeliveryKey: string;
}) {
  await requirePermission(PERMISSIONS.PRODUCT_UPDATE);
  const projectionDeliveryKey = String(input.projectionDeliveryKey ?? "").trim();
  if (!projectionDeliveryKey) return null;

  const delivery = await getProjectionDeliveryStatus(
    prisma,
    projectionDeliveryKey,
  );
  if (!delivery) return null;

  return {
    status: delivery.status,
    attempts: delivery.attempts,
    completedAt: delivery.completedAt?.toISOString() ?? null,
    lastError: delivery.lastError,
    updatedAt: delivery.updatedAt.toISOString(),
  };
}

export async function saveWatchMediaWorkDraftFromWatchAction(input: {
  productId: string;
  bindingId?: string | null;
  parts: {
    profile?: boolean | null;
    content?: boolean | null;
    image?: boolean | null;
    cover?: boolean | null;
  };
  note?: string | null;
}) {
  const user = await requirePermission(PERMISSIONS.PRODUCT_UPDATE);

  const bindingId = String(input.bindingId ?? "").trim();
  const result = bindingId
    ? await saveWatchMediaWorkDraftFromQueueItem(
        {
          bindingId,
          actorUserId: user.id,
          parts: input.parts,
          note: input.note ?? null,
        },
        prisma,
      )
    : await saveWatchMediaWorkDraftFromWatch(
        {
          productId: input.productId,
          actorUserId: user.id,
          parts: input.parts,
          note: input.note ?? null,
        },
        prisma,
      );

  revalidatePath("/admin/watches");
  revalidatePath("/admin/coordination/media");
  revalidatePath(`/admin/watches/${input.productId}`);
  revalidatePath(`/admin/watches/${input.productId}/edit`);

  return result;
}

export async function loadWatchMediaWorkStateAction(input: {productId: string; bindingId?: string | null}) {
  await requirePermission(PERMISSIONS.PRODUCT_UPDATE);
  const context = await getWatchMediaWorkspaceContext(input.productId, prisma, input.bindingId || undefined);
  if (!context) throw new Error("Không tìm thấy trạng thái xử lý media của Watch.");
  return context.parts;
}
