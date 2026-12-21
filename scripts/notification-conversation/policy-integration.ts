import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {prisma} from "../../src/server/db/client";
import {archiveNotifications,allowedNotificationPush,notificationPreferences,saveEventPolicy,savePreference} from "../../src/domains/notification/server/policy.service";
import {defaultPolicy} from "../../src/domains/notification/shared/policy";
import {inboxUnreadCount,listInbox} from "../../src/domains/notification/server/inbox.service";
async function main(){
 const url=new URL(process.env.DATABASE_URL||"");assert(["127.0.0.1","localhost"].includes(url.hostname)&&url.pathname==="/chat_test","Disposable loopback chat_test only");
 const role=await prisma.role.upsert({where:{name:"ADMIN"},create:{name:"ADMIN"},update:{}});
 const admin=await prisma.user.create({data:{name:"Policy fixture admin",roles:{connect:{id:role.id}}}}),a=await prisma.user.create({data:{name:"Policy fixture A"}}),b=await prisma.user.create({data:{name:"Policy fixture B"}});
 const eventKey="WORK_ASSIGNED",previous=await prisma.notificationEventPolicy.findUnique({where:{eventKey}}),oldState=await prisma.notificationInboxState.findUnique({where:{id:"default"}});
 const boundary=new Date(Date.now()-60_000),base={...defaultPolicy(eventKey),zaloEnabled:false};
 try{
  await prisma.notificationEventPolicy.deleteMany({where:{eventKey}});
  await prisma.notificationInboxState.upsert({where:{id:"default"},create:{id:"default",archivedBefore:boundary},update:{archivedBefore:boundary,version:1}});
  await prisma.notification.createMany({data:Array.from({length:120},(_,i)=>({id:randomUUID(),userId:a.id,type:eventKey,title:"Old fixture "+i,message:"Archived",createdAt:new Date(boundary.getTime()-1000),updatedAt:new Date(boundary.getTime()-1000),isRead:false}))});
  const current=await prisma.notification.create({data:{userId:a.id,type:eventKey,title:"Current fixture",message:"Actionable",createdAt:new Date(boundary.getTime()+1000)}});
  await prisma.notification.create({data:{userId:b.id,type:eventKey,title:"Foreign fixture",message:"Private"}});
  assert.equal(await inboxUnreadCount(a.id),1,"120 historical rows never flood the current badge");
  assert.equal((await listInbox({id:a.id},new URLSearchParams("archive=1&take=50"))).items.length,50);
  assert.equal(await prisma.notification.count({where:{userId:a.id,isRead:false}}),121,"archive never marks read");
  const old=await prisma.notification.findFirstOrThrow({where:{userId:a.id,createdAt:{lt:boundary}}});assert.equal(await allowedNotificationPush(prisma,a.id,old),false,"queued old mobile deliveries are blocked");
  await savePreference(a.id,{eventKey,inboxMuted:true,pushMuted:true,version:0});assert.equal(await inboxUnreadCount(a.id),0);assert.equal(await allowedNotificationPush(prisma,a.id,current),false);
  await assert.rejects(savePreference(a.id,{eventKey,inboxMuted:false,pushMuted:false,version:1,userId:b.id}));assert.equal(await prisma.notificationPreference.count({where:{userId:b.id}}),0);
  await savePreference(a.id,{eventKey,inboxMuted:false,pushMuted:false,version:1});assert.equal(await inboxUnreadCount(a.id),1);
  await assert.rejects(saveEventPolicy(a.id,base),e=>(e as {status:number}).status===403);
  await saveEventPolicy(admin.id,{...base,inboxEnabled:false,pushEnabled:false});assert.equal(await inboxUnreadCount(a.id),0,"personal unmute cannot override admin off");
  await saveEventPolicy(admin.id,{...base,version:1,recipientMode:"CUSTOM",userIds:[a.id]});assert.equal(await inboxUnreadCount(a.id),1);assert.equal(await inboxUnreadCount(b.id),0,"custom recipient filter applies before counting");
  const dto=await notificationPreferences(a.id);assert(!JSON.stringify(dto).includes('"userIds"'));assert(!JSON.stringify(dto).includes('"roleNames"'),"self-service never leaks recipient lists");
  await assert.rejects(saveEventPolicy(admin.id,{...base,version:0}),e=>(e as {status:number}).status===409);
  const race=await Promise.allSettled([saveEventPolicy(admin.id,{...base,version:2,inboxEnabled:false}),saveEventPolicy(admin.id,{...base,version:2,inboxEnabled:true})]);assert.equal(race.filter(r=>r.status==="fulfilled").length,1,"concurrent edits never overwrite silently");
  assert.equal(await prisma.notificationPolicyAudit.count({where:{actorUserId:admin.id,eventKey}}),3);
  const messages=await prisma.internalChatMessage.count();await assert.rejects(archiveNotifications(a.id,{version:1,confirm:"ARCHIVE"}),e=>(e as {status:number}).status===403);
  await archiveNotifications(admin.id,{version:1,confirm:"ARCHIVE"});assert.equal(await inboxUnreadCount(a.id),0);assert.equal(await prisma.notification.count({where:{userId:a.id,isRead:false}}),121);assert.equal(await prisma.internalChatMessage.count(),messages,"archive never changes chat messages");
  console.log("PASS policy ownership, admin authority, safe DTO, quiet defaults, fixed archive, unread/push agreement, CAS and audit");
 }finally{
  await prisma.notificationEventPolicy.deleteMany({where:{eventKey}});if(previous)await prisma.notificationEventPolicy.create({data:previous});
  await prisma.notificationInboxState.deleteMany({where:{id:"default"}});if(oldState)await prisma.notificationInboxState.create({data:oldState});
  await prisma.notificationPolicyAudit.deleteMany({where:{actorUserId:admin.id}});
  await prisma.user.deleteMany({where:{id:{in:[admin.id,a.id,b.id]}}});
 }
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>prisma.$disconnect());
