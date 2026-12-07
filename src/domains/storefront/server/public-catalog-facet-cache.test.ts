import assert from "node:assert/strict";
import test from "node:test";
import type { PublicCatalogFacets } from "../contracts";
import { createPublicCatalogFacetCache } from "./public-catalog-facet-cache";

function facets(count = 196): PublicCatalogFacets {
  return {
    brands: [{ slug: "seiko", name: "Seiko", count }], styles: [], sizes: [],
    movements: [], caseMaterials: [], strapTypes: [],
    priceBounds: { min: 1_000_000, max: 10_000_000 },
  };
}

test("20 simultaneous catalog reads perform one facet load, then warm reads do no load", async () => {
  const cache = createPublicCatalogFacetCache();
  let loads = 0;
  const load = async () => { loads++; return facets(); };
  const results = await Promise.all(Array.from({ length: 20 }, () => cache.get("cover", load)));
  for (const result of results) assert.deepEqual(result, facets());
  for (let i = 0; i < 20; i++) assert.deepEqual(await cache.get("cover", load), facets());
  assert.equal(loads, 1);
});

test("hard expiry reloads before serving instead of returning stale counts", async () => {
  let now = 0;
  const cache = createPublicCatalogFacetCache(() => now);
  let count = 196;
  await cache.get("cover", async () => facets(count));
  now = 59_999;
  count = 195;
  assert.equal((await cache.get("cover", async () => facets(count))).brands[0].count, 196);
  now = 60_000;
  assert.equal((await cache.get("cover", async () => facets(count))).brands[0].count, 195);
});

test("eligibility modes do not share results and callers cannot mutate shared DTOs", async () => {
  const cache = createPublicCatalogFacetCache();
  const result = await cache.get("cover", async () => facets(1));
  result.brands[0].count = 999;
  result.priceBounds.min = 0;
  assert.deepEqual(await cache.get("cover", async () => facets(99)), facets(1));
  assert.deepEqual(await cache.get("bypass", async () => facets(2)), facets(2));
});

test("a failed load is not cached and all concurrent callers can retry", async () => {
  const cache = createPublicCatalogFacetCache();
  let loads = 0;
  const fail = async (): Promise<PublicCatalogFacets> => { loads++; throw Error("read failed"); };
  const results = await Promise.allSettled([cache.get("cover", fail), cache.get("cover", fail)]);
  assert.ok(results.every((result) => result.status === "rejected"));
  assert.equal(loads, 1);
  assert.deepEqual(await cache.get("cover", async () => facets()), facets());
});

test("invalidating during a read cannot repopulate the cache with the old snapshot", async () => {
  const cache = createPublicCatalogFacetCache();
  let finish!: (value: PublicCatalogFacets) => void;
  const old = cache.get("cover", () => new Promise((resolve) => { finish = resolve; }));
  await Promise.resolve();
  cache.invalidate();
  assert.deepEqual(await cache.get("cover", async () => facets(197)), facets(197));
  finish(facets(196));
  await old;
  assert.deepEqual(await cache.get("cover", async () => facets(0)), facets(197));
});

test("invalidation after a committed mutation refreshes every eligibility key", async () => {
  const cache = createPublicCatalogFacetCache();
  await cache.get("cover", async () => facets());
  await cache.get("bypass", async () => facets());
  cache.invalidate();
  assert.deepEqual(await cache.get("cover", async () => facets(0)), facets(0));
  assert.deepEqual(await cache.get("bypass", async () => facets(1)), facets(1));
});
