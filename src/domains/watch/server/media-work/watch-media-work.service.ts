import { watchProfileIssues, watchProfileCompletionMessage } from "../../shared/watch-profile-requirements";
import {
  ImageRole,
  TaskExecutionTargetType,
  TaskStatus,
  type Prisma,
} from "@prisma/client";
import { prisma, withDbTransaction, type DB } from "@/server/db/client";
import {
  getQueueItemWorkflowState,
  updateQueueItemWorkflowState,
} from "@/domains/task/server/business-binding-workflow.service";
import { createSystemActivity } from "@/domains/task/server/activity";
import {
  emitWatchMediaAssetAttachedEvent,
  emitWatchMediaReadyForPublishEvent,
  emitWatchMediaRecalledEvent,
  emitWatchPhotoshootCompletedEvent,
  emitWatchPhotoshootRequestedEvent,
  emitWatchPostedEvent,
  type WatchMediaPipelineEventPayloadInput,
} from "@/domains/watch/server/events";
import type { BusinessEventDispatchOptions } from "@/domains/event/server/business-event.service";
import {
  approveWatchReview,
  resetWatchReviewToDraft,
} from "@/domains/watch/server/review";
import { resolveMediaWorkProgressFromMetadata } from "@/domains/task/server/business-binding.service";
import { updateBusinessBindingMetadata } from "@/domains/task/server/business-binding.repo";
import { resolveMediaProgressSource } from "../../shared/media-progress-source";

type WatchPhotoshootRow = {
  id: string;
  productId: string;
  saleStage: unknown;
  audienceSegment?: "MEN" | "WOMEN" | "UNISEX";
  mediaPipelineKey?: "MEN_STANDARD" | "WOMEN_LITE" | "UNISEX_STANDARD";
  watchContent?: {
    titleOverride: string | null;
    summary: string | null;
    hookText: string | null;
    body: string | null;
    bulletSpecs: string[];
    hashTags: string | null;
  } | null;
  product: {
    title: string | null;
    sku: string | null;
    primaryImageUrl: string | null;
    storefrontImageKey?: string | null;
    postContent?: string | null;
    status: unknown;
    productImage: Array<{ id: string }>;
    productContent?: {
      generatedContent: string | null;
      specBullets: string[];
      hashtags: string[];
    } | null;
  };
};

export type RequestWatchPhotoshootResult = {
  requested: number;
  skipped: number;
  missing: number;
  items: Array<{
    watchId: string;
    productId: string;
    status: "REQUESTED" | "SKIPPED";
    reason?: string;
    projectionDeliveryKey?: string | null;
  }>;
};

function clean(value: unknown) {
  return String(value ?? "").trim();
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function numberValue(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function persistedProfileIssues(watch: {
  yearText: unknown; style: unknown; movementType: unknown;
  watchSpecV2: { model: unknown; caseSizeMM: unknown; caseShape: unknown } | null;
  product: { brandId: unknown; postTargets: { postTargetId: string }[] };
}) {
  return watchProfileIssues({
    basic: { brandId: watch.product.brandId, yearText: watch.yearText, style: watch.style, movementType: watch.movementType, postTargetIds: watch.product.postTargets.map(target => target.postTargetId) },
    spec: { model: watch.watchSpecV2?.model, caseSizeMM: watch.watchSpecV2?.caseSizeMM, caseShape: watch.watchSpecV2?.caseShape },
  });
}

function mediaWorkParts(value: unknown) {
  const record = asRecord(value);

  return {
    profile: record.profile === true,
    content: record.content === true,
    image: record.image === true,
    cover: record.cover === true,
  };
}

function mediaWorkCompletedLabel(parts: {
  profile: boolean;
  content: boolean;
  image: boolean;
  cover: boolean;
}) {
  return `${[parts.profile, parts.content, parts.image, parts.cover].filter(Boolean).length}/4`;
}

function uniqueIds(values: string[]) {
  return Array.from(new Set(values.map(clean).filter(Boolean)));
}

function hasGalleryImage(watch: WatchPhotoshootRow) {
  return watch.product.productImage.length > 0;
}

function hasWatchContent(watch: WatchPhotoshootRow) {
  const watchContent = watch.watchContent;
  const productContent = watch.product.productContent;

  return Boolean(
    clean(watchContent?.titleOverride) ||
      clean(watchContent?.summary) ||
      clean(watchContent?.hookText) ||
      clean(watchContent?.body) ||
      clean(watchContent?.hashTags) ||
      (watchContent?.bulletSpecs?.length ?? 0) > 0 ||
      clean(watch.product.postContent) ||
      clean(productContent?.generatedContent) ||
      (productContent?.specBullets?.length ?? 0) > 0 ||
      (productContent?.hashtags?.length ?? 0) > 0,
  );
}

function seedMediaWorkProgressFromWatch(
  watch: WatchPhotoshootRow,
  updatedAt = new Date().toISOString(),
) {
  const parts = {
    profile: false,
    content: hasWatchContent(watch),
    image: hasGalleryImage(watch),
    cover: Boolean(clean(watch.product.storefrontImageKey)),
  };

  return {
    parts,
    completed: mediaWorkCompletedLabel(parts),
    total: 4,
    updatedAt,
    seededFromWatch: true,
  };
}

function mediaWorkProgressPayload(
  value: unknown,
): WatchMediaPipelineEventPayloadInput["mediaWorkProgress"] {
  const progress = asRecord(value);
  const parts = mediaWorkParts(progress.parts);
  const completed = mediaWorkCompletedLabel(parts);

  if (
    ![parts.profile, parts.content, parts.image, parts.cover].some(Boolean) &&
    !clean(progress.updatedAt)
  ) {
    return null;
  }

  return {
    parts,
    completed: clean(progress.completed) || completed,
    total: 4,
    updatedAt: clean(progress.updatedAt) || null,
    seededFromWatch: progress.seededFromWatch === true,
  };
}

function mergeMediaWorkProgressSeed(
  metadata: Record<string, unknown>,
  watch: WatchPhotoshootRow,
  updatedAt = new Date().toISOString(),
) {
  const current = asRecord(metadata.mediaWorkProgress);
  const currentParts = mediaWorkParts(current.parts);
  const seededParts = mediaWorkParts(
    seedMediaWorkProgressFromWatch(watch, updatedAt).parts,
  );
  const parts = {
    profile: currentParts.profile || seededParts.profile,
    content: currentParts.content || seededParts.content,
    image: currentParts.image || seededParts.image,
    cover: currentParts.cover || seededParts.cover,
  };
  const hasProgress = parts.profile || parts.content || parts.image || parts.cover;

  if (!hasProgress && !clean(current.updatedAt)) return metadata;

  return {
    ...metadata,
    mediaWorkProgress: {
      ...current,
      parts,
      completed: mediaWorkCompletedLabel(parts),
      total: 4,
      updatedAt: clean(current.updatedAt) || updatedAt,
      seededFromWatch: true,
    },
  };
}

async function reopenMediaProcessingBindingsForRecall(input: {
  db: DB;
  watchId: string;
  actorUserId?: string | null;
}) {
  const bindings = await input.db.taskExecution.findMany({
    where: {
      targetType: TaskExecutionTargetType.WATCH,
      targetId: input.watchId,
      taskItemId: { not: null },
    },
    select: {
      id: true,
      metadataJson: true,
      taskItem: {
        select: {
          note: true,
        },
      },
    },
  });

  let reopened = 0;

  for (const binding of bindings) {
    if (
      !/workTypeKey:\s*media-processing/i.test(
        String(binding.taskItem?.note ?? ""),
      )
    ) {
      continue;
    }

    const runtime = getQueueItemWorkflowState(binding);
    if (
      runtime?.workflowKey !== "watch-media-processing" ||
      runtime.currentState !== "DONE"
    ) {
      continue;
    }

    await updateQueueItemWorkflowState(input.db, binding.id, "RETURNED", {
      ...(asRecord(runtime.metadata) as Prisma.JsonObject),
      reopenedByEvent: "watch.media.recalled",
      reopenedAt: new Date().toISOString(),
      ...(input.actorUserId ? { reopenedByUserId: input.actorUserId } : {}),
    });
    reopened += 1;
  }

  return reopened;
}

function toWatchEventSnapshot(watch: WatchPhotoshootRow) {
  return {
    id: watch.id,
    productId: watch.productId,
    saleStage: watch.saleStage,
    audienceSegment: watch.audienceSegment ?? null,
    mediaPipelineKey: watch.mediaPipelineKey ?? null,
    product: {
      title: watch.product.title,
      sku: watch.product.sku,
      primaryImageUrl: watch.product.primaryImageUrl,
      status: watch.product.status,
    },
  };
}

async function findActivePhotoshootWatchIds(db: DB, watchIds: string[]) {
  if (!watchIds.length) return new Set<string>();

  const rows = await db.taskExecution.findMany({
    where: {
      targetType: TaskExecutionTargetType.WATCH,
      targetId: { in: watchIds },
      actionType: { not: "CANCELLED" },
      taskItem: {
        status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] },
        note: {
          contains: "workTypeKey: photography",
          mode: "insensitive",
        },
      },
    },
    select: {
      targetId: true,
      metadataJson: true,
    },
  });

  return new Set(
    rows
      .filter((row) => {
        const runtime = getQueueItemWorkflowState(row);
        return runtime?.currentState !== "DONE";
      })
      .map((row) => row.targetId),
  );
}

export async function requestWatchPhotoshoot(
  input: {
    watchIds: string[];
    actorUserId?: string | null;
    note?: string | null;
    deferConsumers?: (work: () => Promise<void>) => void;
  },
  db: DB = prisma,
): Promise<RequestWatchPhotoshootResult> {
  const watchIds = uniqueIds(input.watchIds);
  if (!watchIds.length) {
    return {
      requested: 0,
      skipped: 0,
      missing: 0,
      items: [],
    };
  }

  const watches = await db.watch.findMany({
    where: { id: { in: watchIds } },
    select: {
      id: true,
      productId: true,
      saleStage: true,
      audienceSegment: true,
      mediaPipelineKey: true,
      watchContent: {
        select: {
          titleOverride: true,
          summary: true,
          hookText: true,
          body: true,
          bulletSpecs: true,
          hashTags: true,
        },
      },
      product: {
        select: {
          title: true,
          sku: true,
          primaryImageUrl: true,
          storefrontImageKey: true,
          postContent: true,
          status: true,
          productContent: {
            select: {
              generatedContent: true,
              specBullets: true,
              hashtags: true,
            },
          },
          productImage: {
            where: { role: ImageRole.GALLERY },
            select: { id: true },
            take: 1,
          },
        },
      },
    },
  });
  const watchById = new Map(watches.map((watch) => [watch.id, watch]));
  const activePhotoshootWatchIds = await findActivePhotoshootWatchIds(
    db,
    watchIds,
  );
  const items: RequestWatchPhotoshootResult["items"] = [];

  for (const watchId of watchIds) {
    const watch = watchById.get(watchId);

    if (!watch) {
      items.push({
        watchId,
        productId: "",
        status: "SKIPPED",
        reason: "WATCH_NOT_FOUND",
      });
      continue;
    }

    if (hasGalleryImage(watch)) {
      items.push({
        watchId: watch.id,
        productId: watch.productId,
        status: "SKIPPED",
        reason: "WATCH_ALREADY_HAS_IMAGE",
      });
      continue;
    }

    if (activePhotoshootWatchIds.has(watch.id)) {
      items.push({
        watchId: watch.id,
        productId: watch.productId,
        status: "SKIPPED",
        reason: "WATCH_ALREADY_IN_ACTIVE_PHOTOSHOOT",
      });
      continue;
    }

    const event = await emitWatchPhotoshootRequestedEvent(
      db,
      {
        watch: toWatchEventSnapshot(watch),
        actorUserId: input.actorUserId ?? null,
        sourceId: `photoshoot:${watch.id}:${new Date().toISOString()}`,
        note: input.note ?? null,
      },
      {
        deferConsumers: input.deferConsumers,
      },
    );

    items.push({
      watchId: watch.id,
      productId: watch.productId,
      status: "REQUESTED",
      projectionDeliveryKey: event.projectionDeliveryKey,
    });
  }

  return {
    requested: items.filter((item) => item.status === "REQUESTED").length,
    skipped: items.filter((item) => item.status === "SKIPPED").length,
    missing: items.filter((item) => item.reason === "WATCH_NOT_FOUND").length,
    items,
  };
}

export async function completeWatchPhotoshootFromQueueItem(
  input: {
    bindingId: string;
    actorUserId?: string | null;
    note?: string | null;
    deferConsumers?: BusinessEventDispatchOptions["deferConsumers"];
  },
  db: DB = prisma,
) {
  const bindingId = clean(input.bindingId);
  if (!bindingId)
    return { ok: false, skipped: true, reason: "MISSING_BINDING_ID" };

  const binding = await db.taskExecution.findUnique({
    where: { id: bindingId, actionType: { not: "CANCELLED" } },
    select: {
      id: true,
      targetType: true,
      targetId: true,
      taskItem: {
        select: {
          id: true,
          note: true,
        },
      },
    },
  });

  if (!binding)
    return { ok: false, skipped: true, reason: "BINDING_NOT_FOUND" };
  if (!binding.taskItem)
    return { ok: false, skipped: true, reason: "TASK_ITEM_NOT_FOUND" };
  if (binding.targetType !== TaskExecutionTargetType.WATCH) {
    return { ok: true, skipped: true, reason: "NOT_WATCH_BINDING" };
  }
  if (
    !/workTypeKey:\s*photography/i.test(String(binding.taskItem?.note ?? ""))
  ) {
    return { ok: true, skipped: true, reason: "NOT_PHOTOSHOOT_WORKSPACE" };
  }

  const watch = await db.watch.findUnique({
    where: { id: binding.targetId },
    select: {
      id: true,
      productId: true,
      saleStage: true,
      audienceSegment: true,
      mediaPipelineKey: true,
      watchContent: {
        select: {
          titleOverride: true,
          summary: true,
          hookText: true,
          body: true,
          bulletSpecs: true,
          hashTags: true,
        },
      },
      product: {
        select: {
          title: true,
          sku: true,
          primaryImageUrl: true,
          storefrontImageKey: true,
          postContent: true,
          status: true,
          productContent: {
            select: {
              generatedContent: true,
              specBullets: true,
              hashtags: true,
            },
          },
          productImage: {
            where: { role: ImageRole.GALLERY },
            select: { id: true },
            take: 1,
          },
        },
      },
    },
  });

  if (!watch) return { ok: false, skipped: true, reason: "WATCH_NOT_FOUND" };

  const completedBinding = await db.taskExecution.findUnique({
    where: { id: binding.id },
    select: { metadataJson: true },
  });
  const completedBindingMetadata = asRecord(completedBinding?.metadataJson);
  if (clean(completedBindingMetadata.reshootNote)) {
    await updateBusinessBindingMetadata(db, binding.id, {
      ...completedBindingMetadata,
      reshootNote: null,
      reshootCompletedAt: new Date().toISOString(),
    });
  }

  const event = await emitWatchPhotoshootCompletedEvent(
    db,
    {
      watch: toWatchEventSnapshot(watch),
      actorUserId: input.actorUserId ?? null,
      sourceId: `photoshoot-completed:${binding.id}`,
      note: input.note ?? null,
    },
    { deferConsumers: input.deferConsumers },
  );

  return {
    ok: true,
    skipped: false,
    event,
    watchId: watch.id,
    productId: watch.productId,
  };
}

export async function markWatchMediaAssetAttachedFromQueueItem(
  input: {
    bindingId: string;
    actorUserId?: string | null;
    note?: string | null;
    deferConsumers?: BusinessEventDispatchOptions["deferConsumers"];
  },
  db: DB = prisma,
) {
  const bindingId = clean(input.bindingId);
  if (!bindingId)
    return { ok: false, skipped: true, reason: "MISSING_BINDING_ID" };

  const binding = await db.taskExecution.findUnique({
    where: { id: bindingId, actionType: { not: "CANCELLED" } },
    select: {
      id: true,
      targetType: true,
      targetId: true,
      metadataJson: true,
      taskItem: {
        select: {
          id: true,
          note: true,
        },
      },
    },
  });

  if (!binding)
    return { ok: false, skipped: true, reason: "BINDING_NOT_FOUND" };
  if (!binding.taskItem)
    return { ok: false, skipped: true, reason: "TASK_ITEM_NOT_FOUND" };
  if (binding.targetType !== TaskExecutionTargetType.WATCH) {
    return { ok: true, skipped: true, reason: "NOT_WATCH_BINDING" };
  }
  if (
    !/workTypeKey:\s*media-processing/i.test(
      String(binding.taskItem?.note ?? ""),
    )
  ) {
    return {
      ok: true,
      skipped: true,
      reason: "NOT_MEDIA_PROCESSING_WORKSPACE",
    };
  }

  const watch = await db.watch.findUnique({
    where: { id: binding.targetId },
    select: {
      id: true,
      productId: true,
      saleStage: true,
      watchContent: {
        select: {
          titleOverride: true,
          summary: true,
          hookText: true,
          body: true,
          bulletSpecs: true,
          hashTags: true,
        },
      },
      product: {
        select: {
          title: true,
          sku: true,
          primaryImageUrl: true,
          storefrontImageKey: true,
          postContent: true,
          status: true,
          productContent: {
            select: {
              generatedContent: true,
              specBullets: true,
              hashtags: true,
            },
          },
          productImage: {
            where: { role: ImageRole.GALLERY },
            select: { id: true },
          },
        },
      },
    },
  });

  if (!watch) return { ok: false, skipped: true, reason: "WATCH_NOT_FOUND" };

  const metadata = asRecord(binding.metadataJson);
  const runtime = getQueueItemWorkflowState(binding);
  const runtimeMetadata = asRecord(runtime?.metadata);
  const wasAttached = Boolean(clean(metadata.mediaAssetAttachedAt));
  const attachedAt = new Date().toISOString();
  const metadataWithProgress = mergeMediaWorkProgressSeed(
    metadata,
    watch,
    attachedAt,
  );
  const seededProgress = mediaWorkProgressPayload(
    metadataWithProgress.mediaWorkProgress,
  );
  const revision =
    Math.max(
      numberValue(metadata.mediaAssetRevision),
      numberValue(runtimeMetadata.mediaAssetRevision),
    ) + 1;
  await updateBusinessBindingMetadata(db, binding.id, {
    ...metadataWithProgress,
    mediaAssetAttachedAt: attachedAt,
    mediaAssetAttachedByUserId: input.actorUserId ?? null,
    mediaAssetRevision: revision,
    mediaAssetLastAction: wasAttached ? "UPDATE" : "ATTACH",
  });

  if (runtime && runtime.currentState !== "DONE") {
    await updateQueueItemWorkflowState(db, binding.id, "REVIEW", {
      ...runtimeMetadata,
      mediaAssetAttachedAt: attachedAt,
      mediaAssetAttachedByUserId: input.actorUserId ?? null,
      mediaAssetRevision: revision,
      mediaAssetLastAction: wasAttached ? "UPDATE" : "ATTACH",
      ...(seededProgress ? { mediaWorkProgress: seededProgress } : {}),
    } as Prisma.JsonObject);
  }

  await createSystemActivity(
    {
      taskItemId: binding.taskItem.id,
      sourceId: `media-asset-review:${binding.id}:${revision}:${attachedAt}`,
      title: wasAttached
        ? "Media updated and sent to review"
        : "Media attached and sent to review",
      body: clean(input.note) || null,
      actorUserId: input.actorUserId ?? null,
      metadataJson: {
        bindingId: binding.id,
        targetType: binding.targetType,
        targetId: binding.targetId,
        workTypeKey: "media-processing",
        mediaAssetAttachedAt: attachedAt,
        mediaAssetRevision: revision,
        mediaAssetLastAction: wasAttached ? "UPDATE" : "ATTACH",
        ...(seededProgress ? { mediaWorkProgress: seededProgress } : {}),
        workflowState: "REVIEW",
      },
    },
    db,
  );

  const event = await emitWatchMediaAssetAttachedEvent(
    db,
    {
      watch: toWatchEventSnapshot(watch),
      actorUserId: input.actorUserId ?? null,
      sourceId: `media-asset-attached:${binding.id}`,
      note: input.note ?? null,
      mediaSource: "MEDIA_WORKSPACE",
      origin: "MEDIA_WORKSPACE",
      galleryImageCount: watch.product?.productImage?.length ?? 0,
      mediaWorkProgress: seededProgress,
    },
    { deferConsumers: input.deferConsumers },
  );

  return {
    ok: true,
    skipped: false,
    event,
    watchId: watch.id,
    productId: watch.productId,
    attachedAt,
    revision,
  };
}

export async function markWatchMediaAssetAttachedFromWatch(
  input: {
    productId: string;
    actorUserId?: string | null;
    note?: string | null;
    origin?: "WATCH_LIST" | "WATCH_DETAIL";
    deferConsumers?: BusinessEventDispatchOptions["deferConsumers"];
  },
  db: DB = prisma,
) {
  const productId = clean(input.productId);
  if (!productId)
    return { ok: false, skipped: true, reason: "MISSING_PRODUCT_ID" };

  const watch = await db.watch.findUnique({
    where: { productId },
    select: {
      id: true,
      productId: true,
      saleStage: true,
      product: {
        select: {
          title: true,
          sku: true,
          primaryImageUrl: true,
          storefrontImageKey: true,
          status: true,
          productImage: {
            where: { role: ImageRole.GALLERY },
            select: { id: true },
          },
        },
      },
    },
  });

  if (!watch) return { ok: false, skipped: true, reason: "WATCH_NOT_FOUND" };
  const galleryImageCount = watch.product?.productImage?.length ?? 0;
  if (galleryImageCount <= 0) {
    return { ok: false, skipped: true, reason: "NO_GALLERY_IMAGES" };
  }

  const binding = await db.taskExecution.findFirst({
    where: {
      targetType: TaskExecutionTargetType.WATCH,
      targetId: watch.id,
      actionType: { not: "CANCELLED" },
      taskItem: {
        status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] },
        note: {
          contains: "workTypeKey: media-processing",
          mode: "insensitive",
        },
      },
    },
    select: { id: true },
    orderBy: { createdAt: "desc" },
  });

  if (!binding) {
    const attachedAt = new Date().toISOString();
    const seededProgress = seedMediaWorkProgressFromWatch(watch, attachedAt);
    const event = await emitWatchMediaAssetAttachedEvent(
      db,
      {
        watch: toWatchEventSnapshot(watch),
        actorUserId: input.actorUserId ?? null,
        // A watch may legitimately re-enter Media Processing after an older
        // media workflow was completed. Include this intake occurrence in the
        // event identity so the outbox does not deduplicate the reopen against
        // the watch's first gallery intake.
        sourceId: `media-intake:gallery:${watch.id}:${attachedAt}`,
        note: input.note ?? null,
        mediaSource: "GALLERY",
        intakeRoute: "DIRECT_TO_MEDIA_PROCESSING",
        origin: input.origin ?? "WATCH_DETAIL",
        galleryImageCount,
        mediaWorkProgress: seededProgress,
      },
      { deferConsumers: input.deferConsumers },
    );

    return {
      ok: true,
      skipped: false,
      event,
      watchId: watch.id,
      productId: watch.productId,
      attachedAt,
      revision: 1,
    };
  }

  return markWatchMediaAssetAttachedFromQueueItem(
    {
      bindingId: binding.id,
      actorUserId: input.actorUserId ?? null,
      note: input.note ?? null,
      deferConsumers: input.deferConsumers,
    },
    db,
  );
}

export async function saveWatchMediaWorkDraftFromQueueItem(
  input: Parameters<typeof saveMediaProgressLocked>[0], db: DB = prisma,
) {
  return withDbTransaction(db, async tx => {
    await tx.$queryRaw`SELECT id FROM "TaskExecution" WHERE id = ${input.bindingId} FOR UPDATE`;
    return saveMediaProgressLocked(input,tx);
  });
}

async function saveMediaProgressLocked(
  input: {
    bindingId: string;
    actorUserId?: string | null;
    parts: {
      profile?: boolean | null;
      content?: boolean | null;
      image?: boolean | null;
      cover?: boolean | null;
    };
    note?: string | null;
  },
  db: DB = prisma,
) {
  const bindingId = clean(input.bindingId);
  if (!bindingId)
    return { ok: false, skipped: true, reason: "MISSING_BINDING_ID" };

  const binding = await db.taskExecution.findUnique({
    where: { id: bindingId, actionType: { not: "CANCELLED" } },
    select: {
      id: true,
      targetType: true,
      targetId: true,
      metadataJson: true,
      taskItem: {
        select: {
          id: true,
          note: true,
        },
      },
    },
  });

  if (!binding)
    return { ok: false, skipped: true, reason: "BINDING_NOT_FOUND" };
  if (!binding.taskItem)
    return { ok: false, skipped: true, reason: "TASK_ITEM_NOT_FOUND" };
  if (binding.targetType !== TaskExecutionTargetType.WATCH) {
    return { ok: true, skipped: true, reason: "NOT_WATCH_BINDING" };
  }
  if (
    !/workTypeKey:\s*media-processing/i.test(
      String(binding.taskItem?.note ?? ""),
    )
  ) {
    return {
      ok: true,
      skipped: true,
      reason: "NOT_MEDIA_PROCESSING_WORKSPACE",
    };
  }

  const workflow = getQueueItemWorkflowState(binding);
  if (["DONE", "RETURNED"].includes(String(workflow?.currentState))) throw new Error("Cần mở lại xử lý media trước khi lưu tiến độ.");
  if (Object.values(input.parts).some(value => value === true)) {
    const watch=await db.watch.findUnique({where:{id:binding.targetId},include:{watchContent:true,watchSpecV2:true,product:{include:{postTargets:{select:{postTargetId:true}},productImage:{where:{role:ImageRole.GALLERY},take:1}}}}});
    if(!watch)throw new Error("Không tìm thấy watch cần hoàn tất.");
    if (input.parts.profile) {
      if (!watch.product.title.trim()) throw new Error("Cần tên watch trước khi hoàn tất Thông tin/spec.");
      const issues = persistedProfileIssues(watch);
      if (Object.keys(issues).length) throw new Error(watchProfileCompletionMessage(issues));
    }
    if(input.parts.content && ![watch.watchContent?.titleOverride,watch.watchContent?.body,watch.watchContent?.hookText,watch.watchContent?.summary,watch.watchContent?.hashTags,...(watch.watchContent?.bulletSpecs||[])].some(value=>String(value??"").trim()))throw new Error("Chưa có nội dung để hoàn tất Content.");
    if(input.parts.image && !hasGalleryImage(watch))throw new Error("Cần lưu ít nhất một ảnh gallery trước khi hoàn tất Hình ảnh.");
    if(input.parts.cover && !watch.product.storefrontImageKey)throw new Error("Cần xác nhận ảnh Cover trước khi hoàn tất mục này.");
  }
  const metadata = asRecord(binding.metadataJson);
  const currentProgress = asRecord(metadata.mediaWorkProgress);
  const currentParts = mediaWorkParts(currentProgress.parts);
  const nextParts = {
    profile:
      typeof input.parts.profile === "boolean"
        ? input.parts.profile
        : currentParts.profile,
    content:
      typeof input.parts.content === "boolean"
        ? input.parts.content
        : currentParts.content,
    image:
      typeof input.parts.image === "boolean"
        ? input.parts.image
        : currentParts.image,
    cover:
      typeof input.parts.cover === "boolean"
        ? input.parts.cover
        : currentParts.cover,
  };
  const updatedAt = new Date().toISOString();
  const completed = mediaWorkCompletedLabel(nextParts);

  await updateBusinessBindingMetadata(db, binding.id, {
    ...metadata,
    mediaWorkProgress: {
      parts: nextParts,
      completed,
      total: 4,
      updatedAt,
      updatedByUserId: input.actorUserId ?? null,
      note: clean(input.note) || null,
    },
  });

  await createSystemActivity(
    {
      taskItemId: binding.taskItem.id,
      sourceId: `media-work-draft:${binding.id}:${updatedAt}`,
      title: `Media work saved ${completed}`,
      body: clean(input.note) || null,
      actorUserId: input.actorUserId ?? null,
      metadataJson: {
        bindingId: binding.id,
        targetType: binding.targetType,
        targetId: binding.targetId,
        workTypeKey: "media-processing",
        mediaWorkProgress: {
          parts: nextParts,
          completed,
          total: 4,
          updatedAt,
        },
      },
    },
    db,
  );

  return {
    ok: true,
    skipped: false,
    bindingId: binding.id,
    parts: nextParts,
    completed,
    updatedAt,
  };
}

export async function getWatchMediaWorkProgressFromQueueItem(
  bindingIdInput: string,
  db: DB = prisma,
) {
  const bindingId = clean(bindingIdInput);
  if (!bindingId) return null;

  const binding = await db.taskExecution.findUnique({
    where: { id: bindingId, actionType: { not: "CANCELLED" } },
    select: {
      targetType: true,
      metadataJson: true,
    },
  });
  if (!binding || binding.targetType !== TaskExecutionTargetType.WATCH) {
    return null;
  }

  const progress = resolveMediaWorkProgressFromMetadata(
    asRecord(binding.metadataJson),
  );
  return {
    profile: Boolean(progress?.profile),
    content: Boolean(progress?.content),
    image: Boolean(progress?.image),
    cover: Boolean(progress?.cover),
  };
}

export async function getActiveWatchMediaWorkspace(
  productIdInput: string,
  db: DB = prisma,
) {
  const productId = clean(productIdInput);
  if (!productId) return null;

  const watch = await db.watch.findUnique({
    where: { productId },
    select: { id: true },
  });
  if (!watch) return null;

  const binding = await db.taskExecution.findFirst({
    where: {
      targetType: TaskExecutionTargetType.WATCH,
      targetId: watch.id,
      actionType: { not: "CANCELLED" },
      taskItem: {
        status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] },
        note: {
          contains: "workTypeKey: media-processing",
          mode: "insensitive",
        },
      },
    },
    select: { id: true, metadataJson: true },
    orderBy: { createdAt: "desc" },
  });
  if (!binding) return null;

  const runtime = getQueueItemWorkflowState(binding);
  const supportedStates = new Set(["NEW", "REVIEW", "RETURNED", "DONE"]);
  const currentState = clean(runtime?.currentState).toUpperCase();
  const state = supportedStates.has(currentState) ? currentState : "REVIEW";

  if (runtime && state !== currentState) {
    await updateQueueItemWorkflowState(db, binding.id, state, {
      ...asRecord(runtime.metadata),
      normalizedFromLegacyState: currentState,
      normalizedAt: new Date().toISOString(),
    } as Prisma.JsonObject);
  }

  return {
    bindingId: binding.id,
    state,
  };
}

export async function getWatchMediaWorkspaceContext(
  productIdInput: string,
  db: DB = prisma,
  requestedBindingId?: string,
) {
  const productId = clean(productIdInput);
  if (!productId) return null;

  const watch = await db.watch.findUnique({
    where: { productId },
    select: { id: true },
  });
  if (!watch) return null;

  const bindings = await db.taskExecution.findMany({
    where: {
      targetType: TaskExecutionTargetType.WATCH,
      targetId: watch.id,
      actionType: { not: "CANCELLED" },
      taskItemId: { not: null },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      metadataJson: true,
      taskItem: { select: { note: true } },
    },
  });
  const binding = bindings.find((item) =>
    (!requestedBindingId || item.id === requestedBindingId) && (requestedBindingId ? /workTypeKey:\s*(media-processing|publish|photography|photoshoot)/i : /workTypeKey:\s*(media-processing|publish)/i).test(
      String(item.taskItem?.note ?? ""),
    ),
  );
  if (!binding) {
    if (requestedBindingId) {
      const retired = await db.taskExecution.findUnique({
        where: { id: requestedBindingId, targetType: TaskExecutionTargetType.WATCH, targetId: watch.id, actionType: "CANCELLED" },
        select: { taskItem: { select: { note: true } } },
      });
      if (retired && /workTypeKey:\s*(media-processing|publish|photography|photoshoot)\b/i.test(retired.taskItem?.note ?? "")) return null;
    }
    if(requestedBindingId)throw new Error("Liên kết workspace không thuộc đúng watch hoặc không còn hợp lệ.");
    return null;
  }

  const progress = resolveMediaWorkProgressFromMetadata(
    asRecord(binding.metadataJson),
  );
  const runtime = getQueueItemWorkflowState({
    metadataJson: binding.metadataJson,
  });
  const workTypeKey = /workTypeKey:\s*([a-z0-9-]+)/i.exec(
    String(binding.taskItem?.note ?? ""),
  )?.[1]?.toLowerCase() ?? null;
  const progressSource = resolveMediaProgressSource(bindings.map(item => ({
    id: item.id,
    workTypeKey: /workTypeKey:\s*([a-z0-9-]+)/i.exec(String(item.taskItem?.note ?? ""))?.[1]?.toLowerCase() ?? null,
    workflowState: getQueueItemWorkflowState(item)?.currentState ?? null,
    progress: resolveMediaWorkProgressFromMetadata(asRecord(item.metadataJson)) ?? null,
  })), binding.id);
  const savedProgress = progressSource?.progress ?? progress;

  return {
    bindingId: binding.id,
    progressBindingId: progressSource?.bindingId ?? binding.id,
    workTypeKey,
    workflowState: runtime?.currentState ?? null,
    parts: {
      profile: Boolean(savedProgress?.profile),
      content: Boolean(savedProgress?.content),
      image: Boolean(savedProgress?.image),
      cover: Boolean(savedProgress?.cover),
    },
  };
}

export async function saveWatchMediaWorkDraftFromWatch(
  input: {
    productId: string;
    actorUserId?: string | null;
    parts: {
      profile?: boolean | null;
      content?: boolean | null;
      image?: boolean | null;
      cover?: boolean | null;
    };
    note?: string | null;
  },
  db: DB = prisma,
) {
  const productId = clean(input.productId);
  if (!productId)
    return { ok: false, skipped: true, reason: "MISSING_PRODUCT_ID" };

  const watch = await db.watch.findUnique({
    where: { productId },
    select: { id: true },
  });

  if (!watch) return { ok: false, skipped: true, reason: "WATCH_NOT_FOUND" };

  const binding = await db.taskExecution.findFirst({
    where: {
      targetType: TaskExecutionTargetType.WATCH,
      targetId: watch.id,
      actionType: { not: "CANCELLED" },
      taskItem: {
        status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] },
        note: {
          contains: "workTypeKey: media-processing",
          mode: "insensitive",
        },
      },
    },
    select: { id: true, metadataJson: true },
    orderBy: { createdAt: "desc" },
  });

  if (!binding) {
    return {
      ok: true,
      skipped: true,
      reason: "NO_ACTIVE_MEDIA_PROCESSING_ITEM",
    };
  }

  if (["DONE", "RETURNED"].includes(String(getQueueItemWorkflowState(binding)?.currentState))) return {ok:true,skipped:true,reason:"MEDIA_PROCESSING_CLOSED"};
  return saveWatchMediaWorkDraftFromQueueItem(
    {
      bindingId: binding.id,
      actorUserId: input.actorUserId ?? null,
      parts: input.parts,
      note: input.note ?? null,
    },
    db,
  );
}

export async function requestWatchMediaReshootFromQueueItem(
  input: {
    bindingId: string;
    actorUserId?: string | null;
    note?: string | null;
    deferConsumers?: BusinessEventDispatchOptions["deferConsumers"];
  },
  db: DB = prisma,
) {
  const bindingId = clean(input.bindingId);
  if (!bindingId)
    return { ok: false, skipped: true, reason: "MISSING_BINDING_ID" };

  const binding = await db.taskExecution.findUnique({
    where: { id: bindingId, actionType: { not: "CANCELLED" } },
    select: {
      id: true,
      targetType: true,
      targetId: true,
      metadataJson: true,
      taskItem: {
        select: {
          id: true,
          note: true,
        },
      },
    },
  });

  if (!binding)
    return { ok: false, skipped: true, reason: "BINDING_NOT_FOUND" };
  if (!binding.taskItem)
    return { ok: false, skipped: true, reason: "TASK_ITEM_NOT_FOUND" };
  if (binding.targetType !== TaskExecutionTargetType.WATCH) {
    return { ok: true, skipped: true, reason: "NOT_WATCH_BINDING" };
  }
  if (
    !/workTypeKey:\s*media-processing/i.test(
      String(binding.taskItem?.note ?? ""),
    )
  ) {
    return {
      ok: true,
      skipped: true,
      reason: "NOT_MEDIA_PROCESSING_WORKSPACE",
    };
  }

  const watch = await db.watch.findUnique({
    where: { id: binding.targetId },
    select: {
      id: true,
      productId: true,
      saleStage: true,
      product: {
        select: {
          title: true,
          sku: true,
          primaryImageUrl: true,
          storefrontImageKey: true,
          status: true,
          productImage: {
            where: { role: ImageRole.GALLERY },
            select: { id: true },
            take: 1,
          },
        },
      },
    },
  });

  if (!watch) return { ok: false, skipped: true, reason: "WATCH_NOT_FOUND" };

  const metadata = asRecord(binding.metadataJson);
  const currentProgress = asRecord(metadata.mediaWorkProgress);
  const currentParts = mediaWorkParts(currentProgress.parts);
  const updatedAt = new Date().toISOString();
  const nextParts = {
    ...currentParts,
    image: false,
    cover: currentParts.cover,
  };
  const completed = mediaWorkCompletedLabel(nextParts);
  const note = clean(input.note) || "Hình ảnh chưa đạt, yêu cầu chụp lại.";

  await resetWatchReviewToDraft(
    {
      productId: watch.productId,
      targetType: "IMAGE",
      userId: input.actorUserId ?? null,
      deferConsumers: input.deferConsumers,
    },
    db,
  );

  await updateBusinessBindingMetadata(db, binding.id, {
    ...metadata,
    mediaWorkProgress: {
      ...currentProgress,
      parts: nextParts,
      completed,
      total: 4,
      updatedAt,
      updatedByUserId: input.actorUserId ?? null,
      note,
    },
  });

  await createSystemActivity(
    {
      taskItemId: binding.taskItem.id,
      sourceId: `media-reshoot-requested:${binding.id}:${updatedAt}`,
      title: "Yêu cầu chụp lại ảnh",
      body: note,
      actorUserId: input.actorUserId ?? null,
      metadataJson: {
        bindingId: binding.id,
        targetType: binding.targetType,
        targetId: binding.targetId,
        workTypeKey: "media-processing",
        workflowState: "RESHOOT_REQUESTED",
        mediaWorkProgress: {
          parts: nextParts,
          completed,
          total: 4,
          updatedAt,
        },
      },
    },
    db,
  );

  const activePhotoshootWatchIds = await findActivePhotoshootWatchIds(db, [
    watch.id,
  ]);
  const photoshootAlreadyActive = activePhotoshootWatchIds.has(watch.id);

  const event = await emitWatchPhotoshootRequestedEvent(
    db,
    {
      watch: toWatchEventSnapshot(watch),
      actorUserId: input.actorUserId ?? null,
      sourceId: `media-reshoot:${binding.id}`,
      note,
    },
    {
      deferConsumers: input.deferConsumers,
    },
  );

  // The coordination consumer seeds `reshootNote` from this event payload.
  // Do not read a newly-created binding here: the durable consumer runs only
  // after this transaction commits.

  return {
    ok: true,
    skipped: false,
    event,
    watchId: watch.id,
    productId: watch.productId,
    parts: nextParts,
    completed,
    updatedAt,
    photoshootAlreadyActive,
  };
}

export async function completeWatchMediaProcessingFromQueueItem(
  input: {
    bindingId: string;
    actorUserId?: string | null;
    note?: string | null;
    deferConsumers?: BusinessEventDispatchOptions["deferConsumers"];
  },
  db: DB = prisma,
) {
  const bindingId = clean(input.bindingId);
  if (!bindingId)
    return { ok: false, skipped: true, reason: "MISSING_BINDING_ID" };

  const binding = await db.taskExecution.findUnique({
    where: { id: bindingId, actionType: { not: "CANCELLED" } },
    select: {
      id: true,
      targetType: true,
      targetId: true,
      metadataJson: true,
      taskItem: {
        select: {
          id: true,
          note: true,
        },
      },
    },
  });

  if (!binding)
    return { ok: false, skipped: true, reason: "BINDING_NOT_FOUND" };
  if (binding.targetType !== TaskExecutionTargetType.WATCH) {
    return { ok: true, skipped: true, reason: "NOT_WATCH_BINDING" };
  }
  const runtime = getQueueItemWorkflowState(binding);
  const runtimeMetadata = asRecord(runtime?.metadata);
  const isMediaProcessingWorkspace = /workTypeKey:\s*media-processing/i.test(
    String(binding.taskItem?.note ?? ""),
  );
  const isPublishRestore = /workTypeKey:\s*publish/i.test(
    String(binding.taskItem?.note ?? ""),
  ) && runtime?.currentState === "READY_TO_POST" &&
    clean(runtimeMetadata.lastManualActionKey) === "restore-publish";
  if (!isMediaProcessingWorkspace && !isPublishRestore) {
    return {
      ok: true,
      skipped: true,
      reason: "NOT_MEDIA_PROCESSING_WORKSPACE",
    };
  }

  if (runtime?.currentState === "RETURNED") {
    return { ok: true, skipped: true, reason: "MEDIA_RETURNED_TO_PHOTOSHOOT" };
  }

  const watch = await db.watch.findUnique({
    where: { id: binding.targetId },
    select: {
      id: true,
      productId: true,
      saleStage: true,
      yearText: true, style: true, movementType: true,
      watchSpecV2: { select: { model: true, caseSizeMM: true, caseShape: true } },
      watchContent: {
        select: {
          titleOverride: true,
          summary: true,
          hookText: true,
          body: true,
          bulletSpecs: true,
          hashTags: true,
        },
      },
      product: {
        select: {
          title: true,
          brandId: true,
          postTargets: { select: { postTargetId: true } },
          sku: true,
          primaryImageUrl: true,
          storefrontImageKey: true,
          postContent: true,
          status: true,
          productContent: {
            select: {
              generatedContent: true,
              specBullets: true,
              hashtags: true,
            },
          },
          productImage: {
            where: { role: ImageRole.GALLERY },
            select: { id: true },
            take: 1,
          },
        },
      },
    },
  });

  if (!watch) return { ok: false, skipped: true, reason: "WATCH_NOT_FOUND" };

  const requiredProgress = mediaWorkParts(
    asRecord(asRecord(binding.metadataJson).mediaWorkProgress).parts,
  );
  if (requiredProgress.profile) {
    const issues = persistedProfileIssues(watch);
    if (Object.keys(issues).length) throw new Error(watchProfileCompletionMessage(issues));
  }
  const missingRequiredParts = [
    !requiredProgress.profile ? "Thông tin/spec" : null,
    !requiredProgress.content || !hasWatchContent(watch) ? "Content" : null,
    !requiredProgress.image || !hasGalleryImage(watch) ? "Hình ảnh" : null,
  ].filter((value): value is string => Boolean(value));
  if (missingRequiredParts.length) {
    throw new Error(
      `Chưa thể chuyển sang Đăng bài. Còn thiếu: ${Array.from(new Set(missingRequiredParts)).join(", ")}. Cover storefront có thể bổ sung tại bước Đăng bài.`,
    );
  }

  await approveWatchReview(
    {
      productId: watch.productId,
      targetType: "CONTENT",
      userId: input.actorUserId ?? null,
      emitBusinessEvent: false,
      deferConsumers: input.deferConsumers,
    },
    db,
  );
  await approveWatchReview(
    {
      productId: watch.productId,
      targetType: "IMAGE",
      userId: input.actorUserId ?? null,
      emitBusinessEvent: false,
      deferConsumers: input.deferConsumers,
    },
    db,
  );

  const readyAt = new Date().toISOString();
  const event = await emitWatchMediaReadyForPublishEvent(
    db,
    {
      watch: toWatchEventSnapshot(watch),
      actorUserId: input.actorUserId ?? null,
      sourceId: `media-ready-for-publish:${binding.id}:${readyAt}`,
      note: input.note ?? null,
    },
    { deferConsumers: input.deferConsumers },
  );

  return {
    ok: true,
    skipped: false,
    event,
    watchId: watch.id,
    productId: watch.productId,
  };
}

export async function recallWatchMediaFromPublishQueueItem(
  input: {
    bindingId: string;
    actorUserId?: string | null;
    note?: string | null;
    deferConsumers?: BusinessEventDispatchOptions["deferConsumers"];
  },
  db: DB = prisma,
) {
  const bindingId = clean(input.bindingId);
  if (!bindingId)
    return { ok: false, skipped: true, reason: "MISSING_BINDING_ID" };

  const binding = await db.taskExecution.findUnique({
    where: { id: bindingId, actionType: { not: "CANCELLED" } },
    select: {
      id: true,
      targetType: true,
      targetId: true,
      taskItem: {
        select: {
          id: true,
          note: true,
        },
      },
    },
  });

  if (!binding)
    return { ok: false, skipped: true, reason: "BINDING_NOT_FOUND" };
  if (!binding.taskItem)
    return { ok: false, skipped: true, reason: "TASK_ITEM_NOT_FOUND" };
  if (binding.targetType !== TaskExecutionTargetType.WATCH) {
    return { ok: true, skipped: true, reason: "NOT_WATCH_BINDING" };
  }
  if (!/workTypeKey:\s*publish/i.test(String(binding.taskItem?.note ?? ""))) {
    return { ok: true, skipped: true, reason: "NOT_PUBLISH_WORKSPACE" };
  }

  const watch = await db.watch.findUnique({
    where: { id: binding.targetId },
    select: {
      id: true,
      productId: true,
      saleStage: true,
      product: {
        select: {
          title: true,
          sku: true,
          primaryImageUrl: true,
          storefrontImageKey: true,
          status: true,
          productImage: {
            where: { role: ImageRole.GALLERY },
            select: { id: true },
            take: 1,
          },
        },
      },
    },
  });

  if (!watch) return { ok: false, skipped: true, reason: "WATCH_NOT_FOUND" };

  await resetWatchReviewToDraft(
    {
      productId: watch.productId,
      targetType: "CONTENT",
      userId: input.actorUserId ?? null,
      deferConsumers: input.deferConsumers,
    },
    db,
  );
  await resetWatchReviewToDraft(
    {
      productId: watch.productId,
      targetType: "IMAGE",
      userId: input.actorUserId ?? null,
      deferConsumers: input.deferConsumers,
    },
    db,
  );
  const reopenedMediaBindings = await reopenMediaProcessingBindingsForRecall({
    db,
    watchId: watch.id,
    actorUserId: input.actorUserId ?? null,
  });

  await createSystemActivity(
    {
      taskItemId: binding.taskItem.id,
      sourceId: `media-recalled:${binding.id}`,
      title: "Media recalled from publish",
      body: clean(input.note) || null,
      actorUserId: input.actorUserId ?? null,
      metadataJson: {
        bindingId: binding.id,
        targetType: binding.targetType,
        targetId: binding.targetId,
        workTypeKey: "publish",
        workflowState: "RECALLED",
        reopenedMediaBindings,
      },
    },
    db,
  );

  const event = await emitWatchMediaRecalledEvent(db, {
    watch: toWatchEventSnapshot(watch),
    actorUserId: input.actorUserId ?? null,
    sourceId: `media-recalled:${binding.id}`,
    note: input.note ?? null,
    deferConsumers: input.deferConsumers,
  });

  return {
    ok: true,
    skipped: false,
    event,
    watchId: watch.id,
    productId: watch.productId,
  };
}

export async function completeWatchPublishFromQueueItem(
  input: {
    bindingId: string;
    actorUserId?: string | null;
    note?: string | null;
    deferConsumers?: BusinessEventDispatchOptions["deferConsumers"];
  },
  db: DB = prisma,
) {
  const bindingId = clean(input.bindingId);
  if (!bindingId)
    return { ok: false, skipped: true, reason: "MISSING_BINDING_ID" };

  const binding = await db.taskExecution.findUnique({
    where: { id: bindingId, actionType: { not: "CANCELLED" } },
    select: {
      id: true,
      targetType: true,
      targetId: true,
      taskItem: { select: { note: true } },
    },
  });

  if (!binding)
    return { ok: false, skipped: true, reason: "BINDING_NOT_FOUND" };
  if (binding.targetType !== TaskExecutionTargetType.WATCH) {
    return { ok: true, skipped: true, reason: "NOT_WATCH_BINDING" };
  }
  if (!/workTypeKey:\s*publish/i.test(String(binding.taskItem?.note ?? ""))) {
    return { ok: true, skipped: true, reason: "NOT_PUBLISH_WORKSPACE" };
  }

  const watch = await db.watch.findUnique({
    where: { id: binding.targetId },
    select: {
      id: true,
      productId: true,
      saleStage: true,
      product: {
        select: {
          title: true,
          sku: true,
          primaryImageUrl: true,
          storefrontImageKey: true,
          status: true,
          productImage: {
            where: { role: ImageRole.GALLERY },
            select: { id: true },
            take: 1,
          },
        },
      },
    },
  });

  if (!watch) return { ok: false, skipped: true, reason: "WATCH_NOT_FOUND" };

  const event = await emitWatchPostedEvent(
    db,
    {
      watch: toWatchEventSnapshot(watch),
      actorUserId: input.actorUserId ?? null,
      sourceId: `publish-posted:${binding.id}`,
      note: input.note ?? "Watch đã được xác nhận đăng bài.",
    },
    { deferConsumers: input.deferConsumers },
  );

  return {
    ok: true,
    skipped: false,
    event,
    watchId: watch.id,
    productId: watch.productId,
  };
}

