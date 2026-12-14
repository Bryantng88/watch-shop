import assert from "node:assert/strict";
import test from "node:test";
import { scopedFlowPaymentFilters } from "./flow-payment-filters";
const financial = { status: "UNPAID", type: "EXPENSE", direction: "IN" };
const unfiltered = { status: "ALL", type: "ALL", direction: "ALL" };
test("stale payment filters cannot hide Media or other nonpayment flow items", () => {
  for (const key of ["media-production-flow", "technical-issue-flow", "shipment-operation-core-flow"]) {
    assert.deepEqual(scopedFlowPaymentFilters("OPERATION", key, financial), unfiltered);
  }
});
test("payment flow and legacy PAYMENT context retain financial filtering", () => {
  assert.deepEqual(scopedFlowPaymentFilters("OPERATION", "payment-collection-core-flow", financial), financial);
  assert.deepEqual(scopedFlowPaymentFilters("PAYMENT", null, financial), financial);
});
test("missing filters stay unfiltered", () => {
  assert.deepEqual(scopedFlowPaymentFilters("OPERATION", "payment-collection-core-flow", {}), unfiltered);
});

test("legacy generic flow payment filters remain supported", () => {
  assert.deepEqual(scopedFlowPaymentFilters("SALES", null, financial), financial);
  assert.deepEqual(scopedFlowPaymentFilters("MEDIA", null, financial), unfiltered);
  assert.deepEqual(scopedFlowPaymentFilters("TECHNICAL", null, financial), unfiltered);
});
