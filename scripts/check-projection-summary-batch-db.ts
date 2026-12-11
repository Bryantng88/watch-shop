import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {prisma} from '../src/server/db/client';
import {processPendingProjectionDeliveries,processProjectionDelivery} from '../src/domains/projection/server/projection-delivery.service';

async function main(){
 if(process.env.PROJECTION_BATCH_TEST_DB!=='1'||!new URL(process.env.DATABASE_URL!).pathname.includes('test'))throw Error('Isolated test database required');
 const prefix='projection-batch-'+randomUUID();
 await prisma.$executeRawUnsafe('CREATE TABLE "ProjectionBatchTestWrites" ("key" text)');
 await prisma.$executeRawUnsafe(`CREATE FUNCTION projection_batch_test_write() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NEW."projectionKey" IN ('admin-dashboard-summary','finance-report') THEN INSERT INTO "ProjectionBatchTestWrites" VALUES (NEW."projectionKey"); END IF; RETURN NEW; END $$`);
 await prisma.$executeRawUnsafe('CREATE TRIGGER projection_batch_test_write AFTER INSERT OR UPDATE ON "ProjectionRecord" FOR EACH ROW EXECUTE FUNCTION projection_batch_test_write()');
 const seed=async(count:number)=>{
  const keys=Array.from({length:count},()=>prefix+'-'+randomUUID());
  await prisma.projectionEventDelivery.createMany({data:keys.map(key=>({idempotencyKey:key,eventKey:'payment.created',targetType:'PAYMENT',targetId:key,payloadJson:{},status:'PENDING'}))});return keys;
 };
 const counts=async()=>prisma.$queryRaw<Array<{key:string;count:number}>>`SELECT "key",COUNT(*)::int AS count FROM "ProjectionBatchTestWrites" GROUP BY "key" ORDER BY "key"`;
 const expected=[{key:'admin-dashboard-summary',count:1},{key:'finance-report',count:1}];
 try{
  const keys=await seed(20);
  await prisma.projectionEventDelivery.create({data:{idempotencyKey:prefix+'-blocked',eventKey:'payment.created',targetType:'PAYMENT',targetId:prefix,status:'BLOCKED'}});
  const result=await processPendingProjectionDeliveries({db:prisma,limit:20,concurrency:4});
  assert.equal(result.succeeded,20,JSON.stringify(result));assert.deepEqual(await counts(),expected);
  assert.equal(await prisma.projectionEventDelivery.count({where:{idempotencyKey:{in:keys},status:'SUCCEEDED'}}),20);
  assert.equal((await prisma.projectionEventDelivery.findUniqueOrThrow({where:{idempotencyKey:prefix+'-blocked'}})).status,'BLOCKED');
  await prisma.$executeRawUnsafe('TRUNCATE "ProjectionBatchTestWrites"');
  const immediate=await seed(20);const direct=await processProjectionDelivery(immediate[0],{db:prisma});assert.equal(direct.result?.ok,true);assert.deepEqual(await counts(),expected);
  // A global-summary write failure must keep every affected delivery retryable.
  await prisma.$executeRawUnsafe(`CREATE FUNCTION projection_batch_test_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."projectionKey"='finance-report' THEN RAISE EXCEPTION 'injected finance failure'; END IF; RETURN NEW; END $$`);
  await prisma.$executeRawUnsafe('CREATE TRIGGER projection_batch_test_fail BEFORE INSERT OR UPDATE ON "ProjectionRecord" FOR EACH ROW EXECUTE FUNCTION projection_batch_test_fail()');
  const retryKeys=await seed(3);const failed=await processPendingProjectionDeliveries({db:prisma,limit:3});assert.equal(failed.failed,3,JSON.stringify(failed));
  assert.equal(await prisma.projectionEventDelivery.count({where:{idempotencyKey:{in:retryKeys},status:'FAILED',completedAt:null}}),3);
  await prisma.$executeRawUnsafe('DROP TRIGGER projection_batch_test_fail ON "ProjectionRecord"');
  await prisma.projectionEventDelivery.updateMany({where:{idempotencyKey:{in:retryKeys}},data:{nextAttemptAt:new Date(0)}});
  const retried=await processPendingProjectionDeliveries({db:prisma,limit:3});assert.equal(retried.succeeded,3,JSON.stringify(retried));
  console.log('PASS: 20 events => one dashboard + one finance write; direct drain, blocked barrier, summary failure and durable retry');
 }finally{
  await prisma.$executeRawUnsafe('DROP TRIGGER IF EXISTS projection_batch_test_fail ON "ProjectionRecord"');
  await prisma.$executeRawUnsafe('DROP FUNCTION IF EXISTS projection_batch_test_fail()');
  await prisma.$executeRawUnsafe('DROP TRIGGER IF EXISTS projection_batch_test_write ON "ProjectionRecord"');
  await prisma.$executeRawUnsafe('DROP FUNCTION IF EXISTS projection_batch_test_write()');
  await prisma.$executeRawUnsafe('DROP TABLE IF EXISTS "ProjectionBatchTestWrites"');
  await prisma.projectionEventDelivery.deleteMany({where:{idempotencyKey:{startsWith:prefix}}});
 }
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>prisma.$disconnect());
