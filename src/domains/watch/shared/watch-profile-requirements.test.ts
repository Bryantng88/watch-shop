import assert from "node:assert/strict";
import test from "node:test";
import { WATCH_PROFILE_REQUIRED_LABELS, watchProfileIssues } from "./watch-profile-requirements";

const valid = () => ({ basic: { brandId: "brand", yearText: "1980s", style: "TOOL", movementType: "QUARTZ", postTargetIds: ["vintic"] }, spec: { model: "SilverWave", caseSizeMM: "34.5", caseShape: "SQUARE" } });

test("completion requires exactly the eight requested fields, without optional Reference/nickname/prices", () => {
  assert.deepEqual(watchProfileIssues(valid()), {});
  assert.deepEqual(Object.keys(watchProfileIssues({ basic: {}, spec: {} })), Object.keys(WATCH_PROFILE_REQUIRED_LABELS));
});
test("whitespace, missing targets, invalid classifications and nonpositive/nonfinite diameters cannot complete", () => {
  for (const basic of [{ brandId: " " }, { yearText: "\t" }, { style: "unknown" }, { movementType: "unknown" }, { postTargetIds: [] }, { postTargetIds: [" "] }]) {
    const input = valid(); Object.assign(input.basic, basic); assert(Object.keys(watchProfileIssues(input)).length);
  }
  for (const value of ["", " ", "0", "-1", "NaN", "Infinity", "34mm", "1e309"]) {
    const input = valid(); input.spec.caseSizeMM = value; assert(watchProfileIssues(input).caseSizeMM, value);
  }
  for (const spec of [{ model: " " }, { caseShape: "unknown" }]) {
    const input = valid(); Object.assign(input.spec, spec); assert(Object.keys(watchProfileIssues(input)).length);
  }
});
test("valid decimal database values and approximate years remain supported", () => {
  const input = valid();
  assert.deepEqual(watchProfileIssues({ ...input, spec: { ...input.spec, caseSizeMM: { toString: () => "34.00" } } }), {});
});
