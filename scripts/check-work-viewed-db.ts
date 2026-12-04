import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/server/db/client";
import { recordPersonalWorkViewed } from "../src/domains/personal-work/server/personal-work-viewed.service";
import { getPersonalWorkPageData, replacePersonalWorkShares } from "../src/domains/personal-work/server/personal-work.service";
import { visibleWorkAttachmentCounts } from "../src/domains/work-media/server/work-attachment-summary";

const url = new URL(process.env.DATABASE_URL || "postgresql://invalid/invalid");
if (process.env.WORK_MEDIA_TEST_DB !== "1" || !["localhost", "127.0.0.1"].includes(url.hostname) || !url.pathname.endsWith("_work_media_test")) throw new Error("Use isolated work_media_test only");
const users = Array.from({length:4}, () => randomUUID()), workId = randomUUID(), objectIds: string[] = [];
const auth = (index: number) => ({id:users[index],roles:[],permissions:["TASK_VIEW"]});
async function run() {
 try {
  for (const [index,id] of users.entries()) await prisma.user.create({data:{id,email:`viewed-${id}@example.invalid`,name:`Viewed ${index}`}});
  const work = await prisma.taskItem.create({data:{id:workId,title:"[TEST] Viewed and attachments",personalOwnerUserId:users[0]}});
  const entry = await prisma.taskItemChecklist.create({data:{taskItemId:workId,title:"Visible entry"}});
  const hiddenEntry = await prisma.taskItemChecklist.create({data:{taskItemId:workId,title:"Private entry"}});
  await prisma.personalTaskShare.create({data:{taskItemId:workId,userId:users[1],sharedByUserId:users[0]}});
  await prisma.personalChecklistShare.create({data:{checklistItemId:entry.id,userId:users[2],sharedByUserId:users[0]}});
  const readShare = () => prisma.personalTaskShare.findUniqueOrThrow({where:{taskItemId_userId:{taskItemId:workId,userId:users[1]}}});
  assert.equal((await readShare()).firstViewedAt,null);
  await recordPersonalWorkViewed(workId,auth(0));assert.equal((await readShare()).firstViewedAt,null,"owner opening must not mark recipients");
  await assert.rejects(recordPersonalWorkViewed(workId,{...auth(3),roles:["ADMIN"]}),/quyền xem/);
  await recordPersonalWorkViewed(workId,auth(1));const first = (await readShare()).firstViewedAt;assert.ok(first);
  await recordPersonalWorkViewed(workId,auth(1));assert.equal((await readShare()).firstViewedAt?.toISOString(),first.toISOString(),"first view is idempotent");
  await recordPersonalWorkViewed(workId,auth(2));assert.ok((await prisma.personalChecklistShare.findFirstOrThrow({where:{checklistItemId:entry.id}})).firstViewedAt);
  assert.equal(await prisma.taskItemActivity.count({where:{taskItemId:workId}}),0,"view does not create activity/report completion");
  const unchanged = await prisma.taskItem.findUniqueOrThrow({where:{id:workId}});assert.equal(unchanged.updatedAt.toISOString(),work.updatedAt.toISOString());assert.equal(unchanged.status,"TODO");
  await replacePersonalWorkShares(workId,[{userId:users[1],accessLevel:"EDITOR"}],auth(0));assert.equal((await readShare()).firstViewedAt?.toISOString(),first.toISOString(),"editing access preserves receipt");
  await replacePersonalWorkShares(workId,[],auth(0));await assert.rejects(recordPersonalWorkViewed(workId,auth(1)));
  await replacePersonalWorkShares(workId,[{userId:users[1],accessLevel:"VIEWER"}],auth(0));assert.equal((await readShare()).firstViewedAt,null,"re-grant starts unseen");
  for (const [ownerType,ownerId,mimeType,lifecycle] of [
    ["TASK_ITEM",workId,"application/pdf","ATTACHED"],
    ["TASK_CHECKLIST",entry.id,"image/webp","ATTACHED"],
    ["TASK_CHECKLIST",hiddenEntry.id,"image/webp","ATTACHED"],
    ["TASK_ITEM",workId,"image/webp","REMOVED"],
    ["TASK_ITEM",workId,"image/webp","DRAFT"],
  ] as const) {
   const object = await prisma.mediaObject.create({data:{bucket:"fixture",storageKey:`media/work/${randomUUID()}`,mimeType,availability:"AVAILABLE"}});objectIds.push(object.id);
   await prisma.mediaBinding.create({data:{mediaObjectId:object.id,ownerType,ownerId,role:"GALLERY",audienceSegment:"MEN",lifecycle}});
  }
  const full = await visibleWorkAttachmentCounts(prisma,[{workId,parentVisible:true,entryIds:[entry.id,hiddenEntry.id]}]);assert.equal(full.get(workId),3);
  const partial = await visibleWorkAttachmentCounts(prisma,[{workId,parentVisible:false,entryIds:[entry.id]}]);assert.equal(partial.get(workId),2);
  const owner = (await getPersonalWorkPageData(auth(0),{ids:[workId]})).items[0];assert.equal(owner.attachmentCount,3);assert.ok(owner.checklist.find(e=>e.id===entry.id)?.sharedWith?.[0].firstViewedAt);
  const recipient = (await getPersonalWorkPageData(auth(1),{ids:[workId]})).items[0];assert.equal(recipient.attachmentCount,3);assert.ok(!("firstViewedAt" in recipient.sharedWith[0]),"other recipients' receipts stay owner-only");
  const entryOnly = (await getPersonalWorkPageData(auth(2),{ids:[workId],row:true})).items[0];assert.equal(entryOnly.attachmentCount,2);assert.equal(entryOnly.checklist.length,1);assert.equal(entryOnly.checklistOnly,true);
  console.log("PASS viewed receipts: self-only, first/idempotent, owner/stranger/revoked, re-grant, no activity/task update; bounded attachment counts and entry-only privacy");
 } finally {
  if(objectIds.length){await prisma.mediaBinding.deleteMany({where:{mediaObjectId:{in:objectIds}}});await prisma.mediaObject.deleteMany({where:{id:{in:objectIds}}});}
  await prisma.taskItem.deleteMany({where:{id:workId}});await prisma.user.deleteMany({where:{id:{in:users}}});await prisma.$disconnect();
 }
}
void run().catch(error=>{console.error(error);process.exitCode=1;});
