import test from "node:test";
import assert from "node:assert/strict";
import type { DB } from "@/server/db/client";
import { getWatchCoverDraftRepo } from "./watch-cover-draft.repo";

test("Cover recovery is bounded to available drafts of the requested watch and excludes its public Cover", async () => {
  let query: unknown;
  const db = {
    watch: { findUnique: async () => ({ id: "watch-one", product: { storefrontImageKey: "public.png" } }) },
    mediaBinding: { findFirst: async (input: unknown) => { query = input; return { mediaObject: { storageKey: "draft.png", sourceMediaObject: { storageKey: "original.jpg", availability: "AVAILABLE" } } }; } },
  } as unknown as DB;
  assert.deepEqual(await getWatchCoverDraftRepo(db, "product-one"), { storageKey: "draft.png", sourceStorageKey: "original.jpg" });
  const where = (query as { where: Record<string, unknown> }).where;
  assert.equal(where.ownerType, "WATCH"); assert.equal(where.ownerId, "watch-one");
  assert.equal(where.role, "COVER"); assert.equal(where.lifecycle, "DRAFT");
  assert.deepEqual(where.mediaObject, { availability: "AVAILABLE", storageKey: { not: "public.png" } });
  assert.deepEqual((query as { orderBy: unknown }).orderBy, [{ updatedAt: "desc" }, { createdAt: "desc" }, { id: "desc" }]);
});

test("confirmed/removed/missing drafts are not recovered and missing original is not offered to rembg", async () => {
  const db = { watch: { findUnique: async () => ({ id: "watch-one", product: { storefrontImageKey: null } }) },
    mediaBinding: { findFirst: async () => null } } as unknown as DB;
  assert.equal(await getWatchCoverDraftRepo(db, "product-one"), null);
  Object.assign(db.mediaBinding, { findFirst: async () => ({ mediaObject: { storageKey: "draft.png", sourceMediaObject: { storageKey: "gone.jpg", availability: "DELETED" } } }) });
  assert.deepEqual(await getWatchCoverDraftRepo(db, "product-one"), { storageKey: "draft.png", sourceStorageKey: null });
});
