"use client";

import { getProjectionDeliveryStatusAction, getProjectionDeliveryStatusesAction } from "./projection-delivery.actions";

const DELIVERY_TIMEOUT_MS = 180_000;

export type ProjectionDeliveryCommandResult = {
  event?: { projectionDeliveryKey?: string | null } | null;
};

export async function waitForProjectionDelivery(
  result: ProjectionDeliveryCommandResult,
  options?: {
    cancelled?: () => boolean;
    onStatus?: (status: string) => void;
  },
) {
  const key = String(result.event?.projectionDeliveryKey ?? "").trim();
  if (!key) throw new Error("Thiếu projectionDeliveryKey.");
  const startedAt = Date.now();
  while (Date.now() - startedAt < DELIVERY_TIMEOUT_MS) {
    if (options?.cancelled?.())
      throw new Error("PROJECTION_DELIVERY_POLL_CANCELLED");
    const delivery = await getProjectionDeliveryStatusAction({
      projectionDeliveryKey: key,
    });
    const status = String(delivery?.status ?? "BLOCKED").toUpperCase();
    options?.onStatus?.(status);
    if (status === "SUCCEEDED") return delivery;
    if (status === "DEAD" || status === "FAILED") {
      throw new Error(delivery?.lastError || "Projection delivery thất bại.");
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("Quá thời gian chờ đồng bộ projection (180 giây).");
}

export async function waitForBulkProjectionDeliveries<
  T extends {
    projectionDeliveryKey?: string | null;
  },
>(
  items: T[],
  options?: {
    concurrency?: number;
    cancelled?: () => boolean;
    onSettled?: (input: {
      index: number;
      item: T;
      status: "SUCCEEDED" | "FAILED";
      error?: unknown;
    }) => void;
  },
) {
  const missing = items.filter(
    (item) => !String(item.projectionDeliveryKey ?? "").trim(),
  ).length;
  if (missing)
    throw new Error(
      `${missing}/${items.length} kết quả bulk thiếu projectionDeliveryKey.`,
    );
  const pending = new Set(items.map((_, index) => index));
  const failures: unknown[] = [];
  const startedAt = Date.now();
  function settle(index: number, error?: unknown) {
    pending.delete(index);
    if (error) failures.push(error);
    options?.onSettled?.({ index, item: items[index], status: error ? "FAILED" : "SUCCEEDED", error });
  }
  while (pending.size && Date.now() - startedAt < DELIVERY_TIMEOUT_MS) {
    if (options?.cancelled?.()) throw new Error("PROJECTION_DELIVERY_POLL_CANCELLED");
    const indexes = [...pending];
    for (let offset = 0; offset < indexes.length; offset += 100) {
      if (options?.cancelled?.()) throw new Error("PROJECTION_DELIVERY_POLL_CANCELLED");
      const chunk = indexes.slice(offset, offset + 100);
      const rows = await getProjectionDeliveryStatusesAction({
        projectionDeliveryKeys: chunk.map(index => String(items[index].projectionDeliveryKey)),
      });
      const byKey = new Map(rows.map(row => [row.idempotencyKey, row]));
      for (const index of chunk) {
        const row = byKey.get(String(items[index].projectionDeliveryKey));
        if (row?.status === "SUCCEEDED") settle(index);
        else if (row?.status === "DEAD" || row?.status === "FAILED")
          settle(index, new Error(row.lastError || "Projection delivery thất bại."));
      }
    }
    if (pending.size) await new Promise(resolve => setTimeout(resolve, 1000));
  }
  for (const index of pending) settle(index, new Error("Quá thời gian chờ đồng bộ projection (180 giây)."));
  if (failures.length) throw new AggregateError(failures, `${failures.length}/${items.length} projection delivery thất bại.`);
  return { total: items.length, succeeded: items.length };
}
