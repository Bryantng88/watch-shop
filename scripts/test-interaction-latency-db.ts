import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {test} from "node:test";
import {PrismaClient} from "@prisma/client";
import {enqueueLinkedCalendarSync} from "../src/domains/personal-work/server/calendar-sync-outbox.repo";
import {claimBusinessEventConsumerDeliveries} from "../src/domains/event/delivery/business-event-consumer-delivery.repo";
import {processPersonalCalendarSync} from "../src/domains/personal-work/server/calendar-sync-outbox.service";
const raw=process.env.CALENDAR_TEST_DATABASE_URL;
test("Calendar durable delivery on isolated PostgreSQL",{skip:!raw},async t=>{
 const url=new URL(raw!);
 assert.ok(["localhost","127.0.0.1"].includes(url.hostname)&&url.pathname==="/calendar_outbox_test","Refuse anything except the dedicated local test database");
 const schema="interaction_"+Date.now().toString(36);assert.match(schema,/^interaction_[a-z0-9]+$/);
 const bootstrap=new PrismaClient({datasources:{db:{url:url.toString()}}});
 await bootstrap.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
 url.searchParams.set("schema",schema);url.searchParams.set("connection_limit","3");
 const db=new PrismaClient({datasources:{db:{url:url.toString()}}});
 try{
  assert.equal((await db.$queryRaw<{current_schema:string}[]>`SELECT current_schema()`)[0].current_schema,schema);
  await db.$executeRawUnsafe(`CREATE TABLE "TaskItem" ("id" TEXT PRIMARY KEY,"status" TEXT NOT NULL,"dueAt" TIMESTAMP(3),"title" TEXT)`);
  await db.$executeRawUnsafe(`CREATE TABLE "PersonalTaskCalendarLink" ("userId" TEXT,"taskItemId" TEXT,UNIQUE("userId","taskItemId"))`);
  const migration=await readFile(new URL("../prisma/migrations/20261213090000_personal_calendar_sync_outbox/migration.sql",import.meta.url),"utf8");
  for(const sql of migration.split(";").map(s=>s.trim()).filter(Boolean))await db.$executeRawUnsafe(sql);
  await db.$executeRaw`INSERT INTO "TaskItem" (id,status,"dueAt",title) VALUES ('w','TODO',CURRENT_TIMESTAMP,'original')`;
  await db.$executeRaw`INSERT INTO "PersonalTaskCalendarLink" ("userId","taskItemId") VALUES ('u','w')`;
  const workerPorts={db,canSync:async()=>true};
  await t.test("required projection barriers never claim timeline or notification",async()=>{
   await db.$executeRawUnsafe(`CREATE TABLE "BusinessEventConsumerDelivery" (
    id TEXT PRIMARY KEY,"consumerKey" TEXT,"operationKey" TEXT,status TEXT DEFAULT 'PENDING',attempts INTEGER DEFAULT 0,
    "nextAttemptAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,"createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,"lockedAt" TIMESTAMP,"lastError" TEXT)`);
   for(const key of ["coordination","workflow","timeline","notification"])await db.$executeRaw`INSERT INTO "BusinessEventConsumerDelivery" (id,"consumerKey","operationKey") VALUES (${key},${key},'operation')`;
   const first=await claimBusinessEventConsumerDeliveries(db,{operationKey:"operation",barriersOnly:true});assert.deepEqual(first.map(row=>row.consumerKey),["coordination"]);
   await db.$executeRaw`UPDATE "BusinessEventConsumerDelivery" SET status='SUCCEEDED' WHERE id='coordination'`;
   const second=await claimBusinessEventConsumerDeliveries(db,{operationKey:"operation",barriersOnly:true});assert.deepEqual(second.map(row=>row.consumerKey),["workflow"]);
   await db.$executeRaw`UPDATE "BusinessEventConsumerDelivery" SET status='SUCCEEDED' WHERE id='workflow'`;
   assert.equal((await claimBusinessEventConsumerDeliveries(db,{operationKey:"operation",barriersOnly:true})).length,0);
   assert.deepEqual((await claimBusinessEventConsumerDeliveries(db,{operationKey:"operation"})).map(row=>row.consumerKey).sort(),["notification","timeline"]);
  });
  await t.test("business change and enqueue roll back together",async()=>{
   await assert.rejects(db.$transaction(async tx=>{await tx.$executeRaw`UPDATE "TaskItem" SET title='changed' WHERE id='w'`;await enqueueLinkedCalendarSync(tx,"w");throw Error("rollback");}));
   assert.equal((await db.$queryRaw<{title:string}[]>`SELECT title FROM "TaskItem" WHERE id='w'`)[0].title,"original");assert.equal(await db.personalCalendarSyncDelivery.count(),0);
  });
  await t.test("coalescing, concurrent claim and newer revision acknowledgement",async()=>{
   await enqueueLinkedCalendarSync(db,"w");await enqueueLinkedCalendarSync(db,"w");assert.equal((await db.personalCalendarSyncDelivery.findFirstOrThrow()).revision,2);
   let start!:()=>void,release!:()=>void;const started=new Promise<void>(r=>start=r),gate=new Promise<void>(r=>release=r);
   const processing=processPersonalCalendarSync(1,{...workerPorts,sync:async()=>{start();await gate;},remove:async()=>{throw Error("unexpected remove")}});
   await started;
   const duplicate=await processPersonalCalendarSync(1,{...workerPorts,sync:async()=>{throw Error("duplicate")},remove:async()=>{}});assert.equal(duplicate.claimed,0);
   await enqueueLinkedCalendarSync(db,"w");release();await processing;
   const pending=await db.personalCalendarSyncDelivery.findFirstOrThrow();assert.equal(pending.revision,3);assert.equal(pending.leaseToken,null);
   await processPersonalCalendarSync(1,{...workerPorts,sync:async()=>{},remove:async()=>{}});assert.equal(await db.personalCalendarSyncDelivery.count(),0);
  });
  await t.test("abandoned lease can be reclaimed; retries stop after eight failures",async()=>{
   await enqueueLinkedCalendarSync(db,"w");await db.personalCalendarSyncDelivery.updateMany({data:{leaseToken:"crashed-worker",leaseUntil:new Date(0),attempts:7}});
   const result=await processPersonalCalendarSync(1,{...workerPorts,sync:async()=>{throw Error("offline")},remove:async()=>{}});assert.equal(result.dead,1);
   assert.equal((await processPersonalCalendarSync(1,{...workerPorts,sync:async()=>{},remove:async()=>{}})).claimed,0);
   await enqueueLinkedCalendarSync(db,"w");assert.equal((await db.personalCalendarSyncDelivery.findFirstOrThrow()).attempts,0);
  });
  await t.test("cancel cleanup cannot recreate Google event and link deletion cascades delivery",async()=>{
   await db.$executeRaw`UPDATE "TaskItem" SET status='CANCELLED' WHERE id='w'`;
   let removed=0;await processPersonalCalendarSync(1,{...workerPorts,sync:async()=>{throw Error("cancel must never sync")},remove:async()=>{removed++;await db.$executeRaw`DELETE FROM "PersonalTaskCalendarLink" WHERE "userId"='u' AND "taskItemId"='w'`;}});
   assert.equal(removed,1);assert.equal(await db.personalCalendarSyncDelivery.count(),0);
  });
 }finally{
  await db.$disconnect();await bootstrap.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);await bootstrap.$disconnect();
 }
});
