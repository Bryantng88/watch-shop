import assert from "node:assert/strict";
import {test} from "node:test";
import {inspectSource} from "./check-interaction-latency.mjs";
test("rejects explicit synchronous consumers in application callees",()=>{
 assert.equal(inspectSource(`runBusinessEventTransaction(save, {consumerMode: "inline"})`).length,1);
 assert.equal(inspectSource(`const opts={'consumerMode':'inline'}; runBusinessEventTransaction(save,opts)`).length,1);
 assert.equal(inspectSource(`runBusinessEventTransaction(save, {deferConsumers: work=>after(work)})`).length,0);
});
test("comments are not violations, receipt action polling is",()=>{
 assert.equal(inspectSource(`// consumerMode: "inline"`).length,0);
 assert.equal(inspectSource(`personalWorkUpdateReceiptsAction({})`,"PersonalWorkActivityCard.tsx").length,1);
});
