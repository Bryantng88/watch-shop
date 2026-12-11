import assert from "node:assert/strict";
import test from "node:test";
import { createAnalyticsBatcher } from "./analytics-batch";

test("page-start session and product events share one request", async () => {
  const sent: string[][] = [];
  const enqueue = createAnalyticsBatcher<string>(async events => { sent.push(events); return true; }, 1);
  assert.deepEqual(await Promise.all([enqueue("session_started"), enqueue("product_viewed")]), [true, true]);
  assert.deepEqual(sent, [["session_started", "product_viewed"]]);
});
test("a browser event burst is bounded to ten pending entries and is not retried", async () => {
  let calls = 0;
  const enqueue = createAnalyticsBatcher<number>(async events => { calls++; assert.equal(events.length, 10); return false; }, 1);
  const accepted = await Promise.all(Array.from({length:100}, (_, index) => enqueue(index)));
  assert.ok(accepted.every(value => !value));
  assert.equal(calls, 1);
});
test("a network error resolves callers as unaccepted and does not prevent a later batch", async () => {
  let calls = 0;
  const enqueue = createAnalyticsBatcher(async () => { if (++calls === 1) throw Error("offline"); return true; }, 1);
  assert.equal(await enqueue("first"), false);
  assert.equal(await enqueue("second"), true);
  assert.equal(calls, 2);
});
