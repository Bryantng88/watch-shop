import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createPersonalWorkItem } from "../src/domains/personal-work/server/personal-work.service";
import {processPersonalCalendarSync} from "../src/domains/personal-work/server/calendar-sync-outbox.service";
import { updatePersonalWorkWithCalendar, finalizePersonalWorkWithCalendar } from "../src/domains/personal-work/server/personal-work-calendar-mutations";
import { prisma } from "../src/server/db/client";
import { encryptCalendarToken } from "../src/domains/personal-work/server/google-calendar-crypto";
import { syncPersonalTaskToGoogle, listPersonalGoogleCalendarEvents } from "../src/domains/personal-work/server/google-calendar.service";
import { sendAssistant, assistantWorker, listAssistant, approveAssistantPersonalWork } from "../src/domains/ai-assistant/server/service";
import type { PersonalWorkPlan } from "../src/domains/ai-assistant/personal-work-contract";

async function main() {
  const db = new URL(process.env.DATABASE_URL || "");
  assert.equal(db.hostname, "127.0.0.1");
  assert.equal(db.pathname, "/personal_codex_test");
  assert.equal(await prisma.customerAssistantConversation.count({ where: { status: { in: ["QUEUED", "RUNNING"] } } }), 0);
  const suffix = randomUUID();
  for (const code of ["TASK_VIEW", "TASK_MANAGE"])
    await prisma.permission.upsert({ where: { code }, create: { code }, update: {} });
  const role = await prisma.role.create({ data: { name: `calendar-fixture-${suffix}`, permissions: { connect: [{ code: "TASK_VIEW" }, { code: "TASK_MANAGE" }] } } });
  const users = await Promise.all(["owner", "assignee", "viewer"].map(name => prisma.user.create({ data: {
    email: `calendar-${name}-${suffix}@example.invalid`, name: `Synthetic ${name}`, roles: { connect: { id: role.id } },
  } })));
  const [owner, assignee, viewer] = users;
  const oldFetch = globalThis.fetch;
  const events = new Map<string, Record<string, unknown>>();
  let googleCalls = 0;
  const fail = new Set<string>();
  const loseResponse = new Set<string>();
  // No real Google/model request can escape this fixture.
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.origin, "https://www.googleapis.com");
    const match = url.pathname.match(/^\/calendar\/v3\/calendars\/([^/]+)\/events(?:\/([^/]+))?$/);
    assert.ok(match, "Only fixture Google event calls are allowed");
    googleCalls++;
    const calendar = decodeURIComponent(match[1]);
    if (fail.has(calendar)) return new Response(null, { status: 503 });
    const method = init?.method || "GET";
    if (method === "GET" && !match[2]) return Response.json({ items: [...events].filter(([key]) => key.startsWith(calendar + ":")).map(([key, event]) => ({ ...event, id: key.slice(calendar.length + 1) })) });
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    const id = match[2] || body?.id;
    const key = `${calendar}:${id}`;
    if (method === "POST") {
      if (events.has(key)) return new Response(null, { status: 409 });
      events.set(key, body);
      if (loseResponse.delete(calendar)) throw Error("Synthetic lost successful response");
    } else if (method === "PUT") {
      assert.ok(events.has(key)); events.set(key, body);
    } else assert.equal(method, "GET");
    const event = events.get(key);
    return event ? Response.json({ ...event, id, htmlLink: "https://calendar.google.com/calendar/event?eid=synthetic" }) : new Response(null, { status: 404 });
  };
  const connect = async (userId: string) => prisma.googleCalendarConnection.create({ data: {
    userId, calendarId: `fixture-${userId}`, accessTokenCipher: encryptCalendarToken("synthetic-token-not-a-real-google-token"), tokenExpiresAt: new Date(Date.now() + 3600000),
  } });
  const plan: PersonalWorkPlan = { kind: "TASK", title: "Synthetic assignment", note: null, categoryKey: "GENERAL", workType: null,
    dueAt: "2026-11-12T08:00:00+07:00", scheduledEndAt: null, tags: [], shares: [{ userId: viewer.id, accessLevel: "VIEWER" }],
    assigneeUserId: assignee.id, priority: "MEDIUM", checklist: [], syncGoogle: false };
  const prepare = async (changes: Partial<PersonalWorkPlan> = {}) => {
    const chat = await sendAssistant(owner.id, { requestKey: randomUUID(), text: "Synthetic scheduled task assigned to the verified person" });
    const { run } = await assistantWorker("claim", {}) as { run: { id: string; leaseToken: string } };
    assert.equal(run.id, chat.id);
    await assistantWorker("lookup", { ...run, lookup: { tool: "personalWork.categories" } });
    for (const user of [assignee, viewer]) await assistantWorker("lookup", { ...run, lookup: { tool: "personalWork.people", query: user.id } });
    await assistantWorker("finish", { ...run, reply: "Synthetic review", personalWorkPlan: { ...plan, ...changes } });
    return (await listAssistant(owner.id, chat.id)).conversations[0];
  };
  const prepareBatch = async (plans: PersonalWorkPlan[]) => {
    const chat=await sendAssistant(owner.id,{requestKey:randomUUID(),text:"Synthetic request for two independent personal tasks"});
    const {run}=await assistantWorker("claim",{}) as {run:{id:string;leaseToken:string}};
    assert.equal(run.id,chat.id);
    await assistantWorker("lookup",{...run,lookup:{tool:"personalWork.categories"}});
    for(const user of [assignee,viewer])await assistantWorker("lookup",{...run,lookup:{tool:"personalWork.people",query:user.id}});
    await assistantWorker("finish",{...run,reply:"Synthetic complete batch review",personalWorkPlans:plans});
    return (await listAssistant(owner.id,chat.id)).conversations[0];
  };
  const approve = async (review: Awaited<ReturnType<typeof prepare>>) => {
    await Promise.all([approveAssistantPersonalWork(owner.id, review.id, review.revision!), approveAssistantPersonalWork(owner.id, review.id, review.revision!)]);
    return (await listAssistant(owner.id, review.id)).conversations[0].createdPersonalWork!.at(-1)!;
  };
  try {
    const baseline = { tasks: await prisma.taskItem.count(), orders: await prisma.order.count(), issues: await prisma.technicalIssue.count() };
    const disconnected = await prepare({ syncGoogle: true });
    assert.equal(disconnected.personalWorkDraft!.plan.syncGoogle, false);
    assert.equal((await approve(disconnected)).calendar, "NONE");
    assert.equal(googleCalls, 0);
    assert.equal(await prisma.taskItem.count(), baseline.tasks + 1);
    for (const user of users) await connect(user.id);
    const review = await prepare(); // Model says false; server connected-account policy wins.
    assert.deepEqual(review.personalWorkDraft!.calendarTargets!.map(t => t.userId), [owner.id, assignee.id]);
    assert.equal(review.personalWorkDraft!.plan.syncGoogle, true);
    assert.equal(googleCalls, 0, "No calendar writes before explicit approval");
    const receipt = await approve(review);
    assert.equal(receipt.calendar, "SYNCED");
    assert.equal(receipt.calendarRecipients!.length, 2);
    assert.equal(events.size, 2);
    assert.ok([...events.values()].every(event => (event.start as { dateTime?: string }).dateTime === "2026-11-12T01:00:00.000Z"));
    assert.equal(googleCalls, 2, "Concurrent approval must sync each account only once");
    await assert.rejects(syncPersonalTaskToGoogle(viewer.id, receipt.id));
    await assert.rejects(approveAssistantPersonalWork(viewer.id, review.id, review.revision!));
    assert.equal(googleCalls, 2, "Viewer cannot write a calendar link");
    // Merely loading an unchanged point-time export must preserve the task's
    // original start without inventing a user-selected end.
    await listPersonalGoogleCalendarEvents(owner.id);
    assert.equal((await prisma.taskItem.findUniqueOrThrow({ where: { id: receipt.id } })).dueAt!.toISOString(), "2026-11-12T01:00:00.000Z");
    // A legitimate Google edit may import once. The other participant's older
    // copy must not undo that new canonical schedule.
    const ownedEntry = [...events].find(([key, event]) => key.startsWith(`fixture-${owner.id}:`) && (event.extendedProperties as { private: { watchShopTaskItemId: string } }).private.watchShopTaskItemId === receipt.id)!;
    ownedEntry[1].start = { dateTime: "2026-11-12T02:00:00.000Z" };
    ownedEntry[1].end = { dateTime: "2026-11-12T02:01:00.000Z" };
    await listPersonalGoogleCalendarEvents(owner.id);
    const moved = (await prisma.taskItem.findUniqueOrThrow({ where: { id: receipt.id } })).dueAt!.toISOString();
    assert.equal(moved, "2026-11-12T02:00:00.000Z");
    assert.equal((await prisma.taskItem.findUniqueOrThrow({ where: { id: receipt.id } })).scheduledEndAt, null);
    await listPersonalGoogleCalendarEvents(assignee.id);
    assert.equal((await prisma.taskItem.findUniqueOrThrow({ where: { id: receipt.id } })).dueAt!.toISOString(), moved);
    const scheduledCount = events.size;
    const undated = await prepare({ dueAt: null });
    assert.deepEqual(undated.personalWorkDraft!.calendarTargets, []);
    assert.equal((await approve(undated)).calendar, "NONE");
    assert.equal(events.size, scheduledCount);
    await prisma.googleCalendarConnection.delete({ where: { userId: owner.id } });
    const onlyAssignee = await prepare();
    assert.deepEqual(onlyAssignee.personalWorkDraft!.calendarTargets!.map(t => t.userId), [assignee.id]);
    assert.equal((await approve(onlyAssignee)).calendar, "SYNCED");
    await connect(owner.id);
    fail.add(`fixture-${assignee.id}`);
    const partial = await approve(await prepare());
    assert.equal(partial.calendar, "FAILED");
    assert.deepEqual(partial.calendarRecipients!.map(t => t.status), ["SYNCED", "FAILED"]);
    assert.ok(await prisma.taskItem.findUnique({ where: { id: partial.id } }));
    fail.clear();
    loseResponse.add(`fixture-${assignee.id}`);
    const uncertain = await approve(await prepare());
    assert.equal(uncertain.calendar, "FAILED");
    const count = events.size;
    await syncPersonalTaskToGoogle(assignee.id, uncertain.id);
    assert.equal(events.size, count, "Retry reconciles an accepted event without duplication");
    const calls = googleCalls;
    await syncPersonalTaskToGoogle(assignee.id, uncertain.id);
    assert.equal(googleCalls, calls, "Unchanged linked event must not be written again");
    const batchStart=await prisma.taskItem.count();
    const batch=await prepareBatch([{...plan,title:"Synthetic batch first"},{...plan,title:"Synthetic batch second",assigneeUserId:null,shares:[],dueAt:"2026-11-13T14:00:00+07:00"}]);
    assert.equal(batch.personalWorkDraft!.items!.length,2);
    assert.equal(await prisma.taskItem.count(),batchStart,"No partial creation before batch approval");
    fail.add(`fixture-${assignee.id}`);
    await Promise.all([approveAssistantPersonalWork(owner.id,batch.id,batch.revision!),approveAssistantPersonalWork(owner.id,batch.id,batch.revision!)]);
    fail.clear();
    const batchReceipts=(await listAssistant(owner.id,batch.id)).conversations[0].createdPersonalWork!.filter(c=>c.revision===batch.revision);
    assert.equal(batchReceipts.length,2);assert.equal(new Set(batchReceipts.map(c=>c.id)).size,2);
    assert.equal(await prisma.taskItem.count(),batchStart+2);
    assert.deepEqual(batchReceipts.map(c=>c.calendar),["FAILED","SYNCED"],"Calendar status must belong to its own task, not every receipt in the revision");
    assert.equal((await prisma.taskItem.findUniqueOrThrow({where:{id:batchReceipts[1].id}})).dueAt!.toISOString(),"2026-11-13T07:00:00.000Z");
    const batchCalls=googleCalls;
    await approveAssistantPersonalWork(owner.id,batch.id,batch.revision!);
    assert.equal(await prisma.taskItem.count(),batchStart+2);assert.equal(googleCalls,batchCalls,"Batch replay must not repeat calendar sync");
    const invalidSecond=await prepareBatch([{...plan,shares:[],assigneeUserId:null},{...plan,title:"Synthetic second recipient revoked",shares:[],assigneeUserId:viewer.id}]);
    await prisma.user.update({where:{id:viewer.id},data:{isActive:false}});
    const invalidCount=await prisma.taskItem.count();
    await assert.rejects(approveAssistantPersonalWork(owner.id,invalidSecond.id,invalidSecond.revision!));
    assert.equal(await prisma.taskItem.count(),invalidCount,"An invalid second item must not create the first item");
    await prisma.user.update({where:{id:viewer.id},data:{isActive:true}});
    const rollback=await prepareBatch([{...plan,shares:[],assigneeUserId:null,title:"Synthetic batch rollback first"},{...plan,shares:[],assigneeUserId:null,title:"Synthetic batch rollback second"}]);
    // Fixture-only DB guard above prevents touching any non-local database.
    await prisma.$executeRawUnsafe(`CREATE FUNCTION ben_batch_fixture_reject() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.title = 'Synthetic batch rollback second' THEN RAISE EXCEPTION 'Synthetic batch insert failure'; END IF; RETURN NEW; END $$`);
    await prisma.$executeRawUnsafe(`CREATE TRIGGER ben_batch_fixture_reject BEFORE INSERT ON "TaskItem" FOR EACH ROW EXECUTE FUNCTION ben_batch_fixture_reject()`);
    try{
      const rollbackCount=await prisma.taskItem.count();
      await assert.rejects(approveAssistantPersonalWork(owner.id,rollback.id,rollback.revision!));
      assert.equal(await prisma.taskItem.count(),rollbackCount,"Failure creating item two must roll back item one");
      assert.equal((await listAssistant(owner.id,rollback.id)).conversations[0].createdPersonalWork?.length||0,0);
    }finally{
      await prisma.$executeRawUnsafe(`DROP TRIGGER IF EXISTS ben_batch_fixture_reject ON "TaskItem"`);
      await prisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS ben_batch_fixture_reject()`);
    }
    // A Google failure after the canonical commit must not reject a saved edit.
    const editorAuth={userId:owner.id};
    const edited=await createPersonalWorkItem({title:"Synthetic save survives Google failure",dueAt:"2026-11-17T09:00:00+07:00"},editorAuth);
    await syncPersonalTaskToGoogle(owner.id,edited.id);
    const beforeEditEvents=events.size;
    fail.add(`fixture-${owner.id}`);
    const beforeQueuedSave=googleCalls;
    const saved=await updatePersonalWorkWithCalendar({id:edited.id,title:"Saved title",dueAt:"2026-11-18T09:00:00+07:00",updateBody:"500.000"},editorAuth);
    assert.deepEqual(saved,{ok:true,calendarSync:"QUEUED"});
    assert.equal(googleCalls,beforeQueuedSave,"local save must not await/call Google");
    await processPersonalCalendarSync();
    const failedDelivery=await prisma.personalCalendarSyncDelivery.findUniqueOrThrow({where:{userId_taskItemId:{userId:owner.id,taskItemId:edited.id}}});
    assert.equal(failedDelivery.attempts,1);assert.equal(failedDelivery.lastErrorCode,"CALENDAR_SYNC_FAILED");
    assert.equal((await prisma.taskItem.findUniqueOrThrow({where:{id:edited.id}})).title,"Saved title");
    assert.equal(await prisma.taskItemActivity.count({where:{taskItemId:edited.id,body:"500.000"}}),1);
    fail.clear();
    await listPersonalGoogleCalendarEvents(owner.id);
    assert.equal((await prisma.taskItem.findUniqueOrThrow({where:{id:edited.id}})).dueAt!.toISOString(),"2026-11-18T02:00:00.000Z","Reloading an older Google event must not undo the saved edit");
    await syncPersonalTaskToGoogle(owner.id,edited.id);
    assert.equal(events.size,beforeEditEvents,"Retry updates existing event without duplicate");
    assert.equal(await prisma.taskItemActivity.count({where:{taskItemId:edited.id,body:"500.000"}}),1,"Calendar retry does not repeat the work update");
    assert.equal((await updatePersonalWorkWithCalendar({id:edited.id,note:"Synced update"},editorAuth)).calendarSync,"QUEUED");
    await processPersonalCalendarSync();
    assert.equal(await prisma.personalCalendarSyncDelivery.count({where:{taskItemId:edited.id}}),0,"worker acknowledges successful sync without repeating the source mutation");
    const unlinked=await createPersonalWorkItem({title:"Synthetic unlinked edit"},editorAuth);
    const callsBefore=googleCalls;
    assert.equal((await updatePersonalWorkWithCalendar({id:unlinked.id,note:"No Google needed"},editorAuth)).calendarSync,"NOT_LINKED");
    assert.equal(googleCalls,callsBefore);
    await assert.rejects(updatePersonalWorkWithCalendar({id:edited.id,updateBody:"forbidden"},{userId:viewer.id}));
    await assert.rejects(updatePersonalWorkWithCalendar({id:edited.id,title:" "},editorAuth));
    assert.equal(googleCalls,callsBefore,"Validation and permission failures must not invoke Google");
    assert.equal(await prisma.taskItemActivity.count({where:{taskItemId:edited.id,body:"forbidden"}}),0);
    await prisma.taskItemChecklist.create({data:{taskItemId:edited.id,title:"Synthetic completed head",isDone:true,doneAt:new Date()}});
    fail.add(`fixture-${owner.id}`);
    assert.equal((await finalizePersonalWorkWithCalendar(edited.id,editorAuth)).calendarSync,"QUEUED");
    await processPersonalCalendarSync();
    assert.equal((await prisma.personalCalendarSyncDelivery.findUniqueOrThrow({where:{userId_taskItemId:{userId:owner.id,taskItemId:edited.id}}})).attempts,1);
    const finished=await prisma.taskItem.findUniqueOrThrow({where:{id:edited.id}});assert.equal(finished.status,"DONE");assert.ok(finished.checklistLockedAt);
    fail.clear();
    // Expired Google tokens are also an external failure, never a failed local save.
    await prisma.googleCalendarConnection.update({where:{userId:owner.id},data:{tokenExpiresAt:new Date(0),refreshTokenCipher:null}});
    assert.equal((await updatePersonalWorkWithCalendar({id:edited.id,note:"Saved with expired Google auth"},editorAuth)).calendarSync,"QUEUED");
    await processPersonalCalendarSync();
    assert.equal((await prisma.personalCalendarSyncDelivery.findUniqueOrThrow({where:{userId_taskItemId:{userId:owner.id,taskItemId:edited.id}}})).attempts,1);
    assert.equal((await prisma.taskItem.findUniqueOrThrow({where:{id:edited.id}})).note,"Saved with expired Google auth");
    const revoked = await prepare();
    await prisma.role.update({ where: { id: role.id }, data: { permissions: { set: [] } } });
    const tasks = await prisma.taskItem.count();
    await assert.rejects(approveAssistantPersonalWork(owner.id, revoked.id, revoked.revision!));
    assert.equal(await prisma.taskItem.count(), tasks);
    assert.equal(await prisma.order.count(), baseline.orders);
    assert.equal(await prisma.technicalIssue.count(), baseline.issues);
    console.log("PASS auto-calendar DB integration (including batch replay, independent sync statuses, invalid second item and transaction rollback): creator/assignee only, disconnected/undated skip, explicit approval, concurrent replay, viewer/cross-owner denial, partial failure, lost-response recovery, revocation, no order/issue writes. Google/model calls are synthetic.");
  } finally {
    globalThis.fetch = oldFetch;
    await prisma.user.updateMany({ where: { id: { in: users.map(u => u.id) } }, data: { isActive: false } });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
