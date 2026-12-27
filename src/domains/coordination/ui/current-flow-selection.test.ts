import assert from "node:assert/strict";
import test from "node:test";
import { currentFlowSelection } from "./current-flow-selection";

test("bulk ignores five old photography selections after they move out of the list", () => {
  const selected = ["citizen", "hamilton", "omega", "leman", "waltham"];
  const photography = [{ id: "untitled" }, { id: "omega-other" }, { id: "wyler" }, { id: "seiko" }];
  assert.deepEqual(currentFlowSelection(photography, selected), []);
});

test("a retained row uses the new workflow actions rather than its selected snapshot", () => {
  const oldRow = { id: "watch", actions: ["start-work"] };
  const refreshedRow = { id: "watch", actions: ["submit-review"] };
  const result = currentFlowSelection([refreshedRow], [oldRow.id]);
  assert.equal(result[0], refreshedRow);
  assert.deepEqual(result[0].actions, ["submit-review"]);
});

test("filtering or paging cannot submit hidden rows and duplicate IDs run once", () => {
  const visible = [{ id: "current" }];
  assert.deepEqual(currentFlowSelection(visible, ["hidden", "current", "current"]), visible);
  assert.deepEqual(currentFlowSelection([], ["current"]), []);
});
