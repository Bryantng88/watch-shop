import assert from "node:assert/strict";
import test from "node:test";
import { advanceStorefrontMonitor, monitorPushDisplay, storefrontSamplesSchema, type StorefrontMonitorState, type StorefrontSample } from "./storefront-monitor-state";

function sample(minute: number, status = 200, milliseconds = 100): StorefrontSample {
  return { observedAt: new Date(Date.UTC(2026, 11, 7, 12, minute)).toISOString(), results: [{ path: "/", status, milliseconds }, { path: "/products", status, milliseconds }] };
}
test("two bad samples create one incident; continuing failures do not spam; two good samples recover", () => {
  let state: StorefrontMonitorState | null = null;
  const events = [];
  for (const [minute, status] of [[0, 504], [1, 504], [2, 0], [3, 200], [4, 504], [5, 200], [6, 200], [7, 200]]) {
    const result = advanceStorefrontMonitor(state, sample(minute, status), `incident-${minute}`);
    state = result.state;
    if (result.event) events.push(result.event);
  }
  assert.deepEqual(events.map(event => [event.kind, event.incidentId]), [["FAILED", "incident-1"], ["RECOVERED", "incident-1"]]);
});
test("latency alone can trigger the alert, but one failure or widely spaced samples cannot", () => {
  const first = advanceStorefrontMonitor(null, sample(0, 200, 5_000), "first");
  assert.equal(first.event, null);
  assert.equal(advanceStorefrontMonitor(first.state, sample(1, 200, 5_000), "slow").event?.kind, "FAILED");
  assert.equal(advanceStorefrontMonitor(first.state, sample(5, 504), "gap").event, null);
});
test("duplicate/out-of-order/too-frequent samples cannot double count or reset a newer incident", () => {
  const first = advanceStorefrontMonitor(null, sample(1, 504), "first");
  for (const row of [sample(0), sample(1), { ...sample(1), observedAt: sample(1).observedAt.replace("00.000Z", "10.000Z") }]) {
    assert.deepEqual(advanceStorefrontMonitor(first.state, row, "duplicate"), { state: first.state, event: null });
  }
});
test("reports are bounded, fixed-path samples; arbitrary URLs and unbounded data are rejected", () => {
  assert.ok(storefrontSamplesSchema.safeParse([sample(0)]).success);
  assert.ok(!storefrontSamplesSchema.safeParse(Array.from({length:7}, () => sample(0))).success);
  assert.ok(!storefrontSamplesSchema.safeParse([{ ...sample(0), results: [{path:"http://private.internal/",status:200,milliseconds:1},sample(0).results[1]] }]).success);
});

test("streamed application errors reported with HTTP 200 still trigger the incident", () => {
  const first=sample(0);first.results[0].applicationError=true;
  const second=sample(1);second.results[1].applicationError=true;
  const state=advanceStorefrontMonitor(null,first,"first").state;
  assert.equal(advanceStorefrontMonitor(state,second,"streamed").event?.kind,"FAILED");
});
test("Ben push presentation requires a current ADMIN and the system monitor notification type", () => {
  const notification = { type: "SYSTEM_STOREFRONT_FAILED", title: "Website lỗi", message: "504" };
  assert.equal(monitorPushDisplay("SYSTEM_STOREFRONT", notification, false), null);
  assert.equal(monitorPushDisplay("UPDATED", notification, true), null);
  assert.equal(monitorPushDisplay("SYSTEM_STOREFRONT", { ...notification, type:"WORK_UPDATED" }, true), null);
  assert.deepEqual(monitorPushDisplay("SYSTEM_STOREFRONT", notification, true), {title:"Website lỗi",body:"504",actor:""});
});
