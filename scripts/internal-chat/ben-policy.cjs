/* eslint-disable @typescript-eslint/no-require-imports -- Isolated server protocol policy checks, no live DB or model. */
const {buildSync}=require('esbuild'),vm=require('node:vm'),assert=require('node:assert/strict');
function load(entry,extra={}){const code=buildSync({entryPoints:[entry],bundle:true,platform:'node',format:'cjs',write:false,packages:'external',alias:{'@/server/db/client':'ben-test-db'},external:['ben-test-db']}).outputFiles[0].text;const port={exports:{}};vm.runInNewContext(code,{module:port,exports:port.exports,require:n=>n==='ben-test-db'?{prisma:{}}:n==='server-only'?{}:n==='web-push'?{setVapidDetails(){},sendNotification(){throw new Error('Unexpected push in isolated policy test');}}:require(n),process:{...process,env:{...process.env,NODE_ENV:'test',DATABASE_URL:'postgresql://test:test@127.0.0.1:5432/personal_codex_test',APP_URL:'http://127.0.0.1:3000',CUSTOMER_AI_ENABLED:'1',PERSONAL_CODEX_ENABLED:'1',PERSONAL_CODEX_ENVIRONMENT:'staging',PERSONAL_CODEX_WORKER_TOKEN:'local-test-placeholder-not-a-secret-0000'}},console,Buffer,URL,setTimeout,clearTimeout,...extra});return port.exports;}
(async()=>{
 const mention=load('src/domains/internal-chat/shared/ben-mention.ts').benMentionCommand;
 assert.equal(mention('Xin chào'),null);assert.equal(mention('email@Ben.vn'),null);assert.equal(mention('@Benny làm việc'),null);assert.equal(mention('@Ben, kiểm tra CV-85'),'kiểm tra CV-85');assert.equal(mention('Xin @ben xem giúp'),'xem giúp');assert.equal(mention('@Ben'),'');
 const command=load('src/domains/internal-chat/shared/ben-mention.ts').benChatCommand;
 assert.equal(command('alo',true),'alo');assert.equal(command('alo',false),null);assert.equal(command('@Ben hello',true),'hello');assert.equal(command('@Ben hello',false),'hello');assert.equal(command('',true),'');
 const api=load('src/domains/ai-assistant/server/service.ts');
 const rights=new Map([['owner',['PRODUCT_VIEW']],['member',['PRODUCT_VIEW']]]);let row={id:'assistant',ownerId:'owner',state:{messages:[{id:'source',role:'user',text:'Xem sản phẩm'},{id:'answer',role:'assistant',text:'Kết quả ban đầu',requiredPermissions:['PRODUCT_VIEW']}]},evidence:[]};
 const db={customerAssistantConversation:{findFirst:async q=>q.where.ownerId===row.ownerId?row:null},user:{findFirst:async q=>rights.has(q.where.id)?{id:q.where.id,name:q.where.id,roles:[{name:'STAFF',permissions:rights.get(q.where.id).map(code=>({code}))}]}:null},taskItem:{findMany:async()=>[]}};
 const binding=await api.describeSharedAssistantReply(db,'assistant','owner');
 assert.equal(await api.vaultAssistantReply(db,'assistant','owner','source'),'Kết quả ban đầu');
 assert.equal(await api.vaultAssistantReply(db,'assistant','member','source'),null,'vault result requires exact owner');
 assert.equal(await api.vaultAssistantReply(db,'assistant','owner','missing'),null,'no fallback to a different turn');
 row.state.messages.push({id:'next-source',role:'user',text:'Private follow-up'},{id:'next-answer',role:'assistant',text:'Private admin answer',requiredPermissions:[],adminOnly:true});
 assert.equal(await api.vaultAssistantReply(db,'assistant','owner','source'),'Kết quả ban đầu','later private answer never replaces the original result');
 assert.notEqual(await api.vaultAssistantReply(db,'assistant','owner','next-source'),'Private admin answer','admin-only reply remains hidden after privilege loss');
 rights.set('owner',[]);
 assert.notEqual(await api.vaultAssistantReply(db,'assistant','owner','source'),'Kết quả ban đầu','vault result rechecks business read permissions');
 rights.set('owner',['PRODUCT_VIEW']);row.state.messages.splice(2);

 const continuation=load('src/domains/internal-chat/server/vault-ben-continuation.ts');
 let prior=null,session=null;
 const continuationDb={internalChatBenInvocation:{findFirst:async query=>{assert.equal(query.where.requesterId,'owner');assert.equal(query.where.source.conversationId,'vault');assert.equal(query.where.source.senderId,'owner');return prior;}},customerAssistantConversation:{findFirst:async query=>{assert.equal(query.where.ownerId,'owner');assert.equal(query.where.status,'NEEDS_INFO');return session;}}};
 assert.equal(await continuation.waitingVaultBenConversation(continuationDb,'vault','owner'),null);
 for(const status of ['PENDING','STARTED']){prior={status};await assert.rejects(continuation.waitingVaultBenConversation(continuationDb,'vault','owner'),error=>error.status===409);}
 prior={status:'COMPLETED',replyMessageId:'reply',assistantConversationId:'session'};session={id:'session'};
 assert.equal(await continuation.waitingVaultBenConversation(continuationDb,'vault','owner'),'session');session=null;
 assert.equal(await continuation.waitingVaultBenConversation(continuationDb,'vault','owner'),null);
 prior={...prior,status:'CANCELLED'};assert.equal(await continuation.waitingVaultBenConversation(continuationDb,'vault','owner'),null);

 assert.equal(await api.sharedAssistantReply(db,'assistant','owner',['owner','member'],binding),'Kết quả ban đầu');
 row.state.messages.push({id:'clarification-answer',role:'assistant',text:'Đã nhận Nam',requiredPermissions:['PRODUCT_VIEW']});
 const latestBinding=await api.describeSharedAssistantReply(db,'assistant','owner');assert.equal(latestBinding.assistantReplyId,'clarification-answer');
 assert.equal(await api.sharedAssistantReply(db,'assistant','owner',['owner','member'],binding),'Kết quả ban đầu','older chat replies remain frozen');
 rights.set('member',[]);assert.equal(await api.sharedAssistantReply(db,'assistant','owner',['owner','member'],binding),null,'one recipient missing access blocks public prose');
 rights.set('member',['PRODUCT_VIEW']);row.state.messages.push({id:'private',role:'assistant',text:'Riêng tư sau đó',requiredPermissions:[]});assert.equal(await api.sharedAssistantReply(db,'assistant','owner',['owner','member'],binding),'Kết quả ban đầu','private follow-up never replaces frozen group answer');
 assert.equal(await api.sharedAssistantReply(db,'assistant','owner',['member'],binding),null,'removed caller cannot publish');
 assert.equal(await api.sharedAssistantReply(db,'assistant','owner',['owner','member'],{...binding,privateOnly:true}),null,'review/private result never becomes public');
 rights.set('owner',[]);assert.equal(await api.sharedAssistantReply(db,'assistant','owner',['owner','member'],binding),null,'caller privilege revocation is checked live');
 rights.set('owner',['TASK_VIEW']);rights.set('member',['TASK_VIEW']);row.state.messages[1]={id:'answer',role:'assistant',text:'Công việc riêng',requiredPermissions:['TASK_VIEW'],requiredTaskIds:['restricted-task']};assert.equal(await api.sharedAssistantReply(db,'assistant','owner',['owner','member'],{...binding,replyPermissions:['TASK_VIEW']}),null,'record scope is checked beyond role permissions');
 console.log('PASS @Ben token, audience ACL, owner revocation, frozen answer, private reviews and task record scope');
})().catch(e=>{console.error(e);process.exitCode=1;});
