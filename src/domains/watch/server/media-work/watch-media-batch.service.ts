import { routeWatchesToMedia } from "@/domains/media/pipeline";
import { runBusinessEventTransaction } from "@/domains/event/server/business-event-transaction";
import { processMediaBusinessEventBatch } from "@/domains/event/delivery/business-event-consumer-delivery.service";
import { prisma } from "@/server/db/client";
import { ensureOperationSpace } from "@/domains/coordination/server";
import { mediaIntakeBatchId, type MediaIntakeBatchItem } from "../../shared/media-intake-batch";
import { markWatchMediaAssetAttachedFromWatch } from "./watch-media-work.service";

/** A small chunk keeps cancel meaningful and bounds DB load; each watch retains its own transaction/outbox. */
export async function intakeWatchMediaBatch(input: {
  actorUserId: string;
  requestId: string;
  watchIds: string[];
  deferConsumers: (work: () => Promise<void>) => void;
}) {
  const batchId = mediaIntakeBatchId(input.actorUserId, input.requestId);
  if (!Array.isArray(input.watchIds) || !input.watchIds.length || input.watchIds.length > 4
    || input.watchIds.some(id => typeof id !== "string" || !id.trim() || id.length > 160))
    throw new Error("Mỗi lượt nhận từ 1 đến 4 watch.");
  const watchIds = [...new Set(input.watchIds.map(id => id.trim()))];
  await ensureOperationSpace(prisma, { context: "MEDIA" });
  const watches = await prisma.watch.findMany({
    where: { id: { in: watchIds } },
    select: { id: true, productId: true, product: { select: { productImage: { where: { role: "GALLERY" }, take: 1, select: { id: true } } } } },
  });
  const byId = new Map(watches.map(watch => [watch.id, watch]));
  const items: MediaIntakeBatchItem[] = [];
  // Sequential commits avoid overwhelming the connection pool. They do not wait for workers/read models.
  for (const watchId of watchIds) {
    const watch = byId.get(watchId);
    const item: MediaIntakeBatchItem = { watchId, productId: watch?.productId ?? "", stage: watch?.product.productImage.length ? "media-processing" : "photography", status: "SKIPPED" };
    if (!watch) { items.push({ ...item, reason: "WATCH_NOT_FOUND" }); continue; }
    // The chunk's one after-commit runner drains exact accepted keys in two phases below.
    const deferConsumers = () => { /* Scheduled together from the accepted durable keys below. */ };
    try {
      if (item.stage === "media-processing") {
        const result = await runBusinessEventTransaction(async (tx, delivery) => {
          const outcome = await markWatchMediaAssetAttachedFromWatch({ productId: watch.productId, batchId, actorUserId: input.actorUserId, origin: "WATCH_LIST" }, tx);
          if (outcome.event) delivery.track(outcome.event);
          return outcome;
        }, { allowNoEvents: true, deferConsumers });
        items.push(result.skipped ? { ...item, reason: result.reason } : { ...item, status: "ACCEPTED", projectionDeliveryKey: result.event?.projectionDeliveryKey });
      } else {
        const result = await routeWatchesToMedia({ watchIds: [watchId], batchId, actorUserId: input.actorUserId, deferConsumers });
        const outcome = result.items[0];
        items.push(outcome?.status === "REQUESTED" ? { ...item, status: "ACCEPTED", projectionDeliveryKey: outcome.projectionDeliveryKey ?? undefined } : { ...item, reason: outcome?.reason ?? "WATCH_NOT_FOUND" });
      }
    } catch (error) {
      items.push({ ...item, status: "FAILED", reason: error instanceof Error ? error.message : "Không thể đưa watch vào Media." });
    }
  }
  // One after() callback per chunk. The durable worker can recover every committed operation if this process exits.
  input.deferConsumers(async () => {
    await processMediaBusinessEventBatch(items.flatMap(item => item.status === "ACCEPTED" && item.projectionDeliveryKey ? [item.projectionDeliveryKey] : []));
  });
  return { batchId, items };
}
