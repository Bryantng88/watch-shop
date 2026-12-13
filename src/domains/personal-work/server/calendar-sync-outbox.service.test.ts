import assert from "node:assert/strict";
import {test} from "node:test";
import {processPersonalCalendarSync} from "./calendar-sync-outbox.service";
import type {prisma} from "@/server/db/client";
function fixture(status="TODO"){
 let job:{userId:string;taskItemId:string;revision:number;attempts:number;leaseToken:string|null;leaseUntil:unknown;nextAttemptAt?:Date;lastErrorCode?:string}|null={userId:"u",taskItemId:"w",revision:1,attempts:0,leaseToken:"lease",leaseUntil:new Date()};
 const db={$queryRaw:async()=>job?[{...job}]:[],taskItem:{findUnique:async()=>({status,dueAt:new Date()})},personalCalendarSyncDelivery:{
  deleteMany:async({where}:{where:{revision?:number;leaseToken:string}})=>{if(job&&job.revision===where.revision&&job.leaseToken===where.leaseToken){job=null;return{count:1}}return{count:0}},
  updateMany:async({where,data}:{where:{revision?:number;leaseToken:string};data:Record<string,unknown>})=>{if(job&&job.leaseToken===where.leaseToken&&(where.revision===undefined||job.revision===where.revision))Object.assign(job,data);return{count:1}},
  count:async()=>job&&job.attempts>=8?1:0,
 }} as unknown as typeof prisma;
 return{db,get job(){return job},change:()=>{job!.revision++;job!.attempts=0}};
}
test("new mutation during Google call survives the old acknowledgement",async()=>{
 const f=fixture();await processPersonalCalendarSync(1,{db:f.db,canSync:async()=>true,sync:async()=>f.change(),remove:async()=>{throw Error("wrong branch")}});
 assert.equal(f.job?.revision,2);assert.equal(f.job?.leaseToken,null);assert.equal(f.job?.attempts,0);
});
test("provider failure retries with bounded delay and no provider error content",async()=>{
 const f=fixture();const before=Date.now();const result=await processPersonalCalendarSync(1,{db:f.db,canSync:async()=>true,sync:async()=>{throw Error("secret provider detail")},remove:async()=>{}});
 assert.equal(result.failed,1);assert.equal(f.job?.attempts,1);assert.ok(f.job!.nextAttemptAt!.getTime()>=before+30000);assert.equal(f.job?.lastErrorCode,"CALENDAR_SYNC_FAILED");
});
test("cancelled task deletes the remote event; successful job is acknowledged",async()=>{
 const f=fixture("CANCELLED");let removed=0;await processPersonalCalendarSync(1,{db:f.db,canSync:async()=>true,sync:async()=>{throw Error("must not recreate cancelled task")},remove:async()=>{removed++}});
 assert.equal(removed,1);assert.equal(f.job,null);
});

test("revoked access skips provider calls and acknowledges only its own revision",async()=>{
 const f=fixture();let calls=0;const result=await processPersonalCalendarSync(1,{db:f.db,canSync:async()=>false,sync:async()=>{calls++},remove:async()=>{calls++}});
 assert.equal(calls,0);assert.equal(result.skipped,1);assert.equal(f.job,null);
});
