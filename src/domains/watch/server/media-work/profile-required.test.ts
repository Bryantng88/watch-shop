import assert from "node:assert/strict";
import test from "node:test";
import type { DB } from "@/server/db/client";
import { saveWatchMediaWorkDraftFromQueueItem, completeWatchMediaProcessingFromQueueItem } from "./watch-media-work.service";

function savedWatch() {
  return { id: "watch", productId: "product", yearText: "1980s", style: "TOOL", movementType: "QUARTZ", saleStage: "MEDIA",
    watchSpecV2: { model: "SilverWave", caseSizeMM: 34, caseShape: "SQUARE" }, watchContent: { body: "Content" },
    product: { brandId: "brand", title: "Seiko SilverWave", postTargets: [{ postTargetId: "vintic" }], productImage: [{ id: "gallery" }] } };
}
function fixture(watch = savedWatch()) {
  const writes: unknown[] = [], locks: unknown[] = [], reads: unknown[] = [];
  const parts = { profile: true, content: true, image: true, cover: false };
  const binding = { id: "binding", targetType: "WATCH", targetId: "watch", taskItem: { id: "task", note: "workTypeKey: media-processing" }, metadataJson: {
    workflowRuntime: { workflowKey: "media-processing", currentState: "NEW", startedAt: "2026-01-01", updatedAt: "2026-01-01", metadata: {} }, mediaWorkProgress: { parts },
  } };
  const db = {
    $queryRaw: async (...args: unknown[]) => { locks.push(args); return []; },
    taskExecution: { findUnique: async () => binding, update: async (input: unknown) => { writes.push(input); return binding; } },
    watch: { findUnique: async (input: unknown) => { reads.push(input); return watch; } },
    taskItem: { findUnique: async () => ({ id: "task" }) },
    taskItemActivity: { create: async (input: unknown) => { writes.push(input); return { id: "activity" }; } },
  } as unknown as DB;
  return { db, writes, locks, reads };
}
const omissions: [string, (watch: ReturnType<typeof savedWatch>) => void][] = [
  ["Brand", watch => { watch.product.brandId = ""; }], ["Model", watch => { watch.watchSpecV2.model = ""; }],
  ["Năm sản xuất", watch => { watch.yearText = " "; }], ["Phong cách", watch => { watch.style = ""; }],
  ["Loại máy", watch => { watch.movementType = ""; }], ["Đường kính", watch => { watch.watchSpecV2.caseSizeMM = 0; }],
  ["Dáng vỏ", watch => { watch.watchSpecV2.caseShape = ""; }], ["Trang đăng", watch => { watch.product.postTargets = []; }],
];
for (const [label, omit] of omissions) test(`saved-data guard rejects missing ${label} before recording completion or approving the workspace`, async () => {
  const watch = savedWatch(); omit(watch);
  for (const command of ["part", "workspace"]) {
    const f = fixture(watch);
    await assert.rejects(command === "part"
      ? saveWatchMediaWorkDraftFromQueueItem({ bindingId: "binding", parts: { profile: true } }, f.db)
      : completeWatchMediaProcessingFromQueueItem({ bindingId: "binding" }, f.db), new RegExp(label));
    assert.equal(f.writes.length, 0); assert.equal(f.reads.length, 1);
    if (command === "part") assert.equal(f.locks.length, 1);
  }
});
test("drafts stay writable without profile data; completion succeeds only from the saved valid profile", async () => {
  const f = fixture();
  const draft = await saveWatchMediaWorkDraftFromQueueItem({ bindingId: "binding", parts: { profile: false } }, f.db);
  assert.ok("parts" in draft && draft.parts);
  assert.equal(draft.parts.profile, false); assert.equal(f.reads.length, 0); assert.equal(f.writes.length, 2);
  const completed = await saveWatchMediaWorkDraftFromQueueItem({ bindingId: "binding", parts: { profile: true } }, f.db);
  assert.ok("parts" in completed && completed.parts);
  assert.equal(completed.parts.profile, true); assert.equal(f.reads.length, 1); assert.equal(f.writes.length, 4);
});
test("the existing saved watch-title requirement still applies", async () => {
  const watch = savedWatch(); watch.product.title = " "; const f = fixture(watch);
  await assert.rejects(saveWatchMediaWorkDraftFromQueueItem({ bindingId: "binding", parts: { profile: true } }, f.db), /tên watch/);
  assert.equal(f.writes.length, 0);
});
