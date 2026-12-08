import assert from "node:assert/strict";
import test from "node:test";
import { AnalyticsBusyError, createAnalyticsAdmission } from "./analytics-admission";
import { isAnalyticsCrawler } from "./storefront-analytics.shared";

test("a burst of 100 analytics requests admits only one DB operation and never queues the others", async () => {
  const admission = createAnalyticsAdmission();
  let calls = 0;
  let finish!: () => void;
  const held = admission.run(() => { calls++; return new Promise<void>(resolve => { finish = resolve; }); });
  const burst = await Promise.allSettled(Array.from({ length: 99 }, () => admission.run(async () => { calls++; })));
  assert.equal(calls, 1);
  assert.ok(burst.every(result => result.status === "rejected" && result.reason instanceof AnalyticsBusyError));
  finish();
  await held;
  await admission.run(async () => { calls++; });
  assert.equal(calls, 2);
});

test("fast sequential requests are also limited; the window recovers without a timer or queue", async () => {
  let now = 100_000;
  const admission = createAnalyticsAdmission(() => now);
  for (let i = 0; i < 4; i++) await admission.run(async () => i);
  await assert.rejects(admission.run(async () => 5), AnalyticsBusyError);
  now += 999;
  await assert.rejects(admission.run(async () => 5), AnalyticsBusyError);
  now++;
  assert.equal(await admission.run(async () => "recovered"), "recovered");
});

test("DB pool failure opens a 10 second cooldown without calling the DB again", async () => {
  for (const code of ["P2024", "P2028", "P1001"]) {
    let now = 100_000;
    const admission = createAnalyticsAdmission(() => now);
    const failure = Object.assign(new Error("DB unavailable"), { code });
    await assert.rejects(admission.run(async () => { throw failure; }), error => error === failure);
    now += 9_999;
    let calls = 0;
    await assert.rejects(admission.run(async () => { calls++; }), AnalyticsBusyError);
    assert.equal(calls, 0);
    now++;
    await admission.run(async () => { calls++; });
    assert.equal(calls, 1);
  }
});

test("non-DB validation/rate failures release the slot without opening a DB circuit", async () => {
  const admission = createAnalyticsAdmission();
  await assert.rejects(admission.run(async () => { throw new Error("STOREFRONT_ANALYTICS_RATE_LIMITED"); }));
  assert.equal(await admission.run(async () => 1), 1);
});

test("declared crawlers are excluded from analytics while normal browsers are accepted", () => {
  for (const agent of ["meta-externalads/1.1", "META-EXTERNALAGENT/1.1", "facebookexternalhit/1.1", "Googlebot/2.1", "HeadlessChrome"]) {
    assert.equal(isAnalyticsCrawler(agent), true, agent);
  }
  assert.equal(isAnalyticsCrawler("Mozilla/5.0 Chrome/145.0 Safari/537.36"), false);
  assert.equal(isAnalyticsCrawler(null), false);
});
