/* eslint-disable @typescript-eslint/no-require-imports -- Real reply formatter and service with isolated DB/ACL ports. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),cache=new Map(),resolved=[];
let rows=[],revoked=false;
const room={id:'room',kind:'DIRECT',firstUserId:'owner',secondUserId:'peer',visibleAfterSequence:10n};
const db={
 internalChatMessage:{findMany:async q=>{
  assert.equal(q.where.conversationId,'room');assert.equal(q.where.AND[0].sequence.gt,10n);assert.equal(q.take,31);
  const quote=q.include.replyTo.select;assert.equal(quote.references,true);assert.equal(quote.attachments.take,20);
  assert.equal(quote.attachments.where.ready,true);assert.equal(quote.attachments.where.deletionQueuedAt,null);
  assert.equal(quote.attachments.select.name,true);assert.equal(quote.attachments.select.mimeType,true);
  return [...rows].reverse();
 }},
 user:{findMany:async()=>[{id:'owner',name:'Long',avatarUrl:null,isActive:true},{id:'peer',name:'Vi',avatarUrl:null,isActive:true}]},
 internalChatState:{findMany:async()=>[]},internalChatBenInvocation:{findFirst:async()=>null},
};
function load(file){
 const full=path.resolve(root,file);if(cache.has(full))return cache.get(full).exports;
 const port={exports:{}};cache.set(full,port);
 const code=ts.transpileModule(fs.readFileSync(full,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(code,{module:port,exports:port.exports,URL,require:name=>{
  if(name==='@/server/db/client')return {prisma:db};
  if(name==='./chat-access')return {personSelect:{id:true},assertChatConversation:async(_db,id,actor)=>{assert.equal(id,'room');assert.equal(actor.id,'owner');if(revoked)throw Error('revoked');return room;}};
  if(name==='./chat-references')return {resolveChatReference:async(_db,ref,actor)=>{assert.equal(actor.id,'owner');resolved.push(ref.id);return {...ref,available:ref.id!=='denied',title:ref.id==='denied'?'SECRET TITLE':'Seiko LM Vivid Jade',imageUrl:ref.id==='denied'?'/secret.jpg':'/watch.jpg',href:null};}};
  if(name==='./chat-ben.service')return {projectChatBenReplies:async()=>new Map()};
  if(name==='./chat-typing.service')return {chatTypingPeople:async()=>[]};
  if(file.endsWith('/chat.service.ts')&&name.startsWith('./'))return {};
  if(name.startsWith('@/'))return load('src/'+name.slice(2)+'.ts');
  if(name.startsWith('.'))return load(path.relative(root,path.resolve(path.dirname(full),name))+'.ts');
  return require(name);
 }},{filename:full});return port.exports;
}
const {chatReplyPreview,chatReplyImage}=load('src/domains/internal-chat/shared/chat-reply-preview.ts');
const {chatMessages}=load('src/domains/internal-chat/server/chat.service.ts');
const photo={name:'Ảnh mặt số.jpg',mimeType:'image/jpeg',url:'/api/admin/internal-chat/files/photo'};
const watch={type:'WATCH',title:'Seiko LM Vivid Jade',available:true,imageUrl:'/watch.jpg'};
function source(overrides={}){return {id:'source',conversationId:'room',sequence:11n,body:'',references:[{type:'WATCH',id:'watch'}],attachments:[],sender:{name:'Vi'},...overrides};}
function message(id,quote,extra={}){return {id,sequence:BigInt(20+rows.length),conversationId:'room',requestId:id,sender:null,createdAt:new Date(),mentionedUserIds:[],references:[],attachments:[],body:'ok',replyTo:quote,...extra};}
(async()=>{
 assert.equal(chatReplyPreview({body:'Tin gốc'}).text,'Tin gốc');assert.equal(chatReplyPreview({body:'a'.repeat(400)}).text.length,300);
 let preview=chatReplyPreview({body:'Cần kiểm tra',references:[watch]});assert.equal(preview.text,'Đồng hồ: Seiko LM Vivid Jade\nCần kiểm tra');assert.equal(preview.imageUrl,'/watch.jpg');
 preview=chatReplyPreview({body:'',attachments:[photo,{name:'Phiếu.pdf',mimeType:'application/pdf',url:'/file'},photo]});assert(preview.text.includes('Ảnh: Ảnh mặt số.jpg · Tệp: Phiếu.pdf · +1 tệp'));assert.equal(preview.imageUrl,photo.url+'?inline=1');
 preview=chatReplyPreview({body:'',references:[{...watch,available:false,title:'SECRET'}]});assert.equal(preview.text,'Đồng hồ không khả dụng');assert.equal(preview.imageUrl,undefined);
 assert.equal(chatReplyPreview({body:'',attachments:[]}).text,'Tin nhắn không còn nội dung');
 for(const url of ['javascript:alert(1)','data:image/svg+xml,x','file:///a','//example.org/a','/\\example.org/a','/a\nb',null,'x'.repeat(4097)])assert.equal(chatReplyImage(url),undefined);
 for(const url of ['/watch.jpg','https://example.org/watch.jpg','http://localhost/image'])assert.equal(chatReplyImage(url),url);
 rows=[message('watch-reply',source()),message('watch-again',source(),{references:[{type:'WATCH',id:'watch'}]})];
 let page=await chatMessages('room',{id:'owner'});assert.equal(page.items[0].replyTo.body,'Đồng hồ: Seiko LM Vivid Jade');assert.equal(page.items[0].replyTo.imageUrl,'/watch.jpg');assert.equal(resolved.filter(id=>id==='watch').length,1,'one resolution for shared source and normal references');
 rows=[message('photo-reply',source({references:[],attachments:[{id:'photo',name:photo.name,mimeType:photo.mimeType}]}))];
 page=await chatMessages('room',{id:'owner'});assert.equal(page.items[0].replyTo.body,'Ảnh: Ảnh mặt số.jpg');assert.equal(page.items[0].replyTo.imageUrl,photo.url+'?inline=1');
 rows=[message('pdf-reply',source({references:[],attachments:[{id:'pdf',name:'Phiếu kiểm tra.pdf',mimeType:'application/pdf'}]}))];page=await chatMessages('room',{id:'owner'});assert.equal(page.items[0].replyTo.body,'Tệp: Phiếu kiểm tra.pdf');assert.equal(page.items[0].replyTo.imageUrl,undefined);
 rows=[message('denied-reply',source({references:[{type:'WATCH',id:'denied'}]}))];page=await chatMessages('room',{id:'owner'});assert.equal(page.items[0].replyTo.body,'Đồng hồ không khả dụng');assert.equal(page.items[0].replyTo.imageUrl,undefined);assert(!JSON.stringify(page).includes('SECRET'));
 const before=resolved.length;
 rows=[message('foreign',source({conversationId:'foreign',references:[{type:'WATCH',id:'foreign'}]})),message('hidden',source({sequence:10n,references:[{type:'WATCH',id:'hidden'}]})),message('deleted',null)];
 page=await chatMessages('room',{id:'owner'});assert(page.items.every(m=>m.replyTo===null));assert.equal(resolved.length,before,'never resolve inaccessible quoted references');
 rows=[message('bad-json',source({references:[{type:'WATCH',id:'watch',title:'INJECTED',imageUrl:'/secret.jpg'}],attachments:[]}))];page=await chatMessages('room',{id:'owner'});assert.equal(page.items[0].replyTo.body,'Tin nhắn không còn nội dung');assert.equal(page.items[0].replyTo.imageUrl,undefined);
 revoked=true;await assert.rejects(chatMessages('room',{id:'owner'}));
 console.log('PASS real reply formatter/service: text, authorized watch titles, image/PDF names, safe lazy image URLs, bounds, shared lookup, room/history ACL, malformed JSON and revoked access.');
})().catch(e=>{console.error(e);process.exitCode=1;});
