import test from "node:test";
import assert from "node:assert/strict";
import { SHARP_SHADOW_COLOR, sharpShadowPreview } from "./sharp-shadow";

test("shadow recipes retain the pre-unification Sharp editor's visual settings", () => {
  assert.equal(sharpShadowPreview("soft"), "drop-shadow(8px 10px 10px rgba(30,34,36,0.16))");
  assert.equal(sharpShadowPreview("hard"), "drop-shadow(7px 9px 5px rgba(30,34,36,0.28))");
  assert.equal(sharpShadowPreview("floating"), "drop-shadow(14px 18px 15px rgba(30,34,36,0.2))");
  assert.equal(sharpShadowPreview("none"), "none");
  assert.deepEqual(SHARP_SHADOW_COLOR, { r: 30, g: 34, b: 36 });
});
