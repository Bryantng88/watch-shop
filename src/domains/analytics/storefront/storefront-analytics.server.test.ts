import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { ingestStorefrontAnalytics } from "./storefront-analytics.server";

process.env.STOREFRONT_ANALYTICS_SALT = "analytics-test-only";
const payload = { events: [{ eventId: "11111111-1111-4111-8111-111111111111", eventName: "product_viewed", occurredAt: new Date().toISOString(), productId: "public-product", path: "/products/watch", context: { anonymousId: "22222222-2222-4222-8222-222222222222", sessionId: "33333333-3333-4333-8333-333333333333" } }] };
function fixture({ lock = true, count = 0, validProduct = true } = {}) {
  const calls: string[] = [];
  const tx = {
    $queryRaw: async (sql: TemplateStringsArray) => {
      assert.match(sql.join("?"), /pg_try_advisory_xact_lock/);
      calls.push("try-lock");
      return [{ acquired: lock }];
    },
    storefrontAnalyticsEvent: {
      count: async () => { calls.push("count"); return count; },
      createMany: async (input: { data: { deviceType: string; requestFingerprintHash: string }[]; skipDuplicates: boolean }) => {
        calls.push("insert");
        assert.equal(input.skipDuplicates, true);
        assert.equal(input.data[0].deviceType, "human");
        assert.match(input.data[0].requestFingerprintHash, /^[a-f0-9]{64}$/);
        return { count: 1 };
      },
    },
  };
  const db = {
    product: { findMany: async () => { calls.push("product"); return validProduct ? [{ id: "public-product" }] : []; } },
    $transaction: async (work: (client: typeof tx) => Promise<void>, options: unknown) => {
      assert.deepEqual(options, { maxWait: 500, timeout: 3_000 });
      calls.push("transaction");
      return work(tx);
    },
  } as unknown as Parameters<typeof ingestStorefrontAnalytics>[2];
  return { db, calls };
}
const request = (agent = "Mozilla/5.0 Chrome/145.0") => new NextRequest("https://example.test/api/analytics/events", { headers: { "user-agent": agent } });

test("crawler analytics performs no product lookup or transaction", async () => {
  const { db, calls } = fixture();
  assert.deepEqual(await ingestStorefrontAnalytics(payload, request("meta-externalads/1.1"), db), { accepted: 0 });
  assert.deepEqual(calls, []);
});

test("human analytics retains atomic event quota/deduplication with bounded nonblocking work", async () => {
  const { db, calls } = fixture();
  assert.deepEqual(await ingestStorefrontAnalytics(payload, request(), db), { accepted: 1 });
  assert.deepEqual(calls, ["product", "transaction", "try-lock", "count", "insert"]);
});

test("a lock held by another instance is rejected without a count or insert", async () => {
  const { db, calls } = fixture({ lock: false });
  await assert.rejects(ingestStorefrontAnalytics(payload, request(), db), /STOREFRONT_ANALYTICS_RATE_LIMITED/);
  assert.deepEqual(calls, ["product", "transaction", "try-lock"]);
});

test("existing event quota remains enforced inside the locked transaction", async () => {
  const { db, calls } = fixture({ count: 120 });
  await assert.rejects(ingestStorefrontAnalytics(payload, request(), db), /STOREFRONT_ANALYTICS_RATE_LIMITED/);
  assert.ok(!calls.includes("insert"));
});

test("invalid product IDs are not stored", async () => {
  const { db, calls } = fixture({ validProduct: false });
  assert.deepEqual(await ingestStorefrontAnalytics(payload, request(), db), { accepted: 0 });
  assert.deepEqual(calls, ["product"]);
});
