import assert from "node:assert/strict";
import {test} from "node:test";
import {workUpdateReceipts} from "./work-update-views.service";
import type {DB} from "@/server/db/client";
function fixture(allowed=true){
 const seen:string[]=[];
 const owner={id:"owner",name:"Owner",isActive:true},reader={id:"reader",name:"Reader",isActive:true};
 const task={id:"work",personalOwnerUserId:"owner",task:null,personalOwner:owner,personalShares:allowed?[{user:reader,userId:"reader",accessLevel:"VIEWER"}]:[],checklists:[],status:"TODO"};
 const db={
  $queryRaw:async()=>{seen.push("lock");return[]},
  taskItem:{findFirst:async()=>{seen.push("access");return task},findUniqueOrThrow:async()=>task},
  taskItemActivity:{findMany:async()=>[{id:"a",title:"Update",body:"body",metadataJson:{},actorUserId:"owner",updateViews:[]}]},
  user:{findFirst:async()=>null,findMany:async()=>[]},
  personalWorkUpdateView:{upsert:async()=>{seen.push("write");return {firstViewedAt:new Date("2026-12-13T00:00:00Z")}}},
 } as unknown as DB;return {db,seen};
}
test("receipt read performs no parent lock or view write",async()=>{
 const {db,seen}=fixture();const rows=await workUpdateReceipts({taskItemId:"work",activityIds:["a"]},{id:"reader"},db);
 assert.equal(rows[0].viewers[0].viewedAt,null);assert.deepEqual(seen,["access"]);
});
test("marking a view locks before checking current access",async()=>{
 const {db,seen}=fixture();const rows=await workUpdateReceipts({taskItemId:"work",activityIds:["a"],markViewed:true},{id:"reader"},db);
 assert.deepEqual(seen,["lock","access","write"]);assert.ok(rows[0].viewers[0].viewedAt);
});
test("revoked access and oversized batches cannot record views",async()=>{
 const {db,seen}=fixture(false);
 await assert.rejects(workUpdateReceipts({taskItemId:"work",activityIds:["a"],markViewed:true},{id:"reader"},db));assert.ok(!seen.includes("write"));
 await assert.rejects(workUpdateReceipts({taskItemId:"work",activityIds:Array(31).fill("a")},{id:"reader"},db));
});
