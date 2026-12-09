import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
import {atomicProjectionUpdate} from '../src/domains/projection/server/projection-write.service';
import {ensureProjectionReady,readProjectionSourceFallback} from '../src/domains/projection/server/projection-read.service';
import {getProjectionBuilder} from '../src/domains/projection/server/projection.registry';
import {rebuildProjection} from '../src/domains/projection/server/projection.runner';

async function main(){
 if(process.env.PROJECTION_BATCH_TEST_DB!=='1'||!new URL(process.env.DATABASE_URL!).pathname.includes('test'))throw Error('Isolated test database required');
 const db=new PrismaClient(),reader=new PrismaClient();const key='atomic-test-'+randomUUID();
 const add=(client:typeof db,rowKey:string)=>client.projectionRecord.create({data:{projectionKey:key,projectionVersion:1,rowKey,dataJson:{rowKey}}});
 const builder=getProjectionBuilder('admin-dashboard-summary')!,original=builder.rebuild;
 try{
  await add(db,'old');
  let unblock!:()=>void,entered!:()=>void;
  const gate=new Promise<void>(resolve=>unblock=resolve),ready=new Promise<void>(resolve=>entered=resolve);
  const pending=atomicProjectionUpdate(db,key,async tx=>{
   await tx.projectionRecord.deleteMany({where:{projectionKey:key}});entered();await gate;
   await tx.projectionRecord.createMany({data:['new-1','new-2'].map(rowKey=>({projectionKey:key,projectionVersion:1,rowKey,dataJson:{rowKey}}))});
  });
  await ready;
  try{assert.deepEqual((await reader.projectionRecord.findMany({where:{projectionKey:key},select:{rowKey:true}})).map(row=>row.rowKey),['old']);}finally{unblock();}
  await pending;assert.equal(await reader.projectionRecord.count({where:{projectionKey:key}}),2);
  await assert.rejects(atomicProjectionUpdate(db,key,async tx=>{await tx.projectionRecord.deleteMany({where:{projectionKey:key}});throw Error('injected failure');}),/injected failure/);
  assert.equal(await reader.projectionRecord.count({where:{projectionKey:key}}),2);
  // Successful zero-row builds are ready; failure must roll back and be retryable.
  let builds=0;builder.rebuild=async(tx,context)=>{
   builds++;await tx.projectionRecord.create({data:{projectionKey:builder.key,projectionVersion:builder.version,rowKey:'test',dataJson:{}}});
   return {ok:true,status:'applied',projectionKey:builder.key,projectionVersion:builder.version,scope:context.scope,applied:1,skipped:0,failed:0};
  };
  await db.projectionRecord.deleteMany({where:{projectionKey:builder.key}});
  const readOnly=await ensureProjectionReady(db,builder.key,{bootstrapOnEmpty:false});assert.equal(readOnly.ready,false);assert.equal(builds,0);
  const results=await Promise.all(Array.from({length:20},()=>ensureProjectionReady(db,builder.key)));
  assert.ok(results.every(result=>result.ready));assert.equal(builds,1);
  // A separate client represents another process: it cannot reuse the first cache.
  assert.equal((await ensureProjectionReady(reader,builder.key)).ready,true);assert.equal(builds,1);
  const failedBuilder=async(tx:Parameters<NonNullable<typeof builder.rebuild>>[0],context:Parameters<NonNullable<typeof builder.rebuild>>[1])=>{
   await tx.projectionRecord.deleteMany({where:{projectionKey:builder.key}});
   return {ok:false,status:'failed' as const,projectionKey:builder.key,projectionVersion:builder.version,scope:context.scope,applied:0,skipped:0,failed:1,error:'returned failure'};
  };
  builder.rebuild=failedBuilder;assert.equal((await rebuildProjection(db,{projectionKey:builder.key})).ok,false);
  assert.equal(await reader.projectionRecord.count({where:{projectionKey:builder.key}}),1);
  let sourceReads=0;
  const source=()=>readProjectionSourceFallback(db,'test-source',async()=>{sourceReads++;return sourceReads;});
  assert.deepEqual(await Promise.all(Array.from({length:20},source)),Array(20).fill(1));
  assert.equal(await source(),2);
  // Separate clients also synchronize an absent store through the database lock.
  const other=new PrismaClient();
  try{
   await db.projectionRecord.deleteMany({where:{projectionKey:builder.key}});builder.rebuild=original;
   let concurrentBuilds=0;builder.rebuild=async(tx,context)=>{
    concurrentBuilds++;await tx.projectionRecord.create({data:{projectionKey:builder.key,projectionVersion:builder.version,rowKey:'test',dataJson:{}}});
    return {ok:true,status:'applied',projectionKey:builder.key,projectionVersion:builder.version,scope:context.scope,applied:1,skipped:0,failed:0};
   };
   const fresh=new PrismaClient();try{const concurrent=await Promise.all([ensureProjectionReady(other,builder.key),ensureProjectionReady(fresh,builder.key)]);assert.ok(concurrent.every(result=>result.ready));assert.equal(concurrentBuilds,1);}finally{await fresh.$disconnect();}
  }finally{await other.$disconnect();}
  console.log('PASS: old snapshot during rebuild, atomic publish/rollback, 20 readiness calls -> 1 bootstrap, read-only policy, client isolation and returned-failure rollback');
 }finally{builder.rebuild=original;await db.projectionRecord.deleteMany({where:{projectionKey:{in:[key,builder.key]}}});await db.$disconnect();await reader.$disconnect();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
