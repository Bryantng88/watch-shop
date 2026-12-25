/* eslint-disable @typescript-eslint/no-require-imports -- Real receipt service/auth policy with isolated database ports. */
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs/promises'),path=require('node:path');
const {build}=require('esbuild'),ts=require('typescript');

async function loadService(db){
  const file=path.resolve('src/domains/internal-chat/server/chat.service.ts'),source=await fs.readFile(file,'utf8');
  const tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true),ports={};
  const real=new Set(['./chat-access','../shared/chat-delivery','../shared/chat-presentation']);
  for(const node of tree.statements){
    if(!ts.isImportDeclaration(node)||node.importClause?.isTypeOnly)continue;
    const ref=node.moduleSpecifier.text;if(real.has(ref)||ref==='node:crypto')continue;
    if(ref==='@/server/db/client'){ports[ref]='export const prisma=globalThis.receiptDB;';continue;}
    const names=node.importClause?.namedBindings;
    if(names&&ts.isNamedImports(names))ports[ref]=names.elements.filter(name=>!name.isTypeOnly).map(name=>`export function ${(name.propertyName||name.name).text}(){throw Error('Unexpected dependency');}`).join('\n');
  }
  globalThis.receiptDB=db;
  const result=await build({entryPoints:[file],bundle:true,write:false,platform:'node',format:'cjs',packages:'external',plugins:[{name:'ports',setup(builder){builder.onResolve({filter:/.*/},args=>args.importer===file&&ports[args.path]!==undefined?{path:args.path,namespace:'port'}:undefined);builder.onLoad({filter:/.*/,namespace:'port'},args=>({contents:ports[args.path],loader:'js'}));}}]});
  const loaded={exports:{}};vm.runInNewContext(result.outputFiles[0].text,{module:loaded,exports:loaded.exports,globalThis,require,console,Date});return loaded.exports;
}
(async()=>{
  const people=[{id:'owner',name:'Long',avatarUrl:null,isActive:true,roles:[{name:'ADMIN'}]},{id:'peer',name:'Đạt',avatarUrl:null,isActive:true,roles:[{name:'TECHNICIAN'}]}];
  let staff=true,kind='COMMON',member=true,floor=BigInt(5),queries=[];
  const messages=[{id:'a',conversationId:'group',sequence:BigInt(6)},{id:'b',conversationId:'group',sequence:BigInt(7)},{id:'empty',conversationId:'group',sequence:BigInt(8)},{id:'old',conversationId:'group',sequence:BigInt(3)},{id:'private',conversationId:'private',sequence:BigInt(9)}];
  const snapshots=[{messageId:'a',userId:'owner',nameSnapshot:'Long',readAt:new Date('2026-12-25T03:02:00Z')},{messageId:'a',userId:'peer',nameSnapshot:'Đạt',readAt:null},{messageId:'b',userId:'removed',nameSnapshot:'Thành viên cũ',readAt:new Date('2026-12-25T03:05:00Z')}];
  const db={user:{findFirst:async query=>{queries.push(['staff',query]);assert.equal(query.where.isActive,true);return staff?people[0]:null;},findMany:async query=>{queries.push(['people',query]);return people.filter(person=>query.where.id.in.includes(person.id));}},internalChatConversation:{findUnique:async query=>{queries.push(['conversation',query]);return{kind,firstUserId:'someone',secondUserId:'else',memberships:member?[{id:'membership',userId:'owner',leftAt:null,visibleAfterSequence:floor}]:[]};}},internalChatMessage:{findMany:async query=>{queries.push(['messages',query]);return messages.filter(message=>message.conversationId===query.where.conversationId&&query.where.id.in.includes(message.id)&&message.sequence>query.where.sequence.gt).map(message=>({id:message.id}));}},internalChatRecipient:{findMany:async query=>{queries.push(['snapshots',query]);return snapshots.filter(row=>query.where.messageId.in.includes(row.messageId));}}};
  const service=await loadService(db),actor={id:'owner',roles:['ADMIN'],permissions:[]};
  const result=await service.chatReceiptBatch('group',['a','a','b','old','private','empty'],actor);
  assert.equal(result.a.length,2);assert.equal(result.a[0].readAt,'2026-12-25T03:02:00.000Z');assert.equal(result.a[1].seen,false);
  assert.equal(result.b[0].person.name,'Thành viên cũ');assert.equal(result.b[0].person.active,false);assert.equal(result.b[0].seen,true,'removed users retain the recorded recipient snapshot');
  assert.equal(result.empty.length,0);assert.equal(result.old,undefined);assert.equal(result.private,undefined,'batch never returns another conversation or pre-join history');
  assert.equal(queries.filter(([kind])=>kind==='messages').length,1);assert.equal(queries.filter(([kind])=>kind==='snapshots').length,1);assert.equal(queries.filter(([kind])=>kind==='people').length,1,'all authors share one bounded receipt/user query');
  assert.equal(queries.find(([kind])=>kind==='people')[1].where.id.in.includes('new-member'),false,'current group membership never invents historical recipients');
  assert.equal((await service.chatReceipts('group','a',actor)).length,2,'legacy single-message details remain compatible');
  await assert.rejects(()=>service.chatReceipts('group','old',actor),error=>error.status===404);
  for(const id of ['__proto__','constructor'])await assert.rejects(()=>service.chatReceipts('group',id,actor),error=>error.status===404);
  await assert.rejects(()=>service.chatReceiptBatch('group',Array(31).fill('a'),actor),error=>error.status===400);
  await assert.rejects(()=>service.chatReceiptBatch('group',[],actor),error=>error.status===400);
  member=false;await assert.rejects(()=>service.chatReceiptBatch('group',['a'],actor),error=>error.status===404,'an admin cannot bypass group membership');
  kind='DIRECT';await assert.rejects(()=>service.chatReceiptBatch('group',['a'],actor),error=>error.status===404,'an admin cannot inspect another private conversation');
  member=true;kind='COMMON';staff=false;await assert.rejects(()=>service.chatReceiptBatch('group',['a'],actor),error=>error.status===403);
  delete globalThis.receiptDB;

  const compiled=await build({entryPoints:['src/domains/internal-chat/shared/chat-delivery.ts'],bundle:true,write:false,format:'cjs',platform:'node'}),loaded={exports:{}};
  vm.runInNewContext(compiled.outputFiles[0].text,{module:loaded,exports:loaded.exports});
  const select=loaded.exports.latestDeliveryMessages;
  const message=(id,sender,patch={})=>({id,sender:sender?{id:sender}:null,sequence:'1',...patch});
  const rows=[message('a1','a'),message('own','owner'),message('b','b'),message('a2','a'),message('pending','owner',{pending:true}),message('legacy','c',{recipientSnapshotKnown:false}),message('ben',null,{ben:{}})];
  const group=select(rows,'owner',true);assert.equal(group.length,3);assert(group.some(row=>row.id==='a2'));assert(!group.some(row=>row.id==='a1'));
  assert.equal(select(rows,'owner',false).length,1,'direct chat retains the viewer outgoing receipt rule');
  assert.equal(select(Array.from({length:50},(_,index)=>message(String(index),'person'+index)),'owner',true).length,30);
  console.log('PASS group author selection, batched snapshot receipts/timestamps, removed recipients, visibility floor, direct/group authorization, legacy details and bounded query count');
})().catch(error=>{console.error(error);process.exitCode=1;});
