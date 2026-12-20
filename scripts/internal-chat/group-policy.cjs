/* eslint-disable @typescript-eslint/no-require-imports */
const {buildSync}=require('esbuild'),vm=require('node:vm'),assert=require('node:assert/strict');
let liveAdmin=false,canManage=false,writes=0,nextId=2;const audits=[],members=[{id:'m0',userId:'admin',leftAt:null,historyPolicy:'FULL',visibleAfterSequence:0n},{id:'m1',userId:'member',leftAt:null,historyPolicy:'FULL',visibleAfterSequence:0n}];
const group={id:'group',createdByUserId:'admin',kind:'COMMON',name:'Vintic',latestSequence:100n,memberIds:['admin','member'],membershipConfigured:true,settingsVersion:0};
const db={user:{findUniqueOrThrow:async()=>({chatGroupManage:canManage,roles:liveAdmin?[{name:"ADMIN"}]:[]}),findFirst:async args=>args.where.roles?(liveAdmin?{id:'admin'}:null):{id:'admin',name:'Admin'},findMany:async()=>[{id:'admin',name:'Admin',isActive:true},{id:'member',name:'Member',isActive:true}]},internalChatConversation:{findUnique:async()=>({...group,memberships:members.filter(m=>!m.leftAt)}),update:async args=>{writes++;Object.assign(group,args.data);return group;}},internalChatMembership:{update:async args=>Object.assign(members.find(m=>m.id===args.where.id),args.data),create:async args=>{const row={id:'m'+nextId++,leftAt:null,...args.data};members.push(row);return row;}},internalChatGroupAudit:{create:async args=>{audits.push(args.data);return args.data;}},internalChatState:{upsert:async()=>({})},$queryRaw:async()=>[], $transaction:async fn=>fn(db)};
const compiled=buildSync({entryPoints:['src/domains/internal-chat/server/chat-group.service.ts'],bundle:true,platform:'node',format:'cjs',write:false,packages:'external',alias:{'@/server/db/client':'group-test-db'},external:['group-test-db']}).outputFiles[0].text;
const port={exports:{}};vm.runInNewContext(compiled,{module:port,exports:port.exports,require:name=>name==='group-test-db'?{prisma:db}:require(name)});
(async()=>{
 const actor={id:'admin',roles:['ADMIN'],permissions:[]},input={conversationId:'group',name:'Đội Vintic',memberIds:['admin'],version:0};
 await assert.rejects(port.exports.updateChatGroup(input,actor),/quản lý nhóm/);assert.equal(writes,0);
 canManage=true;group.createdByUserId="other";await assert.rejects(port.exports.updateChatGroup(input,actor),/quản lý nhóm/);group.createdByUserId="admin";await port.exports.updateChatGroup(input,actor);assert.equal(writes,1);group.settingsVersion=0;group.name='Vintic';writes=0;canManage=false;members.find(m=>m.id==='m1').leftAt=null;
 liveAdmin=true;await assert.rejects(port.exports.updateChatGroup({...input,memberIds:['admin','outside']},actor),/nhân sự/);
 await port.exports.updateChatGroup(input,actor);assert.equal(writes,1);assert.equal(group.name,'Đội Vintic');assert.ok(members.find(m=>m.id==='m1').leftAt);
 await assert.rejects(port.exports.updateChatGroup(input,actor),/vừa được cập nhật/);
 await port.exports.updateChatGroup({...input,memberIds:['admin','member'],version:1},actor);
 let active=members.find(m=>m.userId==='member'&&!m.leftAt);assert.equal(active.historyPolicy,'FROM_JOIN');assert.equal(active.visibleAfterSequence,100n);
 await port.exports.updateChatGroup({...input,memberIds:['admin','member'],version:2,historyByUser:{member:'FULL'}},actor);
 active=members.find(m=>m.userId==='member'&&!m.leftAt);assert.equal(active.visibleAfterSequence,0n);assert.equal(members.filter(m=>m.userId==='member').length,3);
 assert.ok(audits.some(e=>e.action==='REMOVED'));assert.ok(audits.some(e=>e.action==='ADDED'));assert.ok(audits.some(e=>e.action==='HISTORY_CHANGED'));
 console.log('PASS normalized membership, admin role, remove/rejoin boundary, explicit full-history grant, immutable periods and audit');
})().catch(e=>{console.error(e);process.exitCode=1;});
