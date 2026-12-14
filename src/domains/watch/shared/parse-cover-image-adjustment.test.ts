import test from "node:test";
import assert from "node:assert/strict";
import { parseCoverImageAdjustment } from "./parse-cover-image-adjustment";
import { resolveSharpShadowSettings, sharpShadowControls } from "./sharp-shadow";

test("custom shadow controls survive adapters and bound untrusted values", () => {
  const adjustment = parseCoverImageAdjustment({ shadowMode: "soft", shadowDistance: 5.5, shadowBlur: 8, shadowOpacity: 28 })!;
  assert.deepEqual(sharpShadowControls(adjustment), { distance: 5.5, blur: 8, opacity: 28 });
  const rendered = resolveSharpShadowSettings(adjustment);
  assert.equal(rendered.ambientOffsetY / 6.4, 6.5);
  assert.equal(rendered.ambientBlur / 6.4, 8);
  assert.equal(rendered.ambientOpacity, 0.28);
  const bounded = parseCoverImageAdjustment({ shadowDistance: 999, shadowBlur: -10, shadowOpacity: Infinity })!;
  assert.equal(bounded.shadowDistance, 24);
  assert.equal(bounded.shadowBlur, 1);
  assert.equal(bounded.shadowOpacity, undefined);
  assert.equal(parseCoverImageAdjustment({})!.shadowDistance, undefined);
});

test("Cover adapters preserve valid orientation and bound untrusted geometry", () => {
  const adjustment = parseCoverImageAdjustment({ orientationDegrees: 90, rotationDegrees: -7, flipHorizontal: true, zoomPercent: 145, shadowMode: "soft" });
  assert.equal(adjustment?.orientationDegrees, 90); assert.equal(adjustment.rotationDegrees, -7);
  assert.equal(adjustment.flipHorizontal, true); assert.equal(adjustment.zoomPercent, 145);
  const bounded = parseCoverImageAdjustment({ orientationDegrees: 45, rotationDegrees: 999, zoomPercent: 999, horizontalOffsetPercent: -999, shadowMode: "invalid" });
  assert.equal(bounded?.orientationDegrees, 0); assert.equal(bounded.rotationDegrees, 15);
  assert.equal(bounded.zoomPercent, 200); assert.equal(bounded.horizontalOffsetPercent, -20);
  assert.equal(bounded.shadowMode, "soft"); assert.equal(parseCoverImageAdjustment(null), null);
});
