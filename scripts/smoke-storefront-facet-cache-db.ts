import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";

async function main() {
  const target = new URL(process.env.STOREFRONT_FACET_TEST_DATABASE_URL ?? "");
  const database = decodeURIComponent(target.pathname.slice(1));
  assert.ok(["postgres:", "postgresql:"].includes(target.protocol));
  assert.ok(["localhost", "127.0.0.1", "[::1]", "watch-shop-production-db-shadow"].includes(target.hostname),
    "The probe requires an isolated local/shadow database");
  assert.ok(database.endsWith("_test") || database === "watch_shop_production_shadow",
    "The probe must never target the live production database");
  process.env.DATABASE_URL = target.toString();
  const db = new PrismaClient({ log: [{ emit: "event", level: "query" }] });
  let queries = 0;
  db.$on("query", () => { queries++; });
  // Install the instrumented client before loading the application DB module.
  (globalThis as typeof globalThis & { __prisma?: PrismaClient }).__prisma = db;
  try {
    const { getPublicCatalogFacets } = await import("../src/domains/storefront/server/public-catalog.service");
    const { invalidatePublicCatalogFacets } = await import("../src/domains/storefront/server/public-catalog-facet-cache");
    invalidatePublicCatalogFacets();
    const cold = await Promise.all(Array.from({ length: 20 }, () => getPublicCatalogFacets()));
    const coldQueries = queries;
    for (let index = 0; index < 20; index++) await getPublicCatalogFacets();
    const warmQueries = queries - coldQueries;
    invalidatePublicCatalogFacets();
    const beforeInvalidationRead = queries;
    await getPublicCatalogFacets();
    const invalidatedQueries = queries - beforeInvalidationRead;
    const beforeInjectedReads = queries;
    await getPublicCatalogFacets({ db });
    await getPublicCatalogFacets({ db });
    const injectedQueries = queries - beforeInjectedReads;
    assert.ok(coldQueries > 0);
    assert.equal(warmQueries, 0);
    assert.equal(invalidatedQueries, coldQueries);
    assert.equal(injectedQueries, 2 * coldQueries);
    for (const result of cold) assert.deepEqual(result, cold[0]);
    console.log(JSON.stringify({
      ok: true, coldRequests: 20, coldQueries, warmRequests: 20,
      warmQueries, invalidatedQueries, injectedQueries, identicalResults: true,
    }));
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  // Prisma errors/URLs can contain connection details. Print only a safe class/code.
  const code = error && typeof error === "object" && "code" in error
    ? String(error.code) : error instanceof Error ? error.name : "PROBE_FAILED";
  console.error(JSON.stringify({ ok: false, code }));
  process.exitCode = 1;
});
