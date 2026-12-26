import assert from "node:assert/strict";
import test from "node:test";
import {deliverWorkPushBatch} from "./work-push-batch";

test("a blocked provider does not block other recipients and concurrency stays at four", async()=>{
  let release!:()=>void;
  const blocked=new Promise<void>(resolve=>{release=resolve;});
  const completed:number[]=[];let active=0,max=0;
  const pending=deliverWorkPushBatch([0,1,2,3,4,5,6],async row=>{
    active++;max=Math.max(max,active);
    if(row===0)await blocked;else await Promise.resolve();
    completed.push(row);active--;
  },String);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(completed,[1,2,3,4,5,6]);
  release();await pending;
  assert.equal(max,4);assert.equal(new Set(completed).size,7);assert.equal(active,0);
});

test("a database failure waits for started lanes and leaves unstarted rows for durable retry",async()=>{
  let release!:()=>void;
  const blocked=new Promise<void>(resolve=>{release=resolve;});
  const started:number[]=[];let settled=false;
  const pending=deliverWorkPushBatch([0,1,2,3,4],async row=>{
    started.push(row);if(row===0)throw Error("synthetic claim failure");if(row===1)await blocked;
  },String);
  void pending.catch(()=>{settled=true;});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(settled,false);assert.deepEqual(started,[0,1,2,3]);
  release();await assert.rejects(pending,/synthetic claim failure/);
  await deliverWorkPushBatch([],async()=>assert.fail("empty batch"),String);
});


test("keeps a device FIFO without blocking other device queues",async()=>{
 let release!:()=>void;const blocked=new Promise<void>(resolve=>{release=resolve;});
 const completed:number[]=[];
 const rows=[{id:1,endpoint:"a"},{id:2,endpoint:"a"},{id:3,endpoint:"b"},{id:4,endpoint:"c"},{id:5,endpoint:"d"},{id:6,endpoint:"e"}];
 const work=deliverWorkPushBatch(rows,async row=>{if(row.id===1)await blocked;completed.push(row.id);},row=>row.endpoint);
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(completed,[3,4,5,6]);release();await work;assert.deepEqual(completed,[3,4,5,6,1,2]);
});
