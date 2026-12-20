import assert from "node:assert/strict";
import test from "node:test";
import {buildWatchListBaseWhere} from "./watch-list.query";

test("unsold includes held and consigned stock while excluding sold; existing ready filter stays narrower",()=>{
 const unsold=JSON.stringify(buildWatchListBaseWhere({saleStatus:"UNSOLD",audienceSegment:"MEN"}));
 assert.ok(unsold.includes('"saleStage":{"not":"SOLD"}'));
 assert.ok(unsold.includes('"audienceSegment":"MEN"'));
 assert.ok(!unsold.includes('"HOLD"'));
 const ready=JSON.stringify(buildWatchListBaseWhere({saleStatus:"READY"}));
 assert.ok(ready.includes('"notIn":["HOLD","SOLD","CONSIGNED_TO"]'));
 assert.ok(JSON.stringify(buildWatchListBaseWhere({saleStatus:"SOLD"})).includes('"saleStage":"SOLD"'));
});
