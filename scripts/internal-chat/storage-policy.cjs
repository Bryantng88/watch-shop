/* eslint-disable @typescript-eslint/no-require-imports */
const {buildSync}=require('esbuild'),vm=require('node:vm'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const compile=file=>{const code=buildSync({entryPoints:[file],bundle:true,platform:'node',format:'cjs',write:false,packages:'external'}).outputFiles[0].text;const port={exports:{}};vm.runInNewContext(code,{module:port,exports:port.exports,require});return port.exports;};
const api=compile('src/domains/internal-chat/server/chat-storage.service.ts'),policy=compile('src/domains/internal-chat/shared/chat-storage-policy.ts'),windowing=compile('src/domains/internal-chat/shared/chat-window.ts');
const now=new Date('2026-12-18T12:00:00Z');
const expired={id:'draft',conversationId:'room',uploaderId:'user',fileKey:'media/work/internal-chat/room/draft',messageId:null,deletionQueuedAt:null,uploadLeaseUntil:null,ready:true,size:3,createdAt:new Date('2026-12-01')};
const sent={id:'sent',conversationId:'room',fileKey:'media/work/internal-chat/room/sent',messageId:'message',deletionQueuedAt:null,ready:true,size:3,checksum:createHash('sha256').update('abc').digest('hex')};
let job=null,draft=expired,race=false,failDelete=true,sequence=0;const objects=new Map([[expired.fileKey,Buffer.from('abc')],[sent.fileKey,Buffer.from('abc')]]);
const db={internalChatAttachment:{findMany:async args=>args.where.messageId===null?(draft?[draft]:[]):args.cursor?[]:[sent],findFirst:async()=>race?null:draft,findUnique:async()=>draft,update:async args=>Object.assign(draft,args.data),deleteMany:async()=>{draft=null;return {count:1};}},internalChatStorageDeletion:{upsert:async args=>{job={id:'job',attempts:0,createdAt:now,nextAttemptAt:now,...args.create};return job;},findMany:async()=>job&&job.nextAttemptAt<=now?[{...job}]:[],updateMany:async args=>{if(!job)return {count:0};if(args.where.nextAttemptAt&&job.nextAttemptAt>args.where.nextAttemptAt.lte)return {count:0};Object.assign(job,args.data);if(typeof job.attempts==='object')job.attempts=++sequence;return {count:1};},deleteMany:async()=>{job=null;}},$queryRaw:async()=>[],$transaction:async fn=>fn(db)};
const storage={delete:async key=>{if(failDelete)throw Error('offline');objects.delete(key);},stat:async key=>objects.has(key)?{sizeBytes:objects.get(key).length}:null,read:async key=>({bytes:objects.get(key)})};
(async()=>{
 assert.equal(policy.chatStorageKeyIsOwned('media/watch/original','original'),false);
 assert.equal(policy.chatStorageKeyIsOwned(sent.fileKey,sent.id),true);
 const criteria=policy.expiredDraftWhere(now);assert.equal(criteria.messageId,null);assert.equal(criteria.deletionQueuedAt,null);
 race=true;assert.equal((await api.queueExpiredChatDrafts(db,100,now)).queued,0,'concurrently sent draft is not queued');race=false;
 assert.equal((await api.queueExpiredChatDrafts(db,100,now)).queued,1);assert.ok(draft.deletionQueuedAt);
 assert.equal((await api.drainChatStorageDeletions(db,storage,20,now)).failed,1);assert.ok(job&&draft,'failure keeps durable retry and attachment metadata');
 failDelete=false;job.nextAttemptAt=now;await api.drainChatStorageDeletions(db,storage,20,now);assert.equal(job,null);assert.equal(draft,null);assert.ok(objects.has(sent.fileKey),'sent file untouched');
 let report=await api.verifyChatStorageIntegrity(db,storage,true);assert.equal(report.passed,true);
 const backup=Buffer.from(objects.get(sent.fileKey));objects.delete(sent.fileKey);report=await api.verifyChatStorageIntegrity(db,storage,true);assert.equal(report.missing,1);objects.set(sent.fileKey,Buffer.from('xyz'));report=await api.verifyChatStorageIntegrity(db,storage,true);assert.equal(report.mismatch,1);objects.set(sent.fileKey,backup);assert.equal((await api.verifyChatStorageIntegrity(db,storage,true)).passed,true,'restored object verified by checksum');
 const rows=Array.from({length:1000},(_,i)=>({id:String(i)}));assert.equal(windowing.boundedMessageWindow(rows,false).items.length,150);assert.equal(windowing.boundedMessageWindow(rows,false).items[0].id,'850');assert.equal(windowing.boundedMessageWindow(rows,true).items.at(-1).id,'149');
 console.log('PASS expired-draft race, durable deletion retry, namespace isolation, sent-file retention, missing/corrupt/restored objects and bounded windows');
})().catch(e=>{console.error(e);process.exitCode=1;});
