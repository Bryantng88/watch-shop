/* eslint-disable @typescript-eslint/no-require-imports -- Real bootstrap/access code with controlled database and unrelated service ports. */
const {build}=require('esbuild'),vm=require('node:vm'),assert=require('node:assert/strict');
async function compile(file,ports={}){
 const result=await build({entryPoints:[file],bundle:true,write:false,platform:'node',format:'cjs',plugins:[{name:'bootstrap-ports',setup(b){b.onResolve({filter:/.*/},args=>args.kind==='entry-point'?undefined:{path:args.path,external:true});}}]});
 const port={exports:{}};vm.runInNewContext(result.outputFiles[0].text,{module:port,exports:port.exports,require:ref=>ref.startsWith('node:')?require(ref):ports[ref]||{}});
 return port.exports;
}
(async()=>{
 const actor={id:'owner',roles:[],permissions:[]},seenAt=new Date('2026-12-26T05:00:00Z');
 const access=await compile('src/domains/internal-chat/server/chat-access.ts');
 const vault=await compile('src/domains/internal-chat/shared/personal-vault-conversation.ts');
 let rooms=[],snapshots=[],allowed=true,receiptQueries=[],conversationQueries=[];
 const users=new Map(['owner','read','unread','incoming','legacy','wrong','ben'].map(id=>[id,{id,name:id,avatarUrl:null,isActive:true}]));
 const db={
  user:{findFirst:async args=>{assert.equal(args.where.id,actor.id);assert.equal(args.where.isActive,true);return allowed?users.get(actor.id):null;},findMany:async args=>args.where.id?args.where.id.in.map(id=>users.get(id)).filter(Boolean):[...users.values()]},
  internalChatConversation:{findMany:async args=>{conversationQueries.push(args);return rooms;}},
  internalChatMessage:{groupBy:async()=>[]},
  internalChatRecipient:{findMany:async args=>{receiptQueries.push(args);assert.equal(args.take,501);assert.equal(args.where.readAt.not,null);return snapshots.filter(row=>row.readAt&&args.where.OR.some(pair=>pair.messageId===row.messageId&&pair.userId===row.userId)).map(row=>({...row}));}}
 };
 const {chatBootstrap}=await compile('src/domains/internal-chat/server/chat.service.ts',{
  '@/server/db/client':{prisma:db},'./chat-access':access,'../shared/personal-vault-conversation':vault,
  './chat-group.service':{ensureCommonChat:async()=>({id:'common',name:'Group',memberships:[]})},
  './personal-vault.service':{ensurePersonalVaultConversation:async()=>({id:'vault'})},
  './chat-group-access':{chatGroupRights:async()=>({admin:false,canCreate:false})},
  '../shared/chat-presentation':{chatPosition:()=>''}
 });
 const message=(id,senderId='owner',more={})=>({id,sequence:7n,senderId,body:'Nội dung xem nhanh',createdAt:new Date('2026-12-26T04:00:00Z'),sender:{name:senderId},benReply:null,...more});
 const direct=(id,other,last)=>({id,key:'DIRECT:owner:'+other,createdByUserId:'owner',kind:'DIRECT',firstUserId:'owner',secondUserId:other,memberships:[],states:[{lastReadSequence:1000n,muted:false}],latestSequence:7n,messages:last?[last]:[]});
 const group={id:'group',key:'COMMON',kind:'COMMON',name:'Group',firstUserId:null,secondUserId:null,memberships:[{id:'member',userId:'owner',leftAt:null,visibleAfterSequence:0n,historyPolicy:'FULL'}],states:[],latestSequence:7n,messages:[message('group-last')]};
 const self={...direct('vault','owner',message('vault-last')),key:'VAULT:owner'};
 const run=async()=>JSON.parse(JSON.stringify(await chatBootstrap(actor)));
 rooms=[direct('read','read',message('read-last')),direct('unread','unread',message('unread-last')),direct('incoming','incoming',message('incoming-last','incoming')),direct('legacy','legacy',message('legacy-last')),direct('wrong','wrong',message('wrong-last')),direct('ben','ben',message('ben-last','owner',{benReply:{id:'reply'}})),self,group];
 snapshots=[{messageId:'read-last',userId:'read',readAt:seenAt},{messageId:'unread-last',userId:'unread',readAt:null},{messageId:'wrong-last',userId:'read',readAt:seenAt},{messageId:'incoming-last',userId:'owner',readAt:seenAt},{messageId:'group-last',userId:'read',readAt:seenAt},{messageId:'vault-last',userId:'owner',readAt:seenAt}];
 const result=await run(),byId=new Map(result.conversations.map(room=>[room.id,room]));
 assert.equal(byId.get('read').lastMessage.seenByOtherAt,seenAt.toISOString());
 for(const id of ['unread','incoming','legacy','wrong','ben','vault','group'])assert.equal(byId.get(id).lastMessage.seenByOtherAt,undefined,id+' cannot manufacture a direct read marker');
 assert.equal(receiptQueries.length,1,'one batch for eligible latest direct previews');
 assert.deepEqual(JSON.parse(JSON.stringify(receiptQueries[0].where.OR)),[{messageId:'read-last',userId:'read'},{messageId:'unread-last',userId:'unread'},{messageId:'legacy-last',userId:'legacy'},{messageId:'wrong-last',userId:'wrong'}]);
 assert.equal(conversationQueries[0].take,501);
 assert.deepEqual(JSON.parse(JSON.stringify(conversationQueries[0].where.OR)),[{kind:'COMMON',memberships:{some:{userId:'owner',leftAt:null}}},{firstUserId:'owner'},{secondUserId:'owner'}],'bootstrap keeps the current actor conversation scope');
 rooms=[group,self,direct('incoming','incoming',message('incoming-last','incoming')),direct('empty','read',null)];receiptQueries=[];await run();assert.equal(receiptQueries.length,0,'skip receipt I/O with no eligible outgoing direct preview');
 rooms=[{...group,memberships:[{...group.memberships[0],visibleAfterSequence:10n}]}];const hidden=await run();assert.equal(hidden.conversations[0].lastMessage,null,'history-floor redaction remains intact');
 rooms=Array.from({length:300},(_,i)=>{const id='peer'+i;users.set(id,{id,name:id,avatarUrl:null,isActive:true});return direct(id,id,message('message'+i));});snapshots=rooms.map(room=>({messageId:room.messages[0].id,userId:room.secondUserId,readAt:seenAt}));receiptQueries=[];const many=await run();assert.equal(receiptQueries.length,1);assert.equal(receiptQueries[0].where.OR.length,300);assert.equal(many.conversations.filter(room=>room.lastMessage.seenByOtherAt).length,300,'batch mapping stays paired with each conversation');
 allowed=false;receiptQueries=[];conversationQueries=[];await assert.rejects(run,error=>error.status===403);assert.equal(conversationQueries.length,0);assert.equal(receiptQueries.length,0,'inactive/unauthorized actor cannot inspect read snapshots');
 console.log('PASS real bootstrap/access: exact captured-recipient reads for latest outgoing direct messages, absent/unread/legacy/wrong-recipient/incoming/group/Ben/vault exclusions, current conversation scope/history redaction, skip-empty and one bounded query for 300 previews. Controlled database ports; no production writes or latency claim.');
})().catch(error=>{console.error(error);process.exitCode=1});
