import assert from "node:assert/strict";
import test from "node:test";
import { watchPreviewFacts, watchPreviewStatus } from "./watch-preview-labels";

test("watch preview translates lifecycle labels without hiding unknown states", () => {
  assert.equal(watchPreviewStatus("SOLD"), "\u0110\u00e3 b\u00e1n");
  assert.equal(watchPreviewStatus("OUT_OF_STOCK"), "\u0110\u00e3 xu\u1ea5t kho");
  assert.equal(watchPreviewStatus("FUTURE_STATE"), "FUTURE_STATE");
});

test("watch preview removes duplicated header statuses and preserves links and missing facts", () => {
  assert.deepEqual(watchPreviewFacts([
    {label:"Brand",value:"Omega",href:"/brands/omega"},
    {label:"Product status",value:"SOLD"},
    {label:"Sale stage",value:"SOLD"},
    {label:"Stock stage",value:null},
  ], "SOLD"), [
    {label:"Th\u01b0\u01a1ng hi\u1ec7u",value:"Omega",href:"/brands/omega"},
    {label:"T\u1ed3n kho",value:null},
  ]);
  assert.equal(watchPreviewFacts([{label:"Product status",value:"DRAFT"}],"SOLD").length,1);
  assert.deepEqual(watchPreviewFacts(),[]);
});
