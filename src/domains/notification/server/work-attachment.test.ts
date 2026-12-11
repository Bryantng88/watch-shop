import assert from "node:assert/strict";
import {test} from "node:test";
import type {DB} from "@/server/db/client";
import {queueWorkAttachment} from "./work-push.service";

function fixture(kind="image",entryId?:string){
 const shares=(...ids:string[])=>ids.map(userId=>({userId}));
 const item={id:"work",title:"Private parent",personalWorkNumber:56,personalOwnerUserId:"owner",task:null,personalShares:shares("viewer","owner","disabled"),checklists:[{id:"entry-a",title:"Shared entry",personalShares:shares("partial","viewer")},{id:"entry-b",title:"Private sibling",personalShares:shares("sibling")}]};
 const records=new Map<string,Record<string,unknown>>(),deliveries=new Map<string,Record<string,unknown>>();
 const db={
  taskItem:{findUniqueOrThrow:async()=>item},
  taskItemActivity:{findFirstOrThrow:async()=>({id:"activity",actorUser:{name:"Uploader"},body:"Evidence.pdf",metadataJson:{attachmentId:"binding",attachmentKind:kind,...(entryId?{checklistItemId:entryId}:{})}})},
  user:{findMany:async()=>[{id:"admin"}],findFirst:async({where}:{where:{id:string}})=>where.id==="disabled"?null:{id:where.id}},
  notification:{upsert:async({where,create}:{where:{dedupeKey:string};create:Record<string,unknown>})=>{if(!records.has(where.dedupeKey))records.set(where.dedupeKey,create);}},
  benPushSubscription:{findMany:async({where}:{where:{userId:string}})=>[{endpoint:`https://push.example.invalid/${where.userId}`,updatedAt:new Date(0)}]},
  workPushDelivery:{createMany:async({data}:{data:Record<string,unknown>[]})=>{for(const row of data)deliveries.set(`${row.notificationKey}:${row.endpoint}`,row);}},
 } as unknown as DB;
 return {db,records,deliveries,input:{taskItemId:"work",checklistItemId:entryId,actorId:"owner",activityId:"activity"}};
}

test("common attachments notify active full and child readers once, with scoped titles and Ben outbox",async()=>{
 const f=fixture();await queueWorkAttachment(f.db,f.input);await queueWorkAttachment(f.db,f.input);
 assert.deepEqual([...f.records.values()].map(row=>row.userId).sort(),["admin","partial","sibling","viewer"]);
 assert.equal(f.deliveries.size,4);
 const partial=f.records.get("work:UPDATED:activity:partial")!;
 assert.equal(partial.message,"Shared entry");assert.doesNotMatch(JSON.stringify(partial),/Private parent|Private sibling/);
 const metadata=partial.metadata as {route:string;presentation:{scope:string;body:string}};
 assert.equal(metadata.presentation.scope,"ENTRY");assert.match(metadata.route,/entry=entry-a/);assert.match(metadata.presentation.body,/Uploader đính kèm ảnh.*Evidence.pdf/);
});

test("entry document excludes sibling recipients, while uploader ADMIN still receives it",async()=>{
 const f=fixture("document","entry-a");await queueWorkAttachment(f.db,{...f.input,actorId:"admin"});
 assert.deepEqual([...f.records.values()].map(row=>row.userId).sort(),["admin","owner","partial","viewer"]);
 assert.match(JSON.stringify(f.records.get("work:UPDATED:activity:partial")),/đính kèm tài liệu vào “Shared entry”/);
 assert.equal(f.deliveries.size,4);
});

test("mismatched activity scope cannot enqueue attachment notifications",async()=>{
 const f=fixture("document","entry-a");
 await assert.rejects(queueWorkAttachment(f.db,{...f.input,checklistItemId:"entry-b"}),/Invalid attachment activity/);
 assert.equal(f.records.size,0);assert.equal(f.deliveries.size,0);
});
