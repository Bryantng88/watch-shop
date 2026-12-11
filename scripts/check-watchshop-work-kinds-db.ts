import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/server/db/client";
import { listPersonalCategories, resolvePersonalCategory, savePersonalCategory, deletePersonalCategory } from "../src/domains/personal-work/server/personal-work-categories.service";
import { getPersonalWorkPageData } from "../src/domains/personal-work/server/personal-work.service";
const url=new URL(process.env.DATABASE_URL||"postgresql://invalid/invalid");
if(!["localhost","127.0.0.1"].includes(url.hostname)||!/test/i.test(url.pathname))throw Error("Use a disposable local test database only.");
(async()=>{
 const users=await Promise.all([0,1].map(()=>prisma.user.create({data:{email:`kinds-${randomUUID()}@example.invalid`,name:"Kind fixture"}})));
 const [owner,other]=users;let itemId:string|undefined;
 try{
  const initial=await listPersonalCategories(owner.id);assert.equal(await prisma.personalWorkCategory.count({where:{userId:owner.id}}),0,"catalog reads do not seed rows");assert(initial.some(kind=>kind.key==="WATCHSHOP_MEDIA"&&kind.parentKey==="WATCHSHOP"));assert(initial.some(kind=>kind.key==="WATCHSHOP_ORDER"));
  await savePersonalCategory({key:"WATCHSHOP_ORDER",label:"Xử lý đơn hàng",color:"#f59e0b",parentKey:"WATCHSHOP"},owner);
  assert.equal((await listPersonalCategories(owner.id)).find(kind=>kind.key==="WATCHSHOP_ORDER")!.color,"#f59e0b");
  const before=await prisma.personalWorkCategory.findUniqueOrThrow({where:{userId_key:{userId:owner.id,key:"WATCHSHOP_ORDER"}}});
  await new Promise(resolve=>setTimeout(resolve,20));await resolvePersonalCategory(owner.id,"WATCHSHOP_ORDER");
  assert.equal((await prisma.personalWorkCategory.findUniqueOrThrow({where:{id:before.id}})).updatedAt.getTime(),before.updatedAt.getTime(),"resolving an existing kind does not write it");
  const racing=await Promise.all(Array.from({length:3},()=>resolvePersonalCategory(other.id,"WATCHSHOP_MEDIA")));
  assert.equal(new Set(racing.map(kind=>kind.id)).size,1,"concurrent first selection retains one user kind");

  assert.equal((await listPersonalCategories(other.id)).find(kind=>kind.key==="WATCHSHOP_ORDER")!.color,"#2563eb");
  await savePersonalCategory({label:"Xử lý bảo hành",color:"#10b981",parentKey:"WATCHSHOP"},owner);
  const kind=(await listPersonalCategories(owner.id)).find(kind=>kind.label==="Xử lý bảo hành")!;
  await assert.rejects(()=>resolvePersonalCategory(other.id,kind.key));
  await assert.rejects(()=>savePersonalCategory({key:kind.key,label:"Stolen",color:"#123456",parentKey:"WATCHSHOP"},other));
  await assert.rejects(()=>savePersonalCategory({label:"Bad parent",color:"#123456",parentKey:"ADMIN"},owner));
  const resolved=await resolvePersonalCategory(owner.id,kind.key);assert.equal(resolved.domain,"WATCHSHOP");
  const item=await prisma.taskItem.create({data:{title:"Kiểm tra máy",personalOwnerUserId:owner.id,personalCategoryId:resolved.id,progressPercent:40,note:"Preserve history"}});itemId=item.id;
  const read=()=>getPersonalWorkPageData(owner,{ids:[item.id],summary:true});
  const projected=(await read()).items.find(row=>row.id===item.id)!;
  assert.equal(projected.category.key,"WATCHSHOP");assert.equal(projected.workKind?.key,kind.key);assert.equal(projected.domain,"WATCHSHOP");
  await savePersonalCategory({key:kind.key,label:"Theo dõi bảo hành",color:"#8b5cf6",parentKey:"WATCHSHOP"},owner);
  assert.equal((await read()).items.find(row=>row.id===item.id)!.workKind?.label,"Theo dõi bảo hành");
  await assert.rejects(()=>deletePersonalCategory({key:kind.key,replacementKey:"WATCHSHOP"},other));
  await deletePersonalCategory({key:kind.key,replacementKey:"WATCHSHOP_ORDER"},owner);
  const after=(await read()).items.find(row=>row.id===item.id)!;
  assert.equal(after.workKind?.key,"WATCHSHOP_ORDER");assert.equal(after.title,"Kiểm tra máy");assert.equal(after.progressPercent,40);
  assert.equal((await prisma.taskItem.findUniqueOrThrow({where:{id:item.id}})).note,"Preserve history");
  await assert.rejects(()=>deletePersonalCategory({key:"WATCHSHOP_ORDER",replacementKey:"WATCHSHOP"},owner));
  console.log("PASS WatchShop kinds: presets, user-scoped colors, CRUD/ownership, parent projection and replacement preserving work/history.");
 }finally{if(itemId)await prisma.taskItem.delete({where:{id:itemId}});for(const user of users)await prisma.user.delete({where:{id:user.id}});await prisma.$disconnect();}
})().catch(error=>{console.error(error);process.exitCode=1});
