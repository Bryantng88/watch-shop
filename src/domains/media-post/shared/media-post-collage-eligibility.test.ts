import assert from "node:assert/strict";
import test from "node:test";
import { isMultiWatchThemePost } from "./media-post-collage-eligibility";

test("only themed posts with multiple distinct live watch links can compose collages", () => {
  const theme = { theme: { label: "Seiko vintage", filters: {} } };
  const watches = [{ watchId: "w1" }, { watchId: "w2" }];
  assert.equal(isMultiWatchThemePost(theme, watches), true);
  for (const content of [null, {}, { theme: null }, { theme: [] }, { theme: { label: " " } }]) assert.equal(isMultiWatchThemePost(content, watches), false);
  for (const links of [[], [{ watchId: "w1" }], [{ watchId: "w1" }, { watchId: "w1" }]]) assert.equal(isMultiWatchThemePost(theme, links), false);
  assert.equal(isMultiWatchThemePost({ ...theme, watchSnapshot: watches }, []), false, "old snapshots do not grant eligibility");
  assert.equal(isMultiWatchThemePost({ title: "Bài viết theo chủ đề" }, watches), false, "title is not a post kind");
});
