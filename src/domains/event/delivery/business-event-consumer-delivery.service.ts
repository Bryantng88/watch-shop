import { getBusinessEventContract } from "@/domains/event/catalog/business-event-catalog";
import { dispatchBusinessEvent } from "@/domains/event/dispatcher/business-event-dispatcher";
import { listBusinessEventConsumers } from "@/domains/event/dispatcher/business-event-consumers.registry";
import {
  markProjectionDeliveryReady,
} from "@/domains/projection/server/projection-delivery.repo";
import { processProjectionDelivery } from "@/domains/projection/server/projection-delivery.service";
import { perfLog, perfNow } from "@/lib/server-perf";
import { prisma, type DB } from "@/server/db/client";
import {
  businessEventConsumerDeliveryContext,
  claimBusinessEventConsumerDeliveries,
  getBusinessEventConsumerDeliverySummary,
  markBusinessEventConsumerDeliveryFailed,
  markBusinessEventConsumerDeliverySucceeded,
  type BusinessEventConsumerDeliveryRow,
  type DurableBusinessEventConsumerKey,
} from "./business-event-consumer-delivery.repo";

const PROJECTION_BARRIER_CONSUMERS = ["coordination", "workflow"] as const;

async function releaseProjectionWhenBarriersComplete(
  db: DB,
  row: BusinessEventConsumerDeliveryRow,
) {
  const knownConsumers = getBusinessEventContract(row.eventKey)?.knownConsumers ?? [];
  const barriers = PROJECTION_BARRIER_CONSUMERS.filter((key) =>
    knownConsumers.includes(key),
  );
  if (!barriers.length) return false;

  const summary = await getBusinessEventConsumerDeliverySummary(db, row.operationKey);
  const statusByConsumer = new Map(
    summary.map((delivery) => [delivery.consumerKey, delivery.status]),
  );
  const complete = barriers.every((key) =>
    ["SUCCEEDED", "SKIPPED"].includes(statusByConsumer.get(key) ?? ""),
  );
  if (!complete) return false;

  await markProjectionDeliveryReady(db, row.operationKey);
  return true;
}

async function processClaimedBusinessEventConsumerDelivery(
  db: DB,
  row: BusinessEventConsumerDeliveryRow,
  processProjection = true,
) {
  const startedAt = perfNow();
  try {
    const consumer = listBusinessEventConsumers().find(
      (candidate) => candidate.key === row.consumerKey,
    );
    if (!consumer) throw new Error(`BUSINESS_EVENT_CONSUMER_NOT_FOUND:${row.consumerKey}`);

    const results = await dispatchBusinessEvent({
      client: db,
      context: businessEventConsumerDeliveryContext(row),
      consumers: [consumer],
    });
    const result = results[row.consumerKey];
    if (!result) throw new Error(`BUSINESS_EVENT_CONSUMER_RESULT_MISSING:${row.consumerKey}`);
    if (!result.ok) throw new Error(result.error ?? `BUSINESS_EVENT_CONSUMER_FAILED:${row.consumerKey}`);

    await markBusinessEventConsumerDeliverySucceeded(db, row.idempotencyKey, {
      skipped: result.skipped,
      result,
    });
    const projectionReleased = await releaseProjectionWhenBarriersComplete(db, row);
    if (projectionReleased && processProjection) await processProjectionDelivery(row.operationKey, { db });
    return {
      ok: true,
      operationKey: row.operationKey,
      consumerKey: row.consumerKey,
      projectionReleased,
    };
  } catch (error) {
    await markBusinessEventConsumerDeliveryFailed(db, row.idempotencyKey, error);
    return {
      ok: false,
      operationKey: row.operationKey,
      consumerKey: row.consumerKey,
      error: error instanceof Error ? error.message : String(error),
    };
  } finally {
    perfLog("business-event-consumer", `${row.eventKey}:${row.consumerKey}:${row.operationKey}`, startedAt);
    if (process.env.MEDIA_PERF_LOG === "1" && row.targetType === "WATCH")
      console.info(`[perf:media-delivery] operation=${row.operationKey} consumer=${row.consumerKey} elapsedMs=${perfNow() - startedAt}`);
  }
}

export async function processBusinessEventConsumerDeliveries(input?: {
  db?: DB;
  operationKey?: string;
  limit?: number;
  concurrency?: number;
  processProjection?: boolean;
  consumerKeys?: DurableBusinessEventConsumerKey[];
}) {
  const db = input?.db ?? prisma;
  const rows = await claimBusinessEventConsumerDeliveries(db, {
    operationKey: input?.operationKey,
    limit: input?.limit ?? 20,
    consumerKeys: input?.consumerKeys,
  });
  const concurrency = Math.max(1, Math.min(8, Math.trunc(input?.concurrency ?? 4)));
  const results: Array<
    Awaited<ReturnType<typeof processClaimedBusinessEventConsumerDelivery>>
  > = [];

  for (let index = 0; index < rows.length; index += concurrency) {
    results.push(
      ...await Promise.all(
        rows.slice(index, index + concurrency).map((row) =>
          processClaimedBusinessEventConsumerDelivery(db, row, input?.processProjection !== false),
        ),
      ),
    );
  }

  return {
    claimed: rows.length,
    succeeded: results.filter((result) => result.ok).length,
    failed: results.filter((result) => !result.ok).length,
    results,
  };
}

export async function processBusinessEventOperation(
  operationKey: string,
  input?: { db?: DB; consumerKeys?: DurableBusinessEventConsumerKey[] },
) {
  const db = input?.db ?? prisma;
  const passes = [];
  for (let pass = 0; pass < 4; pass += 1) {
    const result = await processBusinessEventConsumerDeliveries({
      db,
      operationKey,
      limit: 20,
      concurrency: 4,
      consumerKeys: input?.consumerKeys,
    });
    passes.push(result);
    if (!result.claimed || result.failed) break;
  }
  const projection = await processProjectionDelivery(operationKey, { db });
  return {
    consumers: {
      claimed: passes.reduce((total, pass) => total + pass.claimed, 0),
      succeeded: passes.reduce((total, pass) => total + pass.succeeded, 0),
      failed: passes.reduce((total, pass) => total + pass.failed, 0),
      passes,
    },
    projection,
  };
}

/** Finish all Media handoffs in the chunk before spending its worker slots on external channels. */
export async function processMediaBusinessEventBatch(keys: string[], input?: { db?: DB }) {
  const operations = [...new Set(keys)];
  for (const consumerKeys of [["coordination", "workflow"] as DurableBusinessEventConsumerKey[], undefined]) {
    for (let index = 0; index < operations.length; index += 2) {
      await Promise.allSettled(operations.slice(index, index + 2).map(operationKey =>
        processBusinessEventOperation(operationKey, { ...input, consumerKeys }),
      ));
    }
  }
}
