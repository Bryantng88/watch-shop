import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {prisma} from "../../src/server/db/client";
import {assistantWorker,drainAutomaticAssistantActions,listAssistant,sendAssistant} from "../../src/domains/ai-assistant/server/service";
import {sendChat,chatMessages} from "../../src/domains/internal-chat/server/chat.service";
import {createChatGroup} from "../../src/domains/internal-chat/server/chat-group.service";
import {drainChatBenInvocations,publishChatBenReplies} from "../../src/domains/internal-chat/server/chat-ben.service";
import {getChatBenResult} from "../../src/domains/internal-chat/server/chat-ben-result.service";
import type {AssistantState} from "../../src/domains/ai-assistant/server/conversation-state";
import type {PersonalWorkPlan} from "../../src/domains/ai-assistant/personal-work-contract";

async function main(){
 const url=new URL(process.env.DATABASE_URL||"");assert.ok(["127.0.0.1","localhost","[::1]"].includes(url.hostname)&&url.pathname==="/personal_codex_test","isolated loopback test DB required");
 Object.assign(process.env,{NODE_ENV:"test",APP_URL:"http://127.0.0.1:3000",CUSTOMER_AI_ENABLED:"1",PERSONAL_CODEX_ENABLED:"1",PERSONAL_CODEX_ENVIRONMENT:"staging",PERSONAL_CODEX_WORKER_TOKEN:"local-fixture-not-a-production-token-0000"});
 const adminRole=await prisma.role.upsert({where:{name:"ADMIN"},create:{name:"ADMIN"},update:{}});
 const noWork=await prisma.role.create({data:{name:"AUTO_NO_WORK_"+randomUUID(),permissions:{connectOrCreate:{where:{code:"PRODUCT_VIEW"},create:{code:"PRODUCT_VIEW"}}}}});
 const owner=await prisma.user.create({data:{name:"Automatic fixture owner",roles:{connect:{id:adminRole.id}}}}),peer=await prisma.user.create({data:{name:"Automatic fixture peer",roles:{connect:{id:noWork.id}}}});
 const actor={id:owner.id,roles:["ADMIN"],permissions:[]};
 const group=await createChatGroup({requestId:randomUUID(),name:"Auto fixture "+randomUUID(),memberIds:[peer.id]},actor);
 const title="Find watch glass "+randomUUID();
 const plan:PersonalWorkPlan={kind:"TASK",title,note:null,categoryKey:"GENERAL",workType:null,dueAt:null,scheduledEndAt:null,tags:[],shares:[],priority:"MEDIUM",checklist:[],syncGoogle:false};
 const sent=await sendChat({conversationId:group.id,requestId:randomUUID(),body:"@Ben Create my task: "+title,mentions:[],references:[],attachmentIds:[]},actor);
 await drainChatBenInvocations();
 const run=(await assistantWorker("claim",{})).run as {id:string;leaseToken:string;text:string};assert.equal(JSON.parse(run.text).automaticActions,true);
 await assistantWorker("lookup",{...run,lookup:{tool:"personalWork.categories"}});
 await assistantWorker("finish",{...run,reply:"The old model review wording must not become a second approval.",personalWorkPlan:plan});
 assert.equal(await prisma.taskItem.count({where:{title}}),1,"one current command creates the task without a review click");
 const completed=(await listAssistant(owner.id,run.id)).conversations[0];assert.equal(completed.personalWorkDraft,undefined);assert.equal(completed.pendingReview,undefined);assert.equal(completed.createdPersonalWork?.length,1);
 const persisted=await prisma.customerAssistantConversation.findUniqueOrThrow({where:{id:run.id}}),state=persisted.state as unknown as AssistantState;
 assert.equal(state.automaticExecution?.status,"SUCCEEDED");
 assert.ok(!("automaticExecution" in completed)&&!("automaticActions" in completed),"internal delivery authority is never a client DTO");
 // Simulate losing the final delivery acknowledgement after the canonical commit.
 state.automaticExecution!.status="QUEUED";
 await prisma.customerAssistantConversation.update({where:{id:run.id},data:{state:JSON.parse(JSON.stringify(state))}});
 await Promise.all([drainAutomaticAssistantActions(),drainAutomaticAssistantActions()]);
 assert.equal(await prisma.taskItem.count({where:{title}}),1,"concurrent crash recovery reuses the canonical receipt");
 await publishChatBenReplies();
 const invocation=await prisma.internalChatBenInvocation.findUniqueOrThrow({where:{sourceMessageId:sent.id}});
 const page=await chatMessages(group.id,actor);assert.ok(page.items.find(item=>item.id===invocation.replyMessageId)?.body.includes("Đã tạo"),"caller sees the real result where Ben was tagged");
 assert.equal((await getChatBenResult(invocation.replyMessageId!,actor)).conversation.id,run.id);
 await assert.rejects(getChatBenResult(invocation.replyMessageId!,{id:peer.id,roles:[],permissions:[]}));
 // A legacy draft is not adopted automatically. Inject the exact trusted queued
 // state only to exercise loss of authority before the durable command runs.
 const stoppedTitle="Revoked before execution "+randomUUID();
 const standalone=await sendAssistant(owner.id,{requestKey:randomUUID(),text:"Create a task: "+stoppedTitle});
 const stopped=(await assistantWorker("claim",{})).run as {id:string;leaseToken:string};assert.equal(stopped.id,standalone.id);
 await assistantWorker("lookup",{...stopped,lookup:{tool:"personalWork.categories"}});
 await assistantWorker("finish",{...stopped,reply:"Compatibility review",personalWorkPlan:{...plan,title:stoppedTitle}});
 assert.equal(await prisma.taskItem.count({where:{title:stoppedTitle}}),0,"old/non-chat drafts are never swept into automatic execution");
 const row=await prisma.customerAssistantConversation.findUniqueOrThrow({where:{id:stopped.id}}),snapshot=row.state as unknown as AssistantState;
 snapshot.automaticExecution={kind:"personal-work",revision:row.revision,sourceMessageId:snapshot.messages.filter(m=>m.role==="user").at(-1)!.id,status:"QUEUED"};
 await prisma.customerAssistantConversation.update({where:{id:row.id},data:{state:JSON.parse(JSON.stringify(snapshot))}});
 await prisma.user.update({where:{id:owner.id},data:{roles:{set:[{id:noWork.id}]}}});
 await drainAutomaticAssistantActions();assert.equal(await prisma.taskItem.count({where:{title:stoppedTitle}}),0,"write-time permission loss blocks execution");
 console.log("PASS automatic chat work: immediate canonical creation, source result, no private leak, fenced replay, old-draft isolation and revoked authority");
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>prisma.$disconnect());
