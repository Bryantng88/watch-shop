import assert from "node:assert/strict";
import test from "node:test";

import {
  DEFAULT_COVER_IMAGE_ADJUSTMENT,
  isReusableSharpCoverKey,
  isTransparentSharpCoverKey,
  sharpLayoutFromProcessedCover,
  sharpLayoutAfterLocalEdit,
  sharpAdjustmentAfterBackgroundRemoval,
} from "./cover-image-adjustment";

test("horizontal mirroring is opt-in for existing covers", () => {
  assert.equal(DEFAULT_COVER_IMAGE_ADJUSTMENT.flipHorizontal, false);
});

test("saved legacy and Sharp cover derivatives remain reusable after reload", () => {
  assert.equal(isReusableSharpCoverKey("media/objects/root/derivatives/cover-edit-a1.png"), true);
  assert.equal(isReusableSharpCoverKey("media/objects/root/derivatives/cover-sharp-b2.png"), true);
  assert.equal(isReusableSharpCoverKey("media/objects/root/derivatives/photoroom-result.png"), true);
  assert.equal(isReusableSharpCoverKey("media/objects/root/original/source.jpg"), false);
});

test("only cutout derivatives are treated as transparent Sharp sources", () => {
  assert.equal(isTransparentSharpCoverKey("media/objects/root/derivatives/cover-cutout-a1.png"), true);
  assert.equal(isTransparentSharpCoverKey("media/objects/root/derivatives/photoroom-cutout-b2.png"), true);
  assert.equal(isTransparentSharpCoverKey("media/objects/root/derivatives/cover-edit-c3.png"), false);
});

test("a fresh rembg result initializes Sharp from its alpha cutout with the basic 80% layout", () => {
  const layout = sharpLayoutFromProcessedCover("cover-edit-new.png", "cover-cutout-new.png");
  assert.equal(layout.baseKey, "cover-cutout-new.png");
  assert.equal(layout.adjustment.zoomPercent, 80);
  assert.equal(layout.adjustment.shadowMode, "soft");
});
test("repeated Sharp edits retain the cutout and absolute adjustments instead of flattening it", () => {
  const initial = sharpLayoutFromProcessedCover("cover-edit-new.png", "cover-cutout-new.png");
  const first = { ...initial.adjustment, zoomPercent: 110, rotationDegrees: 5 };
  const saved = sharpLayoutAfterLocalEdit(initial.baseKey, "cover-sharp-first.png", initial.adjustment, first);
  const transparent = { ...first, backgroundMode: "transparent" as const, zoomPercent: 90 };
  const next = sharpLayoutAfterLocalEdit(saved.baseKey, "cover-sharp-second.png", saved.baseAdjustment, transparent);
  assert.equal(next.baseKey, "cover-cutout-new.png");
  assert.deepEqual(next.adjustment, transparent);
  assert.deepEqual(next.baseAdjustment, initial.adjustment);
});
test("previously processed and opaque canvas results retain their geometry baseline", () => {
  const plus = { ...DEFAULT_COVER_IMAGE_ADJUSTMENT, zoomPercent: 120 };
  assert.deepEqual(sharpLayoutFromProcessedCover("photoroom-output.png", null, plus), { baseKey: "photoroom-output.png", adjustment: plus });
  const saved = sharpLayoutAfterLocalEdit("canva.jpg", "cover-sharp-new.png", DEFAULT_COVER_IMAGE_ADJUSTMENT, plus);
  assert.equal(saved.baseKey, "canva.jpg");
  assert.deepEqual(saved.adjustment, plus);
  assert.deepEqual(saved.baseAdjustment, DEFAULT_COVER_IMAGE_ADJUSTMENT);
});

test("background removal preserves rotation, flip, zoom, alignment and offsets", () => {
  const before = { ...DEFAULT_COVER_IMAGE_ADJUSTMENT, orientationDegrees: 90 as const, rotationDegrees: -7, flipHorizontal: true, zoomPercent: 145, horizontalAlignment: "right" as const, horizontalOffsetPercent: 8, shadowMode: "none" as const };
  const after = sharpAdjustmentAfterBackgroundRemoval(before, false);
  assert.deepEqual(after, { ...before, shadowMode: "soft" });
  assert.deepEqual(sharpAdjustmentAfterBackgroundRemoval(after, true), after);
  assert.equal(sharpAdjustmentAfterBackgroundRemoval(DEFAULT_COVER_IMAGE_ADJUSTMENT, false).zoomPercent, 80);
});
