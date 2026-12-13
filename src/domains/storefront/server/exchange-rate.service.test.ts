import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { createStorefrontRateCache } from "./exchange-rate.service";

const xml = (sell = "26,312.00") => new Response(`<ExrateList><Exrate CurrencyCode="USD" CurrencyName="US DOLLAR" Sell="${sell}" /></ExrateList>`);

test("uses the officially linked XML endpoint and caches only a validated USD rate", async () => {
  let calls = 0;
  const rates = createStorefrontRateCache({ fetcher: async (url, options) => {
    calls++;
    assert.equal(String(url), "https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx");
    assert.equal(options?.cache, "no-store");
    return xml();
  } });
  assert.deepEqual(await rates.get(), { source: "VIETCOMBANK", vndPerUsd: 26_312 });
  const result = await rates.get(); result.vndPerUsd = 1;
  assert.equal((await rates.get()).vndPerUsd, 26_312);
  assert.equal(calls, 1);
});

test("twenty concurrent cold readers share one provider request", async () => {
  let calls = 0, release!: (response: Response) => void;
  const response = new Promise<Response>(resolve => { release = resolve; });
  const rates = createStorefrontRateCache({ fetcher: async () => { calls++; return response; } });
  const readers = Array.from({ length: 20 }, () => rates.get());
  await delay(0); assert.equal(calls, 1); release(xml());
  assert((await Promise.all(readers)).every(rate => rate.source === "VIETCOMBANK"));
});

test("stale validated rate returns immediately while a single refresh is pending", async () => {
  let now = 0, calls = 0, release!: (response: Response) => void;
  const rates = createStorefrontRateCache({ now: () => now, ttlMs: 10, fetcher: async () => {
    calls++; return calls === 1 ? xml() : new Promise<Response>(resolve => { release = resolve; });
  } });
  await rates.get(); now = 11;
  const results = await Promise.all(Array.from({ length: 20 }, () => rates.get()));
  assert(results.every(rate => rate.vndPerUsd === 26_312)); assert.equal(calls, 2);
  release(xml("26,400")); await delay(0);
  assert.equal((await rates.get()).vndPerUsd, 26_400);
});

test("provider timeout cannot hold a cold page and failed refreshes back off", async () => {
  let calls = 0, aborted = false;
  const rates = createStorefrontRateCache({ waitMs: 10, requestMs: 60, fetcher: async (_url, options) => {
    calls++;
    return new Promise<Response>((_resolve, reject) => {
      options!.signal!.addEventListener("abort", () => { aborted = true; reject(Error("slow upstream")); });
    });
  } });
  const start = performance.now();
  assert.equal((await rates.get()).source, "FALLBACK");
  assert(performance.now() - start < 250, "a cold request must not wait for the full provider deadline");
  await delay(80); assert(aborted);
  assert.equal((await rates.get()).source, "FALLBACK"); assert.equal(calls, 1);
});

test("HTTP 200 HTML and malformed rates are rejected and retry without hour-long poisoning", async () => {
  let now = 0, calls = 0;
  const rates = createStorefrontRateCache({ now: () => now, retryMs: 10, fetcher: async () => {
    calls++; return calls === 1 ? new Response("<html>Page not found</html>") : calls === 2 ? xml("not-a-number") : xml();
  } });
  assert.equal((await rates.get()).source, "FALLBACK"); await rates.get(); assert.equal(calls, 1);
  now = 11; assert.equal((await rates.get()).source, "FALLBACK");
  now = 22; assert.equal((await rates.get()).source, "VIETCOMBANK"); assert.equal(calls, 3);
});

test("expired validated data is not served indefinitely after provider failure", async () => {
  let now = 0, calls = 0;
  const rates = createStorefrontRateCache({ now: () => now, ttlMs: 10, maxAgeMs: 20, fetcher: async () => {
    if (++calls === 1) return xml(); throw Error("unavailable");
  } });
  assert.equal((await rates.get()).source, "VIETCOMBANK");
  now = 21; assert.equal((await rates.get()).source, "FALLBACK");
});

test("oversized upstream response is cancelled and never cached", async () => {
  let cancelled = false;
  const rates = createStorefrontRateCache({ fetcher: async () => new Response(new ReadableStream({
    pull(controller) { controller.enqueue(new Uint8Array(70 * 1024)); },
    cancel() { cancelled = true; },
  })) });
  assert.equal((await rates.get()).source, "FALLBACK"); assert(cancelled);
});
