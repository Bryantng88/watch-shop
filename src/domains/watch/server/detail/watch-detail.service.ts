import { loadAdminIntakeIdentities } from "@/domains/acquisition/server/admin-watch-identity.query";
import { prisma } from "@/server/db/client";
import { perfStep } from "@/lib/server-perf";
import {
  MediaBindingLifecycle,
  MediaOwnerType,
  MediaRole,
  TaskExecutionActionType,
  TaskExecutionTargetType,
  TaskStatus,
} from "@prisma/client";
import type { WatchServiceProjection } from "../../shared/watch-detail.projection";
import { mapWatchDetail } from "../shared";
import { listSelectedWatchMedia } from "@/domains/media/application";
import {
  getLatestBusinessFeedbackByTargets,
  getWatchReviewFeedbackTargetType,
} from "@/domains/shared/business-feedback/server";
import {
  getAdminEditWatchDetail,
  getAdminWatchMediaEditDetail,
  getAdminWatchDetail,
  getAdminWatchRow,
  getLatestWatchVariantForAdmin,
  getOpenServiceWatches,
  getWatchServiceHistory,
  getWatchServiceProjectionSource,
  getWatchTradeHistory,
} from "./watch-detail.repo";
import { getWatchCostLedgerProjection } from "@/domains/projection/server/watch-cost-ledger.projection";

type ReviewFeedbackTarget = "CONTENT" | "IMAGE";

async function getLatestAcquisitionUnitCost(
  productId: string,
) {
  const item = await prisma.acquisitionItem.findFirst({
    where: {
      productId,
    },
    orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
    select: {
      unitCost: true,
      acquisitionId: true,
      id: true,
    },
  });

  if (!item) return null;

  return {
    id: item.id,
    acquisitionId: item.acquisitionId,
    unitCost: item.unitCost?.toString() ?? null,
  };
}

async function getActiveMediaWorkspaceItem(productId?: string | null) {
  if (!productId) {
    return {
      hasActiveItem: false,
      bindingId: null,
    };
  }

  const watch = await prisma.watch.findUnique({
    where: { productId },
    select: { id: true },
  });
  if (!watch) {
    return {
      hasActiveItem: false,
      bindingId: null,
    };
  }

  const binding = await prisma.taskExecution.findFirst({
    where: {
      targetType: TaskExecutionTargetType.WATCH,
      targetId: watch.id,
      taskItem: {
        status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] },
        note: {
          contains: "workTypeKey: media-processing",
          mode: "insensitive",
        },
      },
    },
    select: {
      id: true,
    },
    orderBy: { createdAt: "desc" },
  });

  return {
    hasActiveItem: Boolean(binding),
    bindingId: binding?.id ?? null,
  };
}

function normalizeReviewFeedbackTarget(
  value?: string | null,
): ReviewFeedbackTarget | null {
  const targetType = String(value ?? "").toUpperCase();
  return targetType === "CONTENT" || targetType === "IMAGE" ? targetType : null;
}

function feedbackKey(targetType: ReviewFeedbackTarget, productId: string) {
  return `${getWatchReviewFeedbackTargetType(targetType)}:${productId}`;
}

async function withComposedReviewNotes<
  T extends {
    productId?: string | null;
    reviewStates?: Array<{
      targetType?: string | null;
      status?: string | null;
      reviewNote?: string | null;
    }> | null;
  },
>(
  row: T,
) {
  if (!row?.productId) return row;

  const productId = row.productId;

  const feedbacks = await getLatestBusinessFeedbackByTargets([
    {
      targetType: getWatchReviewFeedbackTargetType("CONTENT"),
      targetId: productId,
    },
    {
      targetType: getWatchReviewFeedbackTargetType("IMAGE"),
      targetId: productId,
    },
  ]);

  const nextReviewStates = (row.reviewStates ?? []).map((state) => {
    const targetType = normalizeReviewFeedbackTarget(state.targetType);
    const status = String(state.status ?? "DRAFT").toUpperCase();

    if (!targetType) return state;
    if (status !== "REJECTED") return state;

    const feedback = feedbacks.get(feedbackKey(targetType, productId));

    return {
      ...state,
      reviewNote: feedback?.message ?? state.reviewNote ?? null,
    };
  });

  return {
    ...row,
    reviewStates: nextReviewStates,
  };
}

export async function getWatchDetail(productId: string) {
  const row = await getAdminWatchDetail(prisma, productId);

  if (!row) {
    throw new Error("Không tìm thấy watch");
  }

  const detail = mapWatchDetail(await withComposedReviewNotes(row));
  const suffix = (await loadAdminIntakeIdentities(prisma, [productId])).get(productId);
  return { ...detail, adminIdentitySuffix: suffix, adminTitle: [detail.title, suffix].filter(Boolean).join(" · ") };
}

export async function getWatchEditDetail(productId: string) {
  const acquisitionCostPromise = perfStep(
    "watch-edit-detail",
    "acquisitionCost",
    () => getLatestAcquisitionUnitCost(productId),
  );
  const mediaPoolPromise = perfStep("watch-edit-detail", "mediaPool", () =>
    listSelectedWatchMedia({ productId }),
  );
  const mediaWorkspacePromise = perfStep(
    "watch-edit-detail",
    "activeMediaWorkspaceItem",
    () => getActiveMediaWorkspaceItem(productId),
  );
  const row = await perfStep("watch-edit-detail", "watchRow", () =>
    getAdminEditWatchDetail(prisma, productId),
  );

  if (!row) {
    throw new Error("Không tìm thấy watch để edit");
  }

  const [rowWithReviewNotes, acq, poolImages, mediaWorkspace] = await Promise.all([
    perfStep("watch-edit-detail", "reviewNotes", () =>
      withComposedReviewNotes(row),
    ),
    acquisitionCostPromise,
    mediaPoolPromise,
    mediaWorkspacePromise,
  ]);
  const mapped = mapWatchDetail(rowWithReviewNotes);
  const mappedMedia = (mapped as { media?: Record<string, unknown> }).media ?? {};

  return {
    ...mapped,
    adminIdentitySuffix: (await loadAdminIntakeIdentities(prisma, [productId])).get(productId),
    taskSummary: row.taskSummary ?? {
      watchImage: 0,
      watchContent: 0,
      watchReview: 0,
    },
    media: {
      ...mappedMedia,
      poolImages,
    },
    mediaWorkspace,
    acquisition: acq,
    price: {
      ...(mapped.price ?? {}),
      costPrice: mapped.price?.costPrice ?? acq?.unitCost ?? null,
    },
  };
}

export async function getWatchMediaEditDetail(productId: string) {
  const row = await perfStep("watch-media-edit-detail", "watchRow", () =>
    getAdminWatchMediaEditDetail(prisma, productId),
  );

  if (!row) {
    throw new Error("KhÃ´ng tÃ¬m tháº¥y watch Ä‘á»ƒ edit media");
  }

  // ProductImage is the Watch form's write model, while durable ownership of
  // an ingested file lives in Media Core. Recover attached Gallery bindings
  // when the legacy projection is missing so moved images remain editable.
  const existingImageKeys = new Set(
    row.product.productImage.map((image) => image.fileKey),
  );
  const hasGalleryProjection = row.product.productImage.some(
    (image) => String(image.role).toUpperCase() === "GALLERY",
  );
  const recoveredGallery = hasGalleryProjection
    ? []
    : await prisma.mediaBinding.findMany({
        where: {
          ownerType: MediaOwnerType.WATCH,
          ownerId: row.id,
          role: MediaRole.GALLERY,
          lifecycle: MediaBindingLifecycle.ATTACHED,
        },
        include: {
          mediaObject: { select: { storageKey: true } },
        },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      });
  const recoveredProductImages = recoveredGallery
    .filter((binding) => !existingImageKeys.has(binding.mediaObject.storageKey))
    .map((binding) => ({
      id: `media-binding:${binding.id}`,
      fileKey: binding.mediaObject.storageKey,
      role: "GALLERY" as const,
      isForAdmin: true,
      isForStorefront: true,
      sortOrder: binding.sortOrder,
      alt: null,
    }));

  const mapped = mapWatchDetail({
    ...row,
    product: {
      ...row.product,
      productImage: [...row.product.productImage, ...recoveredProductImages],
    },
    stockState: row.stockStage,
    saleState: row.saleStage,
    serviceState: row.serviceStage,
  });
  const mappedMedia = (mapped as { media?: Record<string, unknown> }).media ?? {};

  return {
    ...mapped,
    adminIdentitySuffix: (await loadAdminIntakeIdentities(prisma, [productId])).get(productId),
    taskSummary: {
      watchImage: 0,
      watchContent: 0,
      watchReview: 0,
    },
    media: {
      ...mappedMedia,
      // The growing media pool is secondary modal data. It is loaded by the
      // client after the critical edit shell is usable.
      poolImages: [],
    },
  };
}

export async function getWatchRow(productId: string) {
  return getAdminWatchRow(prisma, productId);
}

export async function getWatchTradeHistoryDetail(productId: string) {
  const [tradeHistory, costLedger] = await Promise.all([
    getWatchTradeHistory(prisma, productId),
    getWatchCostLedgerProjection(prisma, productId),
  ]);

  return {
    ...tradeHistory,
    costLedger: costLedger?.costLedger ?? [],
    serviceFees: costLedger?.serviceFees ?? [],
    shipmentFees: costLedger?.shipmentFees ?? [],
    costSummary: costLedger
      ? {
          currency: costLedger.currency,
          acquisitionAmount: costLedger.acquisitionAmount,
          acquisitionKind: costLedger.acquisitionKind,
          serviceAmount: costLedger.serviceAmount,
          shipmentAmount: costLedger.shipmentAmount,
          otherAmount: costLedger.otherAmount,
          landedCost: costLedger.landedCost,
          sourceUpdatedAt: costLedger.sourceUpdatedAt,
        }
      : null,
  };
}

export async function getWatchServiceHistoryDetail(productId: string) {
  return getWatchServiceHistory(prisma, productId);
}

export async function getWatchServiceProjectionDetail(
  productId: string,
): Promise<WatchServiceProjection> {
  const rows = await getWatchServiceProjectionSource(prisma, productId);
  const serviceRequestIds = rows.map((row) => row.id);
  const bindings = serviceRequestIds.length
    ? await prisma.taskExecution.findMany({
        where: {
          targetType: TaskExecutionTargetType.SERVICE_REQUEST,
          targetId: { in: serviceRequestIds },
          actionType: { not: TaskExecutionActionType.CANCELLED },
          taskItemId: { not: null },
        },
        select: {
          targetId: true,
          taskItemId: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      })
    : [];
  const bindingByServiceRequestId = new Map<string, string>();

  for (const binding of bindings) {
    if (!binding.targetId || !binding.taskItemId) continue;
    if (!bindingByServiceRequestId.has(binding.targetId)) {
      bindingByServiceRequestId.set(binding.targetId, binding.taskItemId);
    }
  }

  const terminalRequestStatuses = new Set(["COMPLETED", "DELIVERED", "CANCELED"]);
  const terminalIssueStatuses = new Set(["DONE", "CANCELED"]);
  const requests = rows.map((row) => {
    const workspaceTaskItemId = bindingByServiceRequestId.get(row.id) ?? null;
    const issues = row.technicalIssue.map((issue) => ({
      id: issue.id,
      summary: issue.summary ?? issue.note ?? "Technical issue",
      status: String(issue.executionStatus),
      isConfirmed: issue.isConfirmed,
      createdAt: issue.createdAt.toISOString(),
      completedAt: issue.completedAt?.toISOString() ?? null,
      handlerName: issue.actionMode === "VENDOR" ? issue.vendorNameSnap || issue.vendor?.name || "Chưa gán NCC" : issue.user?.name || "Nội bộ",
      updatedAt: issue.updatedAt.toISOString(),
    }));

    return {
      id: row.id,
      refNo: row.refNo ?? row.id.slice(0, 8),
      status: String(row.status),
      note: row.notes ?? null,
      vendorName: row.vendor?.name ?? null,
      issueCount: issues.length,
      activeIssueCount: issues.filter((issue) => !terminalIssueStatuses.has(issue.status)).length,
      workspaceTaskItemId,
      workspaceHref: workspaceTaskItemId ? "/admin/coordination/media" : null,
      updatedAt: row.updatedAt.toISOString(),
      issues,
    };
  });

  return {
    requestCount: requests.length,
    activeRequestCount: requests.filter(
      (request) => !terminalRequestStatuses.has(request.status),
    ).length,
    issueCount: requests.reduce((total, request) => total + request.issueCount, 0),
    activeIssueCount: requests.reduce(
      (total, request) => total + request.activeIssueCount,
      0,
    ),
    requests,
  };
}

export async function getLatestWatchVariant(productId: string) {
  return getLatestWatchVariantForAdmin(prisma, productId);
}

export async function getOpenServiceWatchList() {
  return getOpenServiceWatches(prisma);
}
