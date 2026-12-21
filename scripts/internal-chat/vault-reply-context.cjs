/* eslint-disable @typescript-eslint/no-require-imports -- Isolated server quote projection; no DB, network or model. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
let room,source,target,original,revoked=false,referenceAllowed=true;const queries=[];
const root=path.resolve(__dirname,'../..');
function load(file){const full=path.join(root,file),port={exports:{}};const code=ts.transpileModule(fs.readFileSync(full,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;vm.runInNewContext(code,{module:port,exports:port.exports,require:name=>{
 if(name==='./chat-access')return {assertChatConversation:async(_db,id,actor)=>{assert.equal(id,'vault');assert.equal(actor.id,'owner');if(revoked)throw Error('revoked');return room;}};
 if(name==='./chat-references')return {resolveChatReference:async(_db,ref,actor)=>{assert.equal(actor.id,'owner');return {...ref,available:referenceAllowed,title:'Authorized record',href:'/private',imageUrl:'private-image'};}};
 if(name.startsWith('.'))return load(path.relative(root,path.resolve(path.dirname(full),name))+'.ts');return require(name);
 }});return port.exports;}
const api=load('src/domains/internal-chat/server/vault-reply-context.ts');
const actor={id:'owner',roles:[],permissions:[]};
const db={internalChatBenInvocation:{findFirst:async q=>{queries.push(q);if(q.where.replyMessageId)return original;if(q.where.requesterId!=='owner')return null;assert.equal(q.where.assistantConversationId,'assistant');assert.equal(q.where.status.not,'CANCELLED');return {id:'request',source};}},internalChatMessage:{findFirst:async q=>{queries.push(q);assert.equal(q.where.conversationId,'vault');assert.equal(q.where.sequence.gt,0n);assert.equal(q.where.sequence.lt,20n);return target?.conversationId==='vault'&&target.sequence<20n?target:null;}}};
(async()=>{
 room={kind:'DIRECT',key:'VAULT:owner',createdByUserId:'owner',firstUserId:'owner',secondUserId:'owner',visibleAfterSequence:0n};source={id:'current-chat',senderId:'owner',conversationId:'vault',sequence:20n,replyToId:'quoted'};
 target={id:'quoted',senderId:'owner',conversationId:'vault',sequence:1n,body:'Old selected message',references:[],attachments:[{id:'photo'}]};
 let result=await api.vaultReplyContext(db,'assistant','request',actor,async()=>{throw Error('No Ben projection needed');});
 assert.equal(result.context.text,'Old selected message');assert.equal(result.context.quotedMessageId,'quoted');assert.equal(result.context.sourceChatMessageId,'current-chat');assert.equal(result.context.untrusted,true);
 source={...source,replyToId:null};assert.equal(await api.vaultReplyContext(db,'assistant','request',actor,async()=>null),null);source.replyToId='quoted';
 target={...target,conversationId:'foreign'};result=await api.vaultReplyContext(db,'assistant','request',actor,async()=>null);assert.equal(result.context.available,false);target.conversationId='vault';
 room={...room,key:'DIRECT:owner:other',secondUserId:'other'};assert.equal(await api.vaultReplyContext(db,'assistant','request',actor,async()=>null),null);room={...room,key:'VAULT:owner',secondUserId:'owner'};
 revoked=true;await assert.rejects(api.vaultReplyContext(db,'assistant','request',actor,async()=>null));revoked=false;
 target={...target,senderId:null,body:'INERT_PLACEHOLDER'};original={id:'original-request',assistantConversationId:'original-assistant'};
 result=await api.vaultReplyContext(db,'assistant','request',actor,async(id,key)=>{assert.equal(id,'original-assistant');assert.equal(key,'original-request');return {text:'Frozen original Ben answer',scope:{permissions:['TASK_VIEW'],taskIds:['task'],adminOnly:true}};});
 assert.equal(result.context.text,'Frozen original Ben answer');assert(!JSON.stringify(result).includes('INERT_PLACEHOLDER'));assert.equal(result.scope.adminOnly,true);assert.equal(result.scope.taskIds[0],'task');
 result=await api.vaultReplyContext(db,'assistant','request',actor,async()=>null);assert.equal(result.context.available,false);
 target={...target,senderId:'owner',body:'x'.repeat(7000),references:[{type:'WORK',id:'c1234567890123456789012345'}]};
 result=await api.vaultReplyContext(db,'assistant','request',actor,async()=>null);assert.equal(result.context.text.length,6000);assert.equal(result.context.truncated,true);assert.equal(result.context.references.length,1);assert(!JSON.stringify(result).includes('private-image'));assert(result.scope.permissions.includes('TASK_VIEW'));
 referenceAllowed=false;result=await api.vaultReplyContext(db,'assistant','request',actor,async()=>null);assert.equal(result.context.references.length,0);
 console.log('PASS selected quote, no unrelated history, current ACL, frozen Ben answer, provenance, bounds and reference redaction');
})().catch(e=>{console.error(e);process.exitCode=1;});
