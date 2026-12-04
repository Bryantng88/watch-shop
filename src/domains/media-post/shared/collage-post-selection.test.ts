import assert from "node:assert/strict";
import test from "node:test";
import { canAddCollageSources, collagePostSelection, collageSourceCandidates } from "./collage-post-selection";

test("composite leads the carousel, source order is preserved, and each image appears once", () => {
  const collage = { key: "composite", name: "Vintic" };
  const result = collagePostSelection(collage, [{ key: "b" }, { key: "a" }, { key: "new" }], [{ key: "a" }, { key: "other" }, { key: "b" }]);
  assert.deepEqual(result.map(image => image.key), ["composite", "b", "a", "new", "other"]);
  assert.deepEqual(collagePostSelection(collage, [{ key: "a" }], result).map(image => image.key), ["composite", "a", "b", "new", "other"]);
});
test("the existing 20-photo limit accounts for newly included sources without dropping assets", () => {
  const keys = Array.from({ length: 19 }, (_, i) => String(i));
  assert.equal(canAddCollageSources(keys, keys.slice(0, 9)), true);
  assert.equal(canAddCollageSources(keys, ["new"]), false);
  assert.equal(canAddCollageSources([], Array.from({ length: 9 }, (_, i) => String(i))), true);
  assert.throws(() => collagePostSelection({ key: "composite" }, [{ key: "new" }], keys.map(key => ({ key }))));
});

test("reopening a saved post defaults to individual photos, not the previous composite", () => {
  const sources = Array.from({ length: 6 }, (_, i) => ({ key: String(i) }));
  const cover = { key: "media/posts/p/objects/id/derivatives/collage-v1-abcdef.jpg" };
  assert.deepEqual(collageSourceCandidates([cover, ...sources]), sources);
});
