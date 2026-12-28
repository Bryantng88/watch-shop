import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFile} from "node:fs/promises";
const url=new URL(process.env.DATABASE_URL||"http://invalid");
assert.ok(["localhost","127.0.0.1","[::1]"].includes(url.hostname)&&url.pathname==="/purchase_work_test","Only disposable local/CI purchase_work_test database");
async function main(){
 const {prisma:p}=await import("../src/server/db/client");
 const {ensurePurchaseRequestWork,consumePurchaseRequestWork}=await import("../src/domains/personal-work/server/purchase-request-work.service");
 const {purchaseRequestWorkId}=await import("../src/domains/personal-work/shared/purchase-request-work");
 const {PurchaseRequestWorkStateError}=await import("../src/domains/purchase-request/shared/purchase-request-work-error");
 const {guardPurchaseRequestWorkMutation}=await import("../src/domains/purchase-request/server/purchase-request-work-lifecycle.service");
 const {completePurchaseRequest}=await import("../src/domains/purchase-request/server/purchase-request.service");
 // db push installs model tables but not the existing production numbering trigger.
 const trigger=await p.$queryRaw<Array<{exists:boolean}>>`SELECT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='assign_personal_work_number') AS "exists"`;
 if(!trigger[0].exists){
  const sql=await readFile("prisma/migrations/20261111180000_personal_work_number/migration.sql","utf8");
  for(const pattern of [/CREATE SEQUENCE[\s\S]*?;/,/CREATE FUNCTION[\s\S]*?\$\$;/,/CREATE TRIGGER[\s\S]*?;/]){
   const statement=sql.match(pattern)?.[0];assert.ok(statement);await p.$executeRawUnsafe(statement);
  }
 }
 const key=randomUUID(),userId=randomUUID(),otherId=randomUUID(),adminId=randomUUID(),requestId=randomUUID();
 try{
  const role=await p.role.upsert({where:{name:"SALE_ADMIN"},update:{},create:{name:"SALE_ADMIN"}});
  const request=await p.purchaseRequest.create({data:{id:requestId,reference:`TEST-${key}`,channel:"STOREFRONT",requestKey:key,requestHash:key,fingerprintHash:key,customerName:"Test customer",phone:"0900000000",normalizedPhone:"0900000000",customerEmail:"protected@example.invalid",customerNote:"Protected request note"}});
  await assert.rejects(()=>ensurePurchaseRequestWork(requestId),/SALE_ADMIN_NOT_CONFIGURED/);
  await p.user.create({data:{id:userId,email:`${key}@example.invalid`,name:"Test Sale Admin",roles:{connect:{id:role.id}}}});
  const adminRole=await p.role.upsert({where:{name:"ADMIN"},update:{},create:{name:"ADMIN"}});
  await p.user.create({data:{id:adminId,email:`admin-${key}@example.invalid`,name:"Test Admin",roles:{connect:{id:adminRole.id}}}});
  const results=await Promise.all(Array.from({length:5},()=>ensurePurchaseRequestWork(requestId)));
  assert.equal(results.filter(row=>row.created).length,1);
  const id=purchaseRequestWorkId(requestId),work=await p.taskItem.findUniqueOrThrow({where:{id},include:{executions:true}});
  assert.equal(work.personalOwnerUserId,userId);assert.equal(work.assignedToUserId,userId);assert.ok(work.personalWorkNumber);assert.equal(work.executions.filter(x=>x.targetType==="PURCHASE_REQUEST"&&x.targetId===requestId).length,1);
  assert.equal(await p.personalTaskShare.count({where:{taskItemId:id,userId:adminId,accessLevel:"EDITOR"}}),1);
  assert.equal(await p.notification.count({where:{dedupeKey:`purchase-request:ADMIN_SHARED:${id}:${adminId}`}}),1);
  // Existing pre-change work gains its admin recipient on replay, without replacing the sale owner.
  await p.personalTaskShare.deleteMany({where:{taskItemId:id,userId:adminId}});
  assert.equal((await ensurePurchaseRequestWork(requestId)).created,false);
  assert.equal(await p.personalTaskShare.count({where:{taskItemId:id,userId:adminId,accessLevel:"EDITOR"}}),1);
  assert.equal((await p.taskItem.findUniqueOrThrow({where:{id}})).personalOwnerUserId,userId);
  assert.equal(await p.notification.count({where:{dedupeKey:`purchase-request:ADMIN_SHARED:${id}:${adminId}`}}),1);
  assert.ok(!work.note?.includes(request.phone)&&!work.note?.includes(request.customerEmail!));
  assert.equal(await p.notification.count({where:{dedupeKey:`purchase-request:ASSIGNED:${requestId}:${userId}`}}),1);
  const event={targetType:"PURCHASE_REQUEST",targetId:requestId,eventKey:"purchase_request.items_added",eventInstanceId:key,eventLog:{id:key},effect:"ASSERT" as const};
  await Promise.all([consumePurchaseRequestWork(p,event),consumePurchaseRequestWork(p,event)]);
  assert.equal(await p.taskItemActivity.count({where:{id:purchaseRequestWorkId(`activity:${key}`)}}),1);
  assert.equal(await p.notification.count({where:{dedupeKey:`purchase-request:UPDATED:${key}:${userId}`}}),1);
  await assert.rejects(()=>p.$transaction(tx=>guardPurchaseRequestWorkMutation(tx,id,{status:"DONE"},{id:userId})),error=>error instanceof PurchaseRequestWorkStateError&&error.code==="PURCHASE_REQUEST_RESULT_REQUIRED");
  assert.equal((await p.taskItem.findUniqueOrThrow({where:{id}})).status,work.status);
  await assert.rejects(()=>p.$transaction(tx=>guardPurchaseRequestWorkMutation(tx,id,{targets:[]})),/Không gỡ liên kết/);
  await assert.rejects(()=>p.$transaction(tx=>guardPurchaseRequestWorkMutation(tx,id,{status:"CANCELLED",updateBody:"Cancel"},{id:userId,permissions:[]})),/quyền sửa đơn hàng/);
  assert.equal((await p.purchaseRequest.findUniqueOrThrow({where:{id:requestId}})).status,"WAITING");
  await p.user.create({data:{id:otherId,email:`other-${key}@example.invalid`,name:"Second Sale Admin",roles:{connect:{id:role.id}}}});
  const other=await p.purchaseRequest.create({data:{reference:`TEST-OTHER-${key}`,channel:"STOREFRONT",requestKey:`other-${key}`,requestHash:key,fingerprintHash:key,customerName:"Other",phone:"0900000000",normalizedPhone:"0900000000"}});
  await assert.rejects(()=>ensurePurchaseRequestWork(other.id),/SALE_ADMIN_AMBIGUOUS/);
  assert.equal(await p.taskItem.count({where:{id:purchaseRequestWorkId(other.id)}}),0);
  await completePurchaseRequest({id:requestId,outcome:"REJECTED",reason:"Customer declined",actorUserId:userId});
  assert.equal((await p.taskItem.findUniqueOrThrow({where:{id}})).status,"DONE");
  assert.equal((await consumePurchaseRequestWork(p,{...event,eventKey:"purchase_request.created"}) as {skipped:boolean}).skipped,true);
  await assert.rejects(()=>p.$transaction(tx=>guardPurchaseRequestWorkMutation(tx,id,{status:"TODO"})),error=>error instanceof PurchaseRequestWorkStateError&&error.code==="PURCHASE_REQUEST_ALREADY_CLOSED");
  assert.equal(await p.order.count({where:{purchaseRequest:{id:requestId}}}),0);
  console.log("PASS SQL purchase work: concurrent exactly-once creation, exact role, ambiguity retry, assignment, binding, protected note, deduped updates/notifications, lifecycle guards and confirmed request resolution; no automatic order.");
 }finally{
  await p.taskItem.deleteMany({where:{id:purchaseRequestWorkId(requestId)}});
  await p.purchaseRequest.deleteMany({where:{requestKey:{in:[key,`other-${key}`]}}});
  await p.notification.deleteMany({where:{userId:{in:[userId,otherId,adminId]}}});
  await p.user.deleteMany({where:{id:{in:[userId,otherId,adminId]}}});
  await p.$disconnect();
 }
}
main().catch(error=>{console.error(error);process.exitCode=1});
