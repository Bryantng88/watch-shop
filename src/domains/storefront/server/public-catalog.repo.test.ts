import assert from "node:assert/strict";
import test from "node:test";

import { listPublicWatchRows, publicWatchEligibilityWhere, publicWatchOrderableWhere } from "./public-catalog.repo";
import { publicCatalogQuerySchema } from "../contracts/public-catalog.contract";
import type { DB } from "@/server/db/client";
import type { Prisma } from "@prisma/client";

test("fast storefront eligibility does not require content or gallery approval", () => {
  const where = JSON.stringify(publicWatchEligibilityWhere({ requireCoverImage: true }));

  assert.equal(where.includes("reviewStates"), false);
  assert.equal(where.includes("CONTENT"), false);
  assert.equal(where.includes("IMAGE"), false);
  assert.equal(where.includes("READY"), false);
  assert.match(where, /"title":\{"not":""\}/);
  assert.match(where, /"watchSpecV2":\{"isNot":null\}/);
  assert.match(where, /"role":"COVER"/);
  assert.match(where, /"audienceSegment":"WOMEN"/);
  assert.match(where, /"role":"GALLERY"/);
  assert.match(where, /"isForStorefront":true/);
});

test("only women watches may use a storefront gallery image without a cover", () => {
  const where = JSON.stringify(publicWatchEligibilityWhere({ requireCoverImage: true }));

  assert.match(
    where,
    /"OR":\[\{"productImage":\{"some":\{"isForStorefront":true,"fileKey":\{"not":""\},"role":"COVER"\}\}\},\{"AND":\[\{"watch":\{"is":\{"audienceSegment":"WOMEN"\}\}\},\{"productImage":\{"some":\{"isForStorefront":true,"fileKey":\{"not":""\},"role":"GALLERY"\}\}\}\]\}\]/,
  );
});

test("storefront visibility does not depend on service progress", () => {
  const where = JSON.stringify(publicWatchEligibilityWhere({ requireCoverImage: true }));

  assert.equal(where.includes("serviceStage"), false);
});

test("storefront requires explicit publication and a sellable product status", () => {
  const where = JSON.stringify(publicWatchEligibilityWhere({ requireCoverImage: true }));

  assert.match(where, /"publishedAt":\{"not":null\}/);
  assert.match(where, /"status":\{"in":\["AVAILABLE","CONSIGNED_FROM","IN_SERVICE","HOLD","SOLD"\]\}/);
  assert.doesNotMatch(where, /"OR":\[\{"status":/);
});

test("contact-price watches remain eligible for a purchase request", () => {
  const where = JSON.stringify(publicWatchOrderableWhere());

  assert.equal(where.includes('"priceVisibility":"SHOW"'), false);
  assert.match(where, /"priceVisibility":"HIDE"/);
  assert.match(where, /"status":\{"in":\["AVAILABLE","CONSIGNED_FROM"\]\}/);
  assert.match(where, /"saleStage":\{"in":\["PROCESSING","READY"\]\}/);
  assert.match(where, /"serviceStage":\{"in":\["NOT_REQUIRED","DONE"\]\}/);
  assert.match(where, /"stockStage":"IN_STOCK"/);
});

type CatalogFixture = { id: string; publishedAt: Date; updatedAt: Date; watch: { saleStage: string } };
function compareOrder(left: unknown, right: unknown, order: unknown): number {
  if (order === "asc" || order === "desc") {
    const a = left instanceof Date ? left.getTime() : left;
    const b = right instanceof Date ? right.getTime() : right;
    const difference = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b));
    return order === "desc" ? -difference : difference;
  }
  for (const [key, nested] of Object.entries(order as Record<string, unknown>)) {
    const difference = compareOrder((left as Record<string, unknown>)[key], (right as Record<string, unknown>)[key], nested);
    if (difference) return difference;
  }
  return 0;
}
function catalogFixture(rows: CatalogFixture[]) {
  return {
    product: {
      findMany: async (query: Prisma.ProductFindManyArgs) => {
        const order = Array.isArray(query.orderBy) ? query.orderBy : [query.orderBy];
        const sorted = [...rows].sort((a, b) => {
          for (const criterion of order) { const difference = compareOrder(a, b, criterion); if (difference) return difference; }
          return 0;
        });
        const start = (query.cursor ? sorted.findIndex(row => row.id === query.cursor?.id) : 0) + (query.skip ?? 0);
        return sorted.slice(start, start + (query.take ?? rows.length));
      },
      count: async () => rows.length,
    },
  } as unknown as DB;
}
const catalogRow = (id: string, published: string, updated: string, saleStage = "READY"): CatalogFixture => ({
  id, publishedAt: new Date(published), updatedAt: new Date(updated), watch: { saleStage },
});

test("newest arrivals follow publication time across sale stages, not later operational edits", async () => {
  const rows = [
    catalogRow("old-draft", "2026-08-01", "2026-12-31", "DRAFT"),
    catalogRow("recent-ready", "2026-12-29", "2026-12-29"),
    catalogRow("latest-sold", "2026-12-30", "2026-12-30", "SOLD"),
    catalogRow("recent-hold", "2026-12-28", "2026-12-31", "HOLD"),
  ];
  const db = catalogFixture(rows);
  const query = publicCatalogQuerySchema.parse({ sort: "NEWEST" });
  const first = await listPublicWatchRows(db, query, null);
  assert.deepEqual(first.rows.map(row => row.id), ["latest-sold", "recent-ready", "recent-hold", "old-draft"]);
  rows[3].updatedAt = new Date("2027-01-01");
  assert.deepEqual((await listPublicWatchRows(db, query, null)).rows.map(row => row.id), first.rows.map(row => row.id));
});

test("equal publication timestamps have stable page and cursor boundaries", async () => {
  const db = catalogFixture([
    catalogRow("b", "2026-12-29", "2026-12-20"),
    catalogRow("older", "2026-12-01", "2026-12-31", "DRAFT"),
    catalogRow("a", "2026-12-29", "2026-12-31", "HOLD"),
    catalogRow("c", "2026-12-29", "2026-12-01", "SOLD"),
    catalogRow("oldest", "2026-11-01", "2026-12-31"),
  ]);
  const query = publicCatalogQuerySchema.parse({ limit: 2 });
  const first = await listPublicWatchRows(db, query, null);
  assert.deepEqual(first.rows.map(row => row.id), ["c", "b", "a"]);
  assert.equal(first.totalItems, 5);
  const cursor = await listPublicWatchRows(db, query, "b");
  const secondPage = await listPublicWatchRows(db, { ...query, page: 2 }, null);
  assert.deepEqual(cursor.rows.map(row => row.id), ["a", "older", "oldest"]);
  assert.deepEqual(secondPage.rows.map(row => row.id), cursor.rows.map(row => row.id));
  assert.equal(new Set([...first.rows.slice(0, 2), ...cursor.rows.slice(0, 2)].map(row => row.id)).size, 4);
});
