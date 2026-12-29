import assert from "node:assert/strict";
import test from "node:test";
import type { DB } from "@/server/db/client";
import { assertStorefrontProfileComplete } from "../../application/assert-storefront-profile-complete";
import { resolveMediaProgressSource, type MediaProgressCandidate } from "../../shared/media-progress-source";
import { getWatchMediaWorkspaceContext } from "./watch-media-work.service";

const parts = { profile: true, content: true, image: true, cover: false };
const time = "2026-01-01T00:00:00Z";
function binding(id: string, workType: string, state: string, progress: typeof parts | null, cancelled = false) {
  return { id, actionType: cancelled ? "CANCELLED" : "LINKED", taskItem: { note: `workTypeKey: ${workType}` }, metadataJson: {
    workflowRuntime: { workflowKey: `watch-${workType}`, currentState: state, startedAt: time, updatedAt: time, metadata: { publishAssetsCompleted: state === "DONE" } },
    ...(progress ? { mediaWorkProgress: { parts: progress, updatedAt: time } } : {}),
  } };
}
function fixture(initial: ReturnType<typeof binding>[]) {
  let rows = initial;
  const locks: string[][] = [];
  let onLock = () => {};
  const db = {
    watch: { findUnique: async ({ where }: { where: { productId: string } }) => where.productId === "product" ? { id: "watch" } : null },
    taskExecution: {
      findMany: async ({ where }: { where: { targetId: string; actionType: { not: string } } }) => {
        assert.equal(where.targetId, "watch"); assert.equal(where.actionType.not, "CANCELLED");
        return rows.filter(row => row.actionType !== "CANCELLED");
      },
      findUnique: async () => null,
    },
    $queryRaw: async (sql: { sql: string; values: string[] }) => {
      assert.match(sql.sql, /ORDER BY id FOR UPDATE/); locks.push(sql.values); onLock(); return [];
    },
  } as unknown as DB;
  return { db, locks, setRows: (next: typeof initial) => { rows = next; }, onLock: (callback: () => void) => { onLock = callback; } };
}

test("legacy publish and explicit processing editors use the same saved profile receipt", async () => {
  const f = fixture([binding("publish", "publish", "DONE", null), binding("processing", "media-processing", "DONE", parts)]);
  const current = await getWatchMediaWorkspaceContext("product", f.db);
  const editor = await getWatchMediaWorkspaceContext("product", f.db, "processing");
  assert.equal(current?.bindingId, "publish");
  assert.equal(current?.progressBindingId, "processing");
  assert.deepEqual(current?.parts, editor?.parts);
  assert.equal(current?.parts.cover, false, "a profile receipt must never invent a Cover completion");
  await assertStorefrontProfileComplete(f.db, "product");
  assert.deepEqual(f.locks, [["processing", "publish"]]);
});

test("an explicit incomplete publish receipt is never overridden by old completion", async () => {
  const f = fixture([binding("publish", "publish", "DONE", { ...parts, profile: false }), binding("processing", "media-processing", "DONE", parts)]);
  assert.equal((await getWatchMediaWorkspaceContext("product", f.db))?.parts.profile, false);
  await assert.rejects(assertStorefrontProfileComplete(f.db, "product"), /Thông tin/);
});

test("a new processing round wins over older publish/profile completion", async () => {
  const f = fixture([binding("new", "media-processing", "NEW", { ...parts, profile: false }), binding("publish", "publish", "DONE", null), binding("old", "media-processing", "DONE", parts)]);
  assert.equal((await getWatchMediaWorkspaceContext("product", f.db))?.bindingId, "new");
  await assert.rejects(assertStorefrontProfileComplete(f.db, "product"), /Thông tin/);
});

test("withdrawn receipts and another Watch cannot authorize publication", async () => {
  const f = fixture([binding("publish", "publish", "DONE", null), binding("retired", "media-processing", "DONE", parts, true)]);
  await assert.rejects(assertStorefrontProfileComplete(f.db, "product"), /Thông tin/);
  await assert.rejects(assertStorefrontProfileComplete(f.db, "another-product"), /Thông tin/);
});

test("profile invalidated while locks are acquired is rechecked", async () => {
  const publish = binding("publish", "publish", "DONE", null);
  const f = fixture([publish, binding("processing", "media-processing", "DONE", parts)]);
  f.onLock(() => f.setRows([publish, binding("processing", "media-processing", "DONE", { ...parts, profile: false })]));
  await assert.rejects(assertStorefrontProfileComplete(f.db, "product"), /Thông tin/);
});

test("changed workspace or receipt identity while locking is rejected", async () => {
  for (const changeSource of [false, true]) {
    const publish = binding("publish", "publish", "DONE", null);
    const f = fixture([publish, binding("processing", "media-processing", "DONE", parts)]);
    f.onLock(() => f.setRows(changeSource ? [publish, binding("different", "media-processing", "DONE", parts)] : [binding("new", "media-processing", "REVIEW", parts), publish]));
    await assert.rejects(assertStorefrontProfileComplete(f.db, "product"), /Thông tin/);
  }
});

test("fallback stops at incomplete processing or a newer photography intake", () => {
  const publish: MediaProgressCandidate = { id: "publish", workTypeKey: "publish", workflowState: "READY_TO_POST", progress: null };
  const old: MediaProgressCandidate = { id: "old", workTypeKey: "media-processing", workflowState: "DONE", progress: parts };
  for (const barrier of [
    { id: "review", workTypeKey: "media-processing", workflowState: "REVIEW", progress: parts },
    { id: "empty", workTypeKey: "media-processing", workflowState: "DONE", progress: null },
    { id: "photo", workTypeKey: "photography", workflowState: "DONE", progress: null },
    { id: "photo", workTypeKey: "photoshoot", workflowState: "DONE", progress: null },
  ]) assert.equal(resolveMediaProgressSource([publish, barrier, old], "publish")?.progress, null);
  assert.equal(resolveMediaProgressSource([{ ...publish, workflowState: "RECALLED" }, old], "publish")?.progress, null);
  assert.equal(resolveMediaProgressSource([{ id: "new-intake", workTypeKey: "photography", workflowState: "NEW", progress: null }, publish, old], "publish")?.progress, null);
  assert.equal(resolveMediaProgressSource([publish], "missing"), null);
});
