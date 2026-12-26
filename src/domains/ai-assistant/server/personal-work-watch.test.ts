import assert from "node:assert/strict";
import test from "node:test";
import type { DB } from "@/server/db/client";
import type { Evidence } from "../live-contract";
import { personalWorkPlanSchema } from "../personal-work-contract";
import { resolveAssistantWorkWatch } from "./personal-work-watch";

const actor = { admin: false, permissions: new Set(["PRODUCT_VIEW"]) };
const evidence: Evidence[] = [{ request: { tool: "watches.detail", productId: "product" }, result: { id: "product", title: "Old title" } }];
const db = { watch: { findUnique: async (q: { where: { productId: string } }) => { assert.equal(q.where.productId, "product"); return { id: "watch-row", productId: "product", product: { title: "Seiko current", sku: "SKU" } }; } } } as unknown as DB;
test("linked work resolves Product ID to canonical Watch target with current identity", async () => {
  assert.deepEqual(await resolveAssistantWorkWatch(db, actor, "TECHNICAL", "product", evidence), { id: "watch-row", productId: "product", title: "Seiko current", sku: "SKU" });
});
test("permission, missing/foreign evidence and incompatible category fail before creation", async () => {
  await assert.rejects(resolveAssistantWorkWatch(db, { admin: false, permissions: new Set() }, "TECHNICAL", "product", evidence), /quyền/);
  await assert.rejects(resolveAssistantWorkWatch(db, actor, "TECHNICAL", "product", []), /tra cứu/);
  await assert.rejects(resolveAssistantWorkWatch(db, actor, "TECHNICAL", "other", evidence), /tra cứu/);
  for (const domain of ["GENERAL", "WATCHSHOP", "MEDIA"]) await assert.rejects(resolveAssistantWorkWatch(db, actor, domain, "product", evidence), /nhóm/);
});
test("deletion between prepare and apply is detected, never a dangling link", async () => {
  const deleted = { watch: { findUnique: async () => null } } as unknown as DB;
  await assert.rejects(resolveAssistantWorkWatch(deleted, actor, "TECHNICAL", "product", evidence), /khả dụng/);
});
test("urgent linked task preserves priority, tags, assignee and owner-follow semantics", () => {
  const plan = { kind: "TASK", title: "Tìm kính thay cho Seiko", note: "Đạt báo kính trầy", categoryKey: "TECHNICAL", workType: null, dueAt: null, scheduledEndAt: null, tags: ["Gấp"], priority: "URGENT", assigneeUserId: "dat", shares: [], checklist: [], syncGoogle: false, linkedWatchProductId: "product" };
  const parsed = personalWorkPlanSchema.parse(plan);
  assert.equal(parsed.priority, "URGENT");
  assert.equal(parsed.linkedWatchProductId, "product");
  assert.equal(parsed.assigneeUserId, "dat");
  assert.deepEqual(parsed.tags, ["Gấp"]);
  assert.deepEqual(parsed.shares, []);
  assert.equal(personalWorkPlanSchema.safeParse({ ...plan, linkedWatchProductId: "" }).success, false);
  assert.equal(personalWorkPlanSchema.safeParse({ ...plan, kind: "EVENT", dueAt: "2026-12-28T09:00:00+07:00", assigneeUserId: null }).success, false);
});
