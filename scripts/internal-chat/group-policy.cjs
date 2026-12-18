/* eslint-disable @typescript-eslint/no-require-imports */
const {buildSync}=require('esbuild'), vm=require('node:vm'), assert=require('node:assert/strict');
let liveAdmin=false, writes=0;
const group={id:'group',kind:'COMMON',name:'Vintic',memberIds:['admin','member'],membershipConfigured:true,settingsVersion:0,updatedAt:new Date('2026-12-18T00:00:00.000Z')};
const db={user:{findFirst:async args=>args.where.roles?(liveAdmin?{id:'admin'}:null):{id:'admin'},findMany:async()=>[{id:'admin',name:'Admin',isActive:true},{id:'member',name:'Member',isActive:true}]},internalChatConversation:{findUnique:async()=>group,update:async args=>{writes++;Object.assign(group,args.data,{settingsVersion:group.settingsVersion+1,updatedAt:new Date('2026-12-18T00:00:01.000Z')});return group;}},$queryRaw:async()=>[], $transaction:async fn=>fn(db)};
const compiled=buildSync({entryPoints:['src/domains/internal-chat/server/chat-group.service.ts'],bundle:true,platform:'node',format:'cjs',write:false,packages:'external',alias:{'@/server/db/client':'group-test-db'},external:['group-test-db']}).outputFiles[0].text;
const port={exports:{}};vm.runInNewContext(compiled,{module:port,exports:port.exports,require:name=>name==='group-test-db'?{prisma:db}:require(name)});
(async()=>{
 const input={conversationId:'group',name:'Đội Vintic',memberIds:['admin'],version:group.settingsVersion};
 const actor={id:'admin',roles:['ADMIN'],permissions:[]};
 await assert.rejects(port.exports.updateChatGroup(input,actor),/Chỉ admin/);assert.equal(writes,0,'session role alone is insufficient');
 liveAdmin=true;
 await assert.rejects(port.exports.updateChatGroup({...input,memberIds:['admin','outside']},actor),/nhân sự/);assert.equal(writes,0);
 await assert.rejects(port.exports.updateChatGroup({...input,memberIds:['member']},actor),/ở lại nhóm/);
 await port.exports.updateChatGroup(input,actor);assert.equal(writes,1);assert.equal(group.name,'Đội Vintic');assert.deepEqual(Array.from(group.memberIds),['admin']);
 await assert.rejects(port.exports.updateChatGroup(input,actor),/vừa được cập nhật/);assert.equal(writes,1,'stale settings cannot overwrite a newer update');
 console.log('PASS group management: live admin role, active roster, owner membership, rename/remove and version conflict');
})().catch(e=>{console.error(e);process.exitCode=1;});
