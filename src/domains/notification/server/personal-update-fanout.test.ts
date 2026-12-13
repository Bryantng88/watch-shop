import assert from "node:assert/strict";
import {test} from "node:test";
import {queuePersonalUpdate} from "./work-push.service";
import type {DB} from "@/server/db/client";
test("recipient expansion runs once, preserving entry-only scope and admin inclusion",async()=>{
 let adminReads=0;const notifications:{userId:string;metadata:{presentation:{scope:string;title:string}}}[]=[];
 const db={
  taskItem:{findUnique:async()=>({id:"w",title:"Private parent",personalWorkNumber:1,personalOwnerUserId:"owner",task:null,personalShares:[{userId:"reader"}]})},
  taskItemChecklist:{findFirst:async()=>({id:"entry",title:"Shared entry",personalShares:[{userId:"entry-reader"}]})},
  taskItemActivity:{findFirst:async()=>({actorUser:{name:"Actor"},body:"Update",title:"Cập nhật đầu việc",metadataJson:{}})},
  user:{findMany:async()=>{adminReads++;return[{id:"admin"}]},findFirst:async()=>({id:"active"})},
  notification:{upsert:async({create}:{create:{userId:string;metadata:{presentation:{scope:string;title:string}}}})=>notifications.push(create)},benPushSubscription:{findMany:async()=>[]},workPushDelivery:{createMany:async()=>{}},
 } as unknown as DB;
 await queuePersonalUpdate(db,{taskItemId:"w",checklistItemId:"entry",actorId:"owner",activityId:"activity"});
 assert.equal(adminReads,1);assert.deepEqual(notifications.map(n=>n.userId).sort(),["admin","entry-reader","reader"]);
 assert.equal(notifications.find(n=>n.userId==="entry-reader")!.metadata.presentation.scope,"ENTRY");
 assert.equal(notifications.find(n=>n.userId==="admin")!.metadata.presentation.scope,"FULL");
});
