import test from "node:test";
import assert from "node:assert/strict";
import { mapWatchDetailToFormValues } from "./watch-form.mapper";

test("legacy storefront Cover is displayed even when ProductImage only contains INLINE", () => {
  const form = mapWatchDetailToFormValues({ storefrontImageKey: "legacy.jpg", images: [{ role: "INLINE", fileKey: "legacy.jpg" }] });
  assert.equal(form.media.coverImage?.key, "legacy.jpg");
  assert.equal(form.media.inlineImage?.key, "legacy.jpg");
});
test("explicit Cover retains precedence and no Cover is invented from an arbitrary inline image", () => {
  assert.equal(mapWatchDetailToFormValues({ storefrontImageKey: "legacy.jpg", images: [{ role: "COVER", fileKey: "cover.png" }] }).media.coverImage?.key, "cover.png");
  assert.equal(mapWatchDetailToFormValues({ images: [{ role: "INLINE", fileKey: "inline.jpg" }] }).media.coverImage, null);
});
