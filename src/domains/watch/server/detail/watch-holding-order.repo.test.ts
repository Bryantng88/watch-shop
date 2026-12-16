import test from "node:test";
import assert from "node:assert/strict";
import type { DB } from "@/server/db/client";
import { findWatchHoldingOrder } from "./watch-holding-order.repo";

test("holding-order lookup stays within the current watch cycle and active hold statuses", async () => {
  const db = { orderItem: { findFirst: async (query: {where: {productId: string; inventoryCycleId: string | null; order: {status: {in: string[]}}}}) => {
    assert.equal(query.where.productId, "watch-1");
    assert.equal(query.where.inventoryCycleId, "cycle-current");
    const statuses = query.where.order.status.in;
    assert.ok(statuses.includes("DRAFT"));
    assert.ok(statuses.includes("RESERVED"));
    assert.ok(statuses.includes("PROCESSING"));
    assert.ok(!statuses.includes("CANCELLED"));
    assert.ok(!statuses.includes("COMPLETED"));
    return {order: {id: "current-order", refNo: "OD-123"}};
  }}} as unknown as DB;
  assert.deepEqual(await findWatchHoldingOrder(db, "watch-1", "cycle-current"), {id:"current-order",refNo:"OD-123"});
});

test("legacy watches only match legacy items; missing reservations have no link", async () => {
  const db = { orderItem: { findFirst: async (query: {where: {inventoryCycleId: string | null}}) => {
    assert.equal(query.where.inventoryCycleId, null);
    return null;
  }}} as unknown as DB;
  assert.equal(await findWatchHoldingOrder(db, "legacy-watch", null), null);
});
