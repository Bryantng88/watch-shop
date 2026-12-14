import test from "node:test";
import assert from "node:assert/strict";
import { SHARP_SHADOW_COLOR, sharpShadowPreview } from "./sharp-shadow";

test("soft shadow stays close and slightly darker while other modes retain classic styling", () => {
  assert.equal(sharpShadowPreview("soft"), "drop-shadow(3px 4px 6px rgba(30,34,36,0.175))");
  assert.equal(sharpShadowPreview("hard"), "drop-shadow(7px 9px 5px rgba(30,34,36,0.28))");
  assert.equal(sharpShadowPreview("floating"), "drop-shadow(14px 18px 15px rgba(30,34,36,0.2))");
  assert.equal(sharpShadowPreview("none"), "none");
  assert.deepEqual(SHARP_SHADOW_COLOR, { r: 30, g: 34, b: 36 });
});
