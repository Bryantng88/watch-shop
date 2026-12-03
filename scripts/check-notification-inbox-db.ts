import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {prisma} from "../src/server/db/client";
import {inboxClassification} from "../src/domains/notification/shared/inbox-classification";
import {listInbox,inboxDetail,inboxUnreadCount,setInboxRead,readAllInbox} from "../src/domains/notification/server/inbox.service";
async function main(){
 const url=new URL(process.env.DATABASE_URL||"");assert.equal(url.hostname,"127.0.0.1");assert.equal(url.pathname,"/notification_inbox_test");
 const suffix=randomUUID();const owner=await prisma.user.create({data:{email:`inbox-${suffix}@example.invalid`}}),other=await prisma.user.create({data:{email:`inbox-other-${suffix}@example.invalid`}});
 const user={id:owner.id,roles:["ADMIN"],permissions:[]};
 try{
  const created=await Promise.all(Array.from({length:61},(_,i)=>prisma.notification.create({data:{userId:owner.id,type:"SYSTEM_TEST",title:`Thông báo ${i}`,message:`Nội dung ${i}`,updatedAt:new Date(1700000000000+i)}})));
  const foreign=await prisma.notification.create({data:{userId:other.id,type:"SYSTEM_TEST",title:"PRIVATE_OTHER",message:"PRIVATE_OTHER"}});
  assert.equal(await inboxUnreadCount(owner.id),61);
  const seen:string[]=[];let cursor:string|null=null;
  do{const result=await listInbox(user,new URLSearchParams({take:"20",...(cursor?{cursor}:{})}));assert.ok(result.items.length<=20);seen.push(...result.items.map(item=>item.id));cursor=result.nextCursor;}while(cursor);
  assert.equal(seen.length,61);assert.equal(new Set(seen).size,61);assert.ok(!seen.includes(foreign.id));
  for(const take of ["-1","0","51","1.5","abc"])await assert.rejects(listInbox(user,new URLSearchParams({take})),/1 đến 50/);
  await assert.rejects(listInbox(user,new URLSearchParams({cursor:foreign.id})),/Mốc tải/);
  await assert.rejects(inboxDetail(user,foreign.id),/Không tìm thấy/);await assert.rejects(setInboxRead(owner.id,foreign.id,true),/Không tìm thấy/);
  await setInboxRead(owner.id,created[0].id,true);await setInboxRead(owner.id,created[0].id,true);assert.equal(await inboxUnreadCount(owner.id),60);
  assert.equal((await listInbox(user,new URLSearchParams({view:"read"}))).items.length,1);
  await setInboxRead(owner.id,created[0].id,false);assert.equal(await inboxUnreadCount(owner.id),61);
  const task=await prisma.taskItem.create({data:{title:"Private parent",personalOwnerUserId:other.id,personalWorkNumber:500001}});
  const entry=await prisma.taskItemChecklist.create({data:{taskItemId:task.id,title:"Shared entry"}});
  await prisma.personalTaskShare.create({data:{taskItemId:task.id,userId:owner.id,sharedByUserId:other.id}});
  const activity=await prisma.taskItemActivity.create({data:{taskItemId:task.id,title:"Cập nhật đầu việc",body:"Complete update text "+"x".repeat(400),sourceType:"DISCUSSION",actorUserId:other.id,metadataJson:{checklistItemId:entry.id}}});
  const work=await prisma.notification.create({data:{userId:owner.id,type:"WORK_UPDATED",dedupeKey:`work:UPDATED:${activity.id}:${owner.id}`,title:"Công việc có cập nhật",message:"Shared entry",metadata:{taskItemId:task.id,checklistItemId:entry.id,route:`/admin/personal-work?item=${task.id}&entry=${entry.id}`,presentation:{title:"CV-50 · Private parent",body:"Vi cập nhật ngắn",scope:"FULL"}}}});
  const result=await listInbox(user,new URLSearchParams({q:"cv-50",group:"work"}));assert.equal(result.items.length,1);assert.equal(result.items[0].id,work.id);assert.ok(!("metadata" in result.items[0]));
  const detail=await inboxDetail(user,work.id);assert.ok(detail.detailBody!.length>400);assert.match(detail.destination!,/entry=/);assert.equal((await inboxDetail(user,work.id)).isRead,false,"GET/list/detail do not mark read");
  await prisma.personalTaskShare.deleteMany({where:{taskItemId:task.id,userId:owner.id}});
  await prisma.personalChecklistShare.create({data:{checklistItemId:entry.id,userId:owner.id,sharedByUserId:other.id}});
  const revoked=await inboxDetail(user,work.id);assert.equal(revoked.destination,null);assert.ok(!JSON.stringify(revoked).includes("Private parent"));assert.equal(revoked.detailBody,undefined);
  await prisma.notification.update({where:{id:work.id},data:{metadata:{taskItemId:task.id,checklistItemId:entry.id,route:`/admin/personal-work?item=${task.id}&entry=${entry.id}`,presentation:{title:"Shared entry",body:"Vi cập nhật ngắn",scope:"ENTRY"}}}});
  assert.ok((await inboxDetail(user,work.id)).detailBody!.length>400);
  await prisma.personalChecklistShare.deleteMany({where:{checklistItemId:entry.id,userId:owner.id}});assert.equal((await inboxDetail(user,work.id)).destination,null);
  const product=await prisma.product.create({data:{type:"WATCH",title:"Inbox Watch",sku:`INBOX-${suffix}`,slug:`inbox-${suffix}`,status:"AVAILABLE"}});
  const watch=await prisma.watch.create({data:{productId:product.id,movementType:"AUTOMATIC"}});
  const legacy=await prisma.notification.create({data:{userId:owner.id,type:"watch.media.ready_for_publish",title:"Watch",message:"Ready",metadata:{targetType:"WATCH",targetId:watch.id}}});
  assert.equal((await inboxDetail(user,legacy.id)).destination,`/admin/watches/${product.id}`);
  const unsafe=await prisma.notification.create({data:{userId:owner.id,type:"SYSTEM_TEST",title:"Unknown",message:"No route",metadata:{route:"javascript:alert(1)"}}});assert.equal((await inboxDetail(user,unsafe.id)).destination,null);
  const types=[{type:"SYSTEM_JOB",priority:"URGENT",metadata:null},{type:"ORDER_CREATED",priority:"HIGH",metadata:null},{type:"PAYMENT_RECEIVED",metadata:{targetType:"ORDER"}},{type:"ACQUISITION_CREATED",metadata:null},{type:"LEGACY_UNKNOWN",metadata:null},{type:"CUSTOMER_AI_test",metadata:{technicalIssueId:"x"}},{type:"TASK_TECHNICAL",metadata:{taskItemId:task.id,technicalIssueId:"x"}}];
  const fixtures=[];for(const item of types)fixtures.push(await prisma.notification.create({data:{...item,metadata:item.metadata??undefined,userId:owner.id,title:"Filter fixture",message:"Transaction API error: complete diagnostic"}}));
  const all=await prisma.notification.findMany({where:{userId:owner.id}});
  for(const key of ["kind","group","severity"] as const){const values=key==="kind"?["system","activity","business","other"]:key==="group"?["work","orders","payments","stock","technical","media","other"]:["error","attention"];
   for(const value of values){const expected=all.filter(row=>inboxClassification(row)[key]===value).map(row=>row.id).sort();let cursor:string|null=null;const actual:string[]=[];do{const page=await listInbox(user,new URLSearchParams({[key]:value,...(cursor?{cursor}:{})}));actual.push(...page.items.map(row=>row.id));cursor=page.nextCursor;}while(cursor);assert.deepEqual(actual.sort(),expected,`${key}=${value} matches DTO classification including missing JSON`);}}
  const businessExpected=all.filter(row=>{const c=inboxClassification(row);return c.kind==="business"||!["work","other"].includes(c.group);}).map(row=>row.id).sort();
  const businessActual:string[]=[];let businessCursor:string|null=null;do{const page=await listInbox(user,new URLSearchParams({group:"business",...(businessCursor?{cursor:businessCursor}:{})}));businessActual.push(...page.items.map(row=>row.id));businessCursor=page.nextCursor;}while(businessCursor);assert.deepEqual(businessActual.sort(),businessExpected,"merged business category retains business-linked work activity");
  const technicalWork=await listInbox(user,new URLSearchParams({kind:"activity",group:"technical"}));assert.deepEqual(technicalWork.items.map(item=>item.id),[fixtures[6].id]);
  const combined=await listInbox(user,new URLSearchParams({kind:"business",group:"orders",severity:"attention"}));assert.deepEqual(combined.items.map(item=>item.id),[fixtures[1].id]);
  const errors=await listInbox(user,new URLSearchParams({kind:"system",severity:"error"}));assert.ok(errors.items.some(item=>item.id===fixtures[0].id));assert.ok(!errors.items.find(item=>item.id===fixtures[0].id)!.message.includes("Transaction API"));assert.match((await inboxDetail(user,fixtures[0].id)).detailBody!,/complete diagnostic/);
  for(const key of ["kind","group","severity"])for(const value of ["invalid","__proto__","constructor"])await assert.rejects(listInbox(user,new URLSearchParams({[key]:value})),/không hợp lệ/);
  await readAllInbox(owner.id);assert.equal(await inboxUnreadCount(owner.id),0);assert.equal(await inboxUnreadCount(other.id),1);
  await prisma.taskItem.delete({where:{id:task.id}});await prisma.product.delete({where:{id:product.id}});
  console.log("PASS notification inbox: bounded cursor pagination, global unread count, scoped read/unread/all, foreign cursor/detail isolation, rich case-insensitive search, full detail, read semantics, scope downgrade/revocation, Watch-to-product resolution and unsafe route rejection. Fixture DB only.");
 }finally{await prisma.notification.deleteMany({where:{userId:{in:[owner.id,other.id]}}});await prisma.taskItem.deleteMany({where:{personalOwnerUserId:other.id}});await prisma.user.deleteMany({where:{id:{in:[owner.id,other.id]}}});}
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>prisma.$disconnect());
