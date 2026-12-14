import test from "node:test";
import assert from "node:assert/strict";
import { parseCoverImageAdjustment } from "./parse-cover-image-adjustment";

test("Cover adapters preserve valid orientation and bound untrusted geometry", () => {
  const adjustment = parseCoverImageAdjustment({ orientationDegrees: 90, rotationDegrees: -7, flipHorizontal: true, zoomPercent: 145, shadowMode: "soft" });
  assert.equal(adjustment?.orientationDegrees, 90); assert.equal(adjustment.rotationDegrees, -7);
  assert.equal(adjustment.flipHorizontal, true); assert.equal(adjustment.zoomPercent, 145);
  const bounded = parseCoverImageAdjustment({ orientationDegrees: 45, rotationDegrees: 999, zoomPercent: 999, horizontalOffsetPercent: -999, shadowMode: "invalid" });
  assert.equal(bounded?.orientationDegrees, 0); assert.equal(bounded.rotationDegrees, 15);
  assert.equal(bounded.zoomPercent, 200); assert.equal(bounded.horizontalOffsetPercent, -20);
  assert.equal(bounded.shadowMode, "soft"); assert.equal(parseCoverImageAdjustment(null), null);
});
