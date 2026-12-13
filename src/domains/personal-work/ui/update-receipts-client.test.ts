import assert from "node:assert/strict";
import {test} from "node:test";
import {createReceiptBatcher} from "./update-receipts-client";
test("20 visible updates share one request and receive only their own result",async()=>{
 const calls:unknown[]=[];const load=createReceiptBatcher(async input=>{calls.push(input);return input.activityIds.map(activityId=>({activityId,viewers:[]}));},0);
 const results=await Promise.all(Array.from({length:20},(_,i)=>load("work",`a${i}`)));
 assert.equal(calls.length,1);assert.ok(results.every((rows,i)=>rows.length===1&&rows[0].activityId===`a${i}`));
});
test("work/mode are isolated, chunks <=30 and duplicate subscribers share a result",async()=>{
 const calls:{taskItemId:string;activityIds:string[];markViewed:boolean}[]=[];
 const load=createReceiptBatcher(async input=>{calls.push(input);return input.activityIds.map(activityId=>({activityId,viewers:[]}));},0);
 const pending=Array.from({length:65},(_,i)=>load("work",`a${i}`));pending.push(load("work","a0"),load("other","a0"),load("work","a0",true));
 await Promise.all(pending);assert.equal(calls.length,5);assert.ok(calls.every(c=>c.activityIds.length<=30));assert.equal(calls.filter(c=>c.markViewed).length,1);
});
test("failure rejects every subscriber and a retry starts a fresh request",async()=>{
 let fail=true;const load=createReceiptBatcher(async input=>{if(fail)throw Error("offline");return input.activityIds.map(activityId=>({activityId,viewers:[]}));},0);
 const results=await Promise.allSettled([load("w","a"),load("w","b")]);assert.ok(results.every(r=>r.status==="rejected"));fail=false;assert.equal((await load("w","a"))[0].activityId,"a");
});
