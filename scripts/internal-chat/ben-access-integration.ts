import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {prisma} from "../../src/server/db/client";
import {sendAssistant,assistantWorker,approveAssistantBenAccess,listAssistant} from "../../src/domains/ai-assistant/server/service";
import {drainBenAccessJobs} from "../../src/domains/user/server/ben-access.service";
import {chatBootstrap,chatMessages,sendChat} from "../../src/domains/internal-chat/server/chat.service";
import {drainChatBenInvocations,publishChatBenReplies} from "../../src/domains/internal-chat/server/chat-ben.service";
import type {AssistantState} from "../../src/domains/ai-assistant/server/conversation-state";
import type {ReviewBinding} from "../../src/domains/ai-assistant/review-approval";

async function main(){
 const url=new URL(process.env.DATABASE_URL||"");assert.ok(["127.0.0.1","localhost","[::1]"].includes(url.hostname)&&url.pathname==="/personal_codex_test","isolated loopback personal_codex_test required");
 Object.assign(process.env,{NODE_ENV:"test",APP_URL:"http://127.0.0.1:3000",CUSTOMER_AI_ENABLED:"1",PERSONAL_CODEX_ENABLED:"1",PERSONAL_CODEX_ENVIRONMENT:"staging",PERSONAL_CODEX_WORKER_TOKEN:"local-test-placeholder-not-a-secret-0000",BEN_ACCESS_ENABLED:"1",BEN_ACCESS_API_TOKEN:"local-test-cloudflare-not-a-real-token",BEN_ACCESS_ACCOUNT_ID:"a".repeat(32),BEN_ACCESS_APPLICATION_ID:"11111111-1111-4111-8111-111111111111",BEN_ACCESS_TEMPLATE_POLICY_ID:"22222222-2222-4222-8222-222222222222"});
 const adminRole=await prisma.role.upsert({where:{name:"ADMIN"},create:{name:"ADMIN"},update:{}}),role=await prisma.role.create({data:{name:"ACCESS_FIXTURE_"+randomUUID(),permissions:{connectOrCreate:{where:{code:"TASK_VIEW"},create:{code:"TASK_VIEW"}}}}});
 const owner=await prisma.user.create({data:{name:"Access fixture admin",roles:{connect:{id:adminRole.id}}}}),member=await prisma.user.create({data:{name:"Access fixture member",roles:{connect:{id:role.id}}}});
 const suffix=randomUUID().slice(0,8);const target=await prisma.user.create({data:{id:"c"+randomUUID().replaceAll("-","").slice(0,24),name:"Access target "+suffix,email:`fixture-${suffix}@gmail.com`,username:`access-${suffix}`,passwordHash:"fixture-password-not-used",personalStorageQuotaBytes:123456,roles:{connect:{id:role.id}}}});
 const policies:Record<string,unknown>[]=[{id:process.env.BEN_ACCESS_TEMPLATE_POLICY_ID,name:"Fixture template",decision:"allow",include:[{email:{email:"existing.fixture@gmail.com"}}],require:[{login_method:{id:"fixture-google-idp"}}],exclude:[],session_duration:"8h"}];let writes=0;let beforeList:(()=>Promise<void>)|undefined;
 const oldFetch=globalThis.fetch;
 globalThis.fetch=async(input,options)=>{const endpoint=new URL(String(input));assert.equal(endpoint.origin,"https://api.cloudflare.com","no real external calls in integration");let result:unknown;if(options?.method==="POST"){writes++;result={...JSON.parse(String(options.body)),id:randomUUID()};policies.push(result as Record<string,unknown>);}else if(endpoint.pathname.endsWith("/policies/"+process.env.BEN_ACCESS_TEMPLATE_POLICY_ID))result=policies[0];else if(endpoint.pathname.endsWith("/policies")){if(beforeList){const effect=beforeList;beforeList=undefined;await effect();}result=policies;}else result={domain:"ben.vinticwatches.vn",type:"self_hosted",allowed_idps:["fixture-google-idp"]};return Response.json({success:true,result,result_info:{total_pages:1}});};
 const actor={id:owner.id,roles:["ADMIN"],permissions:[]};
 try{
  const nonAdmin=await sendAssistant(member.id,{requestKey:randomUUID(),text:"Can I grant access?"});const deniedRun=(await assistantWorker("claim",{})).run as {id:string;leaseToken:string;text:string};assert.equal(deniedRun.id,nonAdmin.id);assert.ok(!JSON.parse(deniedRun.text).requester.allowedLookups.includes("benAccess.prepare"));const denied=await assistantWorker("lookup",{id:deniedRun.id,leaseToken:deniedRun.leaseToken,lookup:{tool:"users.search",query:target.email}});assert.equal((denied.evidence as {result:{accessDenied?:boolean}}).result.accessDenied,true);assert.ok(!JSON.stringify((denied.evidence as {result:unknown}).result).includes(target.email!));await assistantWorker("finish",{id:deniedRun.id,leaseToken:deniedRun.leaseToken,reply:"No access grant available."});
  async function prepare(vault=false){
   let id:string;let invocationId:string|undefined;let vaultId:string|undefined;
   if(vault){vaultId=(await chatBootstrap(actor)).conversations.find(c=>c.isVault)!.id;const sent=await sendChat({conversationId:vaultId,requestId:randomUUID(),body:`Grant Ben access for ${target.email}`,mentions:[],references:[],attachmentIds:[]},actor);await drainChatBenInvocations();const invocation=await prisma.internalChatBenInvocation.findUniqueOrThrow({where:{sourceMessageId:sent.id}});id=invocation.assistantConversationId!;invocationId=invocation.id;}
   else id=(await sendAssistant(owner.id,{requestKey:randomUUID(),text:`Grant Ben access for ${target.email}`})).id;
   const run=(await assistantWorker("claim",{})).run as {id:string;leaseToken:string;text:string};assert.equal(run.id,id);const currentUserMessage=JSON.parse(run.text).currentUserMessage;
   await assistantWorker("lookup",{id,leaseToken:run.leaseToken,lookup:{tool:"users.search",query:target.email}});
   const stale=await assistantWorker("lookup",{id,leaseToken:run.leaseToken,lookup:{tool:"benAccess.prepare",query:JSON.stringify({intent:"GRANT_BEN_ACCESS",sourceMessageId:randomUUID(),userId:target.id})}});
   assert.equal((stale.evidence as {result:{lookupRejected?:boolean}}).result.lookupRejected,true);
   const batch=await assistantWorker("lookup",{id,leaseToken:run.leaseToken,lookup:{tool:"benAccess.prepare",query:JSON.stringify({intent:"GRANT_BEN_ACCESS",sourceMessageId:currentUserMessage.id,userIds:[target.id,member.id]})}});
   assert.equal((batch.evidence as {result:{lookupRejected?:boolean}}).result.lookupRejected,true);
   assert.equal((await listAssistant(owner.id,id)).conversations[0].benAccessDraft,undefined,"invalid proposals never create an actionable review");
   await assistantWorker("lookup",{id,leaseToken:run.leaseToken,lookup:{tool:"benAccess.prepare",query:JSON.stringify({intent:"GRANT_BEN_ACCESS",sourceMessageId:currentUserMessage.id,userId:target.id})}});
   await assistantWorker("finish",{id,leaseToken:run.leaseToken,reply:"Draft prepared."});await publishChatBenReplies();
   const conversation=(await listAssistant(owner.id,id)).conversations[0];assert.equal(conversation.benAccessDraft!.email,target.email);assert.equal(conversation.pendingReview!.kind,"ben-access");
   const pending=conversation.pendingReview!;return {id,review:{kind:pending.kind,revision:pending.revision,token:pending.token} as ReviewBinding,invocationId,vaultId};
  }
  const prepared=await prepare(true);assert.equal(writes,0,"preparation never grants access");
  const page=await chatMessages(prepared.vaultId!,actor),inline=page.items.find(m=>m.ben?.benAccess)?.ben?.benAccess;assert.equal(inline?.draft?.email,target.email,"admin vault shows compact inline review");assert.equal(inline?.review?.token,prepared.review.token);await assert.rejects(chatMessages(prepared.vaultId!,{id:member.id,roles:[],permissions:["TASK_VIEW"]}));
  await assert.rejects(approveAssistantBenAccess(member.id,prepared.id,prepared.review));await assert.rejects(approveAssistantBenAccess(owner.id,prepared.id,{...prepared.review,token:"0".repeat(64)}));
  await approveAssistantBenAccess(owner.id,prepared.id,prepared.review);await approveAssistantBenAccess(owner.id,prepared.id,prepared.review);assert.equal(writes,0,"approval queues durable work before any external call");
  await drainBenAccessJobs();assert.equal(writes,1);const completed=(await listAssistant(owner.id,prepared.id)).conversations[0];assert.equal(completed.benAccessJob?.status,"SUCCEEDED");assert.equal(completed.benAccessAudit?.length,1);await drainBenAccessJobs();await approveAssistantBenAccess(owner.id,prepared.id,prepared.review);assert.equal(writes,1);
  const unchanged=await prisma.user.findUniqueOrThrow({where:{id:target.id},include:{roles:true}});assert.equal(unchanged.passwordHash,"fixture-password-not-used");assert.equal(unchanged.username,target.username);assert.equal(unchanged.personalStorageQuotaBytes,123456n);assert.equal(unchanged.roles[0].id,role.id);
  const revoke=await prepare();await approveAssistantBenAccess(owner.id,revoke.id,revoke.review);beforeList=()=>prisma.user.update({where:{id:owner.id},data:{roles:{set:[{id:role.id}]}}}).then(()=>undefined);await drainBenAccessJobs();assert.equal(writes,1,"revocation during Cloudflare reads blocks the write fence");const cancelled=(await prisma.customerAssistantConversation.findUniqueOrThrow({where:{id:revoke.id}})).state as unknown as AssistantState;assert.equal(cancelled.benAccessJob?.status,"CANCELLED");
  const hidden=(await listAssistant(owner.id,revoke.id)).conversations[0];assert.equal(hidden.benAccessJob,undefined);assert.equal(hidden.benAccessAudit,undefined);assert.ok(!hidden.messages.some(m=>m.role==="assistant"&&m.text.includes(target.email!)),"admin answer redacted after revocation");
  await prisma.user.update({where:{id:owner.id},data:{roles:{set:[{id:adminRole.id}]}}});
  const changed=await prepare();await sendAssistant(owner.id,{id:changed.id,requestKey:randomUUID(),text:"duyệt",reviewApproval:changed.review});await prisma.user.update({where:{id:target.id},data:{email:`changed-${suffix}@gmail.com`}});await drainBenAccessJobs();assert.equal(writes,1,"changed target email invalidates approved work");
  console.log("PASS isolated Ben access integration: admin/source-bound preparation, private inline vault review, explicit immutable approval, durable replay, conditions, write-time revocation, target change and unchanged roles/password/quota");
 }finally{globalThis.fetch=oldFetch;}
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>prisma.$disconnect());
