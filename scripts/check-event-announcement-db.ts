import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {prisma} from "../src/server/db/client";
import {createPersonalWorkItem} from "../src/domains/personal-work/server/personal-work.service";
import {personalEventAudience} from "../src/domains/personal-work/server/event-audience.service";
import {recordPersonalWorkViewed} from "../src/domains/personal-work/server/personal-work-viewed.service";
async function main(){
 const url=new URL(process.env.DATABASE_URL||"");assert(["localhost","127.0.0.1"].includes(url.hostname)&&url.pathname==="/chat_test","Disposable loopback chat_test only");
 const suffix=randomUUID(),role=await prisma.role.create({data:{name:`EVENT_ROLE_${suffix}`,permissions:{connectOrCreate:{where:{code:"TASK_VIEW"},create:{code:"TASK_VIEW"}}}}});
 const users=await Promise.all(["Owner","A","B","C"].map(name=>prisma.user.create({data:{name:`Event ${name} ${suffix}`,roles:{connect:{id:role.id}}}})));const [owner,a,b,c]=users;
 const inactive=await prisma.user.create({data:{name:`Event inactive ${suffix}`,isActive:false,roles:{connect:{id:role.id}}}});const stranger=await prisma.user.create({data:{name:`Event no access ${suffix}`}});users.push(inactive,stranger);
 const group=await prisma.internalChatConversation.create({data:{key:`GROUP:${owner.id}:${suffix}`,kind:"COMMON",name:"Nhóm sự kiện mẫu",createdByUserId:owner.id,membershipConfigured:true,memberships:{create:[owner,a,b,inactive,stranger].map(user=>({userId:user.id,joinedVersion:1}))}}});
 const privateGroup=await prisma.internalChatConversation.create({data:{key:`GROUP:${c.id}:${randomUUID()}`,kind:"COMMON",name:"Không được xem",createdByUserId:c.id,membershipConfigured:true,memberships:{create:{userId:c.id,joinedVersion:1}}}});
 const auth={id:owner.id,roles:[role.name],permissions:["TASK_VIEW"]},requestId=randomUUID();
 const adminRole=await prisma.role.upsert({where:{name:"ADMIN"},create:{name:"ADMIN"},update:{}});const observer=await prisma.user.create({data:{name:`Event observer ${suffix}`,roles:{connect:{id:adminRole.id}}}});users.push(observer);
 const input={title:"Thông báo nghỉ lễ",note:"Cửa hàng nghỉ ngày 1/1",domain:"GENERAL" as const,categoryKey:"GENERAL",workType:"EVENT",dueAt:null,scheduledEndAt:null,reminderMinutes:null,targets:[],eventAudienceKeys:[`CHAT:${group.id}`,`ROLE:${role.name}`],eventRequestId:requestId};
 try{
 const options=await personalEventAudience(auth);assert(options.some(row=>row.key===`CHAT:${group.id}`));assert(!options.some(row=>row.key===`CHAT:${privateGroup.id}`));
 const [created,repeated]=await Promise.all([createPersonalWorkItem(input,auth,prisma,{deferConsumers:()=>{}}),createPersonalWorkItem(input,auth,prisma,{deferConsumers:()=>{}})]);assert.equal(created.id,repeated.id);assert.equal(created.id,requestId);assert.equal(created.dueAt,null);assert.equal(created.scheduledEndAt,null);assert.equal(await prisma.taskExecution.count({where:{taskItemId:created.id}}),0);
 const shares=await prisma.personalTaskShare.findMany({where:{taskItemId:created.id}});assert.deepEqual(shares.map(row=>row.userId).sort(),[a.id,b.id,c.id].sort());assert(shares.every(row=>row.accessLevel==="VIEWER"&&row.firstViewedAt===null));
 assert.equal(await prisma.notification.count({where:{metadata:{path:["taskItemId"],equals:created.id},userId:{in:[stranger.id,observer.id]}}}),0);
 await recordPersonalWorkViewed(created.id,{id:a.id});const receipt=await prisma.personalTaskShare.findUniqueOrThrow({where:{taskItemId_userId:{taskItemId:created.id,userId:a.id}}});assert(receipt.firstViewedAt);
 await createPersonalWorkItem(input,auth,prisma,{deferConsumers:()=>{}});assert.equal(await prisma.taskItem.count({where:{id:created.id}}),1);assert.equal(await prisma.personalTaskShare.count({where:{taskItemId:created.id}}),3);assert.equal((await prisma.personalTaskShare.findUniqueOrThrow({where:{taskItemId_userId:{taskItemId:created.id,userId:a.id}}})).firstViewedAt?.getTime(),receipt.firstViewedAt.getTime());
 const rejected=randomUUID();await assert.rejects(()=>createPersonalWorkItem({...input,eventRequestId:rejected,eventAudienceKeys:[`CHAT:${privateGroup.id}`]},auth,prisma,{deferConsumers:()=>{}}));assert.equal(await prisma.taskItem.count({where:{id:rejected}}),0,"inaccessible group rolls back creation and shares");
 await prisma.internalChatMembership.updateMany({where:{conversationId:group.id,userId:owner.id,leftAt:null},data:{leftAt:new Date()}});assert(!(await personalEventAudience(auth)).some(row=>row.key===`CHAT:${group.id}`));
 console.log("PASS event DB: current chat membership + role selection, no schedule/targets, active eligible deduped VIEWER grants, actual detail receipt, idempotent retry, rollback on foreign/revoked groups.");
 }finally{await prisma.taskItem.deleteMany({where:{personalOwnerUserId:owner.id}});await prisma.internalChatConversation.deleteMany({where:{id:{in:[group.id,privateGroup.id]}}});await prisma.notification.deleteMany({where:{userId:{in:users.map(user=>user.id)}}});await prisma.user.deleteMany({where:{id:{in:users.map(user=>user.id)}}});await prisma.role.delete({where:{id:role.id}});}
}
main().finally(()=>prisma.$disconnect());
