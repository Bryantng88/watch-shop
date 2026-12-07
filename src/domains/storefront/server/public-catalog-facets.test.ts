import assert from "node:assert/strict";
import test from "node:test";
import { Prisma } from "@prisma/client";
import type { DB } from "@/server/db/client";
import { getPublicCatalogFacets } from "./public-catalog.service";

test("explicit clients bypass shared cache and preserve counts and price visibility rules", async () => {
  let reads = 0;
  const rows = [
    { status: "AVAILABLE", priceVisibility: "SHOW", brand: { slug: "seiko", name: "Seiko" },
      watch: { saleStage: "READY", style: "DRESS", watchPrice: { salePrice: new Prisma.Decimal(1_200_000) },
        watchSpecV2: { caseSizeMM: new Prisma.Decimal(33), movementType: "QUARTZ", primaryCaseMaterial: "STEEL", braceletType: "LEATHER" } } },
    { status: "SOLD", priceVisibility: "SHOW", brand: { slug: "seiko", name: "Seiko" },
      watch: { saleStage: "SOLD", style: "DRESS", watchPrice: { salePrice: new Prisma.Decimal(50_000_000) },
        watchSpecV2: { caseSizeMM: new Prisma.Decimal(39), movementType: "AUTOMATIC", primaryCaseMaterial: "STEEL", braceletType: "BRACELET" } } },
  ];
  const db = { product: { findMany: async () => { reads++; return rows; } } } as unknown as DB;
  const first = await getPublicCatalogFacets({ db });
  assert.deepEqual(first.brands, [{ slug: "seiko", name: "Seiko", count: 2 }]);
  assert.deepEqual(first.sizes.map((size) => size.count), [1, 0, 1]);
  assert.deepEqual(first.priceBounds, { min: 1_000_000, max: 1_500_000 });
  rows[0].priceVisibility = "HIDE";
  const second = await getPublicCatalogFacets({ db });
  assert.deepEqual(second.priceBounds, { min: 0, max: 100_000_000 });
  assert.equal(reads, 2, "transaction/injected clients must never populate or reuse the public cache");
});
