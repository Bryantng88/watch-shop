import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildProjectionBatch} from './projection-batch';
test('20 events update every entity but compute each global summary only once after entity completion',async()=>{
 const rows=Array.from({length:20},(_,id)=>({id}));const entities=new Set<number>(),summaries:string[]=[];
 const failures=await buildProjectionBatch(rows,{concurrency:4,summaryKeys:()=>['dashboard','finance'],build:async(row,options)=>{
  if(options.onlyProjectionKeys){assert.equal(entities.size,20);summaries.push(...options.onlyProjectionKeys);}
  else {assert.deepEqual(options.skipProjectionKeys,['dashboard','finance']);entities.add(row.id);}
 }});assert.equal(failures.size,0);assert.deepEqual(summaries,['dashboard','finance']);
});
test('summary failure fails all dependent deliveries while unrelated deliveries can succeed',async()=>{
 const rows=[{id:1,keys:['finance']},{id:2,keys:['finance']},{id:3,keys:[]}];
 const error=new Error('database unavailable');
 const failures=await buildProjectionBatch(rows,{concurrency:2,summaryKeys:row=>row.keys,build:async(_,options)=>{if(options.onlyProjectionKeys)throw error;}});
 assert.equal(failures.get(rows[0]),error);assert.equal(failures.get(rows[1]),error);assert.equal(failures.has(rows[2]),false);
});
test('failed entity is retried rather than acknowledged by another event summary; retry rebuilds',async()=>{
 const rows=[1,2];let fail=true,summaryBuilds=0;
 const build=async(row:number,options:{onlyProjectionKeys?:string[]})=>{if(options.onlyProjectionKeys)summaryBuilds++;else if(row===1&&fail)throw Error('entity failed');};
 const failures=await buildProjectionBatch(rows,{concurrency:2,summaryKeys:()=>['dashboard'],build});assert.equal(failures.has(1),true);assert.equal(failures.has(2),false);
 fail=false;const retry=await buildProjectionBatch([1],{concurrency:2,summaryKeys:()=>['dashboard'],build});assert.equal(retry.size,0);assert.equal(summaryBuilds,2);
});
