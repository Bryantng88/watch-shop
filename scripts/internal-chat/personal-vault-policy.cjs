/* eslint-disable @typescript-eslint/no-require-imports -- Isolated command boundary tests; no real storage or database. */
const {buildSync}=require('esbuild'),vm=require('node:vm'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
let quota=8n,active=true,member=true,canMedia=true,admin=false,writes=0,copies=0,reservations=0,releases=0,failCopy=false,failRelease=false;
const files=new Map(),invocation={id:randomUUID(),requesterId:'owner',requesterMembershipId:'period1',assistantConversationId:'assistant',status:'COMPLETED',vaultTransfer:null,source:{senderId:'owner',conversationId:'group',sequence:1n,attachments:[]}};
const matches=(file,where)=>file&&(!where.userId||file.userId===where.userId)&&(!where.ready||file.ready)&&(!where.mimeType||file.mimeType===where.mimeType)&&(!where.id?.in||where.id.in.includes(file.id));
let queue=Promise.resolve();
const db={
 user:{findFirst:async args=>active&&(!args.where.roles||admin)?{id:'owner',name:'Owner',roles:admin?[{name:'ADMIN'}]:[{name:'STAFF'}]}:null,findUniqueOrThrow:async()=>({personalStorageQuotaBytes:quota,roles:admin?[{name:'ADMIN',permissions:[]}]:[{name:'STAFF',permissions:canMedia?[{code:'MEDIA_VIEW'},{code:'PRODUCT_UPDATE'}]:[]}]} )},
 personalVaultFile:{deleteMany:async({where})=>{const file=files.get(where.id);if(file&&file.userId===where.userId){files.delete(where.id);return {count:1};}return {count:0};},findUnique:async args=>files.get(args.where.id),findFirst:async args=>matches(files.get(args.where.id),args.where)?files.get(args.where.id):null,findMany:async args=>[...files.values()].filter(file=>matches(file,args.where)),aggregate:async args=>{const rows=[...files.values()].filter(file=>matches(file,args.where));return {_sum:{sizeBytes:rows.reduce((sum,file)=>sum+file.sizeBytes,0)},_count:rows.length};},create:async args=>{const file={...args.data,ready:false,createdAt:new Date()};files.set(file.id,file);return file;},update:async args=>Object.assign(files.get(args.where.id),args.data)},
 internalChatConversation:{findUnique:async()=>({id:'group',kind:'COMMON',membershipConfigured:true,memberships:member?[{id:'period1',userId:'owner',leftAt:null,visibleAfterSequence:0n}]:[]})},
 internalChatBenInvocation:{findFirst:async()=>invocation,findUnique:async args=>(args.where.id&&args.where.id!==invocation.id)||(args.where.assistantConversationId&&args.where.assistantConversationId!=='assistant')?null:invocation,findUniqueOrThrow:async()=>invocation,findMany:async args=>args?.where?.assistantConversationId?[invocation]:invocation.vaultTransfer?.status==='APPROVED'?[invocation]:[],update:async args=>Object.assign(invocation,args.data),updateMany:async args=>{if(invocation.vaultTransfer?.status===args.where.vaultTransfer.equals)Object.assign(invocation,args.data);return {count:1};}},
 $queryRaw:async()=>[],
 $transaction:fn=>{const result=queue.then(()=>fn(db));queue=result.catch(()=>{});return result;},
};
const ports={
 'vault-db':{prisma:db},
 'vault-validation':{verifyChatFile:async bytes=>({bytes,mime:'image/webp'})},
 'vault-media':{reserveVaultMedia:async(_db,input)=>{reservations++;return {id:input.id};},writeVaultMedia:async()=>{writes++;return {etag:'verified'};},finishVaultMedia:async()=>{},readVaultMedia:async()=>({bytes:new Uint8Array([1])})},
 'vault-copy':{releaseTransferredVaultSource:async()=>{if(failRelease)throw Error('Release unavailable');releases++;},copyVaultToMediaSource:async(input)=>{if(failCopy)throw Error('Copy unavailable');copies++;return {storageKey:`media/${input.segment.toLowerCase()}/${input.destination.toLowerCase()}/${input.id}-${input.fileId}.webp`};}},
};
function load(entry){const compiled=buildSync({entryPoints:[entry],bundle:true,platform:'node',format:'cjs',write:false,packages:'external',alias:{'@/server/db/client':'vault-db','@/domains/media/application/private-vault-media':'vault-media','@/domains/media/application/vault-source-transfer':'vault-copy','@/domains/internal-chat/server/chat-file-validation':'vault-validation'},external:Object.keys(ports)}).outputFiles[0].text;const port={exports:{}};vm.runInNewContext(compiled,{module:port,exports:port.exports,require:name=>ports[name]||require(name)});return port.exports;}
(async()=>{
 const workerRelease=require('node:fs').readFileSync('ops/deployment/Dockerfile.ben-quick-name','utf8');
 assert.ok(workerRelease.includes('FROM ${BASE_WORKER_IMAGE}'),'release preserves the configured worker runtime');
 for(const source of ['customer-assistant-protocol.mjs','customer-turn-schema.json'])assert.ok(workerRelease.includes('ops/codex-worker/'+source),'production worker ships '+source);
 const vault=load('src/domains/internal-chat/server/personal-vault.service.ts'),transfer=load('src/domains/internal-chat/server/vault-transfer.service.ts'),policy=load('src/domains/internal-chat/server/user-collaboration-policy.ts');
 const actor={id:'owner',roles:['ADMIN'],permissions:['MEDIA_VIEW','PRODUCT_UPDATE']}; // Spoofed snapshots must not grant live rights.
 const input={id:randomUUID(),name:'photo.jpg',mimeType:'image/jpeg',bytes:new Uint8Array([1,2,3,4])};
 await vault.uploadPersonalVaultFile(actor,input);await vault.uploadPersonalVaultFile(actor,input);
 assert.equal(reservations,1);assert.equal(writes,1,'retry reuses the stored private object');
 await assert.rejects(vault.uploadPersonalVaultFile({...actor,id:'another'},input),/thay đổi/);
 const attempts=await Promise.allSettled([1,2].map(()=>vault.uploadPersonalVaultFile(actor,{...input,id:randomUUID()})));
 assert.equal(attempts.filter(result=>result.status==='fulfilled').length,1,'reserved and stored bytes share one quota');
 quota=0n;assert.ok(await vault.readPersonalVaultFile(actor,input.id),'lower quota does not remove old files');
 await assert.rejects(vault.uploadPersonalVaultFile(actor,{...input,id:randomUUID()}),/chưa cấp/);
 await assert.rejects(policy.userCollaborationChanges({manageGroups:true,quotaMb:1},actor),/Chỉ admin/);
 assert.equal((await vault.personalVaultOverview(actor)).manageStorageHref,undefined);admin=true;assert.equal((await vault.personalVaultOverview(actor)).manageStorageHref,'/admin/users?q=owner');admin=false;
 admin=true;assert.equal((await policy.userCollaborationChanges({manageGroups:true,quotaMb:2},actor)).personalStorageQuotaBytes,2097152n);admin=false;
 invocation.source.attachments=[{id:input.id,uploaderId:'owner',ready:true,deletionQueuedAt:null}];
 const plan={sourceMessageId:invocation.id,attachmentIds:[input.id],destination:'INLINE',segment:'MEN'};
 await assert.rejects(transfer.prepareVaultTransfer(db,'assistant','owner',randomUUID(),JSON.stringify(plan)),/đã cũ/);
 await assert.rejects(transfer.prepareVaultTransfer(db,'assistant','owner',invocation.id,JSON.stringify({...plan,attachmentIds:[randomUUID()]})),/đính kèm/);
 canMedia=false;await assert.rejects(transfer.prepareVaultTransfer(db,'assistant','owner',invocation.id,JSON.stringify(plan)),/chưa có quyền/);canMedia=true;
 await transfer.prepareVaultTransfer(db,'assistant','owner',invocation.id,JSON.stringify(plan));assert.equal(copies,0,'model can prepare, never execute');
 await assert.rejects(transfer.approveVaultTransfer(invocation.id,invocation.vaultTransfer.reviewKey,{...actor,id:'another'}),/Không tìm thấy/);
 await assert.rejects(transfer.approveVaultTransfer(invocation.id,randomUUID(),actor),/thay đổi/);
 await transfer.approveVaultTransfer(invocation.id,invocation.vaultTransfer.reviewKey,actor);member=false;await transfer.drainVaultTransfers();assert.equal(copies,0,'removed member cannot execute approved work');assert.equal(invocation.vaultTransfer.status,'FAILED');
 member=true;await transfer.approveVaultTransfer(invocation.id,invocation.vaultTransfer.reviewKey,actor);await transfer.drainVaultTransfers();await transfer.drainVaultTransfers();assert.equal(copies,1);assert.equal(releases,1);assert.equal(files.has(input.id),false,'successful transfer releases private quota');assert.equal(invocation.vaultTransfer.status,'SUCCEEDED');assert.equal(transfer.vaultTransferReview(invocation.id,invocation.vaultTransfer).location,'media/men/inline');
 invocation.vaultTransfer=null;
 await assert.rejects(transfer.prepareVaultTransfer(db,'assistant','owner',invocation.id,JSON.stringify(plan)),/đính kèm/);
 quota=8n;await vault.uploadPersonalVaultFile(actor,input);
 await transfer.prepareVaultTransfer(db,'assistant','owner',invocation.id,JSON.stringify(plan));
 await transfer.drainVaultTransfers();assert.equal(copies,1,'preparation and old saved reviews never copy by themselves');
 await assert.rejects(transfer.queueAutomaticVaultTransfer(db,'assistant','owner',randomUUID()),/đã thay đổi/);
 canMedia=false;await assert.rejects(transfer.queueAutomaticVaultTransfer(db,'assistant','owner',invocation.id),/chưa có quyền/);canMedia=true;
 await transfer.queueAutomaticVaultTransfer(db,'assistant','owner',invocation.id);failCopy=true;await transfer.drainVaultTransfers();assert.equal(files.has(input.id),true,'failed copy retains private original');assert.equal(releases,1);failCopy=false;await transfer.approveVaultTransfer(invocation.id,invocation.vaultTransfer.reviewKey,actor);failRelease=true;await transfer.drainVaultTransfers();assert.equal(files.has(input.id),true,'failed cleanup retains quota record for retry');failRelease=false;await transfer.approveVaultTransfer(invocation.id,invocation.vaultTransfer.reviewKey,actor);const beforeRetry=copies;await transfer.drainVaultTransfers();await transfer.drainVaultTransfers();assert.equal(copies,beforeRetry+1,'fresh validated finish executes once without another approval');
 invocation.vaultTransfer=null;
 const batch=Array.from({length:20},(_,i)=>({id:randomUUID(),userId:'owner',name:`batch-${i}.webp`,ready:true,mimeType:'image/webp',sizeBytes:1}));
 for(const file of batch)files.set(file.id,file);
 invocation.source.attachments=batch.map(file=>({id:file.id,uploaderId:'owner',ready:true,deletionQueuedAt:null}));
 const batchPlan={...plan,attachmentIds:batch.map(file=>file.id)};
 const {sendChatInput}=load('src/domains/internal-chat/shared/chat-input.ts');
 const send={conversationId:'group',requestId:randomUUID(),body:'',attachmentIds:batchPlan.attachmentIds};
 assert.equal(sendChatInput.parse(send).attachmentIds.length,20);assert.equal(sendChatInput.safeParse({...send,attachmentIds:[...send.attachmentIds,randomUUID()]}).success,false);
 await assert.rejects(transfer.prepareVaultTransfer(db,'assistant','owner',invocation.id,JSON.stringify({...batchPlan,attachmentIds:[...batchPlan.attachmentIds,randomUUID()]})),error=>error.name==='ZodError');
 await transfer.prepareVaultTransfer(db,'assistant','owner',invocation.id,JSON.stringify(batchPlan));
 await transfer.queueAutomaticVaultTransfer(db,'assistant','owner',invocation.id);
 await transfer.drainVaultTransfers();await transfer.drainVaultTransfers();
 assert.equal(copies,beforeRetry+21,'all twenty images transfer once');assert.equal(releases,22);for(const file of batch)assert.equal(files.has(file.id),false);assert.equal(invocation.vaultTransfer.status,'SUCCEEDED');assert.equal(transfer.vaultTransferReview(invocation.id,invocation.vaultTransfer).status,'SUCCEEDED','twenty source keys remain readable after completion');
 active=false;await assert.rejects(vault.personalVaultOverview(actor),/đang hoạt động/);
 console.log('PASS private file isolation, quota reservations, retry, reduced quota, live admin settings, source-bound review, explicit approval, permission/member revocation and idempotent execution');
})().catch(error=>{console.error(error);process.exitCode=1;});
