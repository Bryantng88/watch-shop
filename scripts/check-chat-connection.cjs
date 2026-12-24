/* eslint-disable @typescript-eslint/no-require-imports -- Test actual store with a deterministic browser/network fixture. */
const {build}=require('esbuild');
const vm=require('node:vm'),assert=require('node:assert/strict'),fs=require('node:fs/promises');
const {webcrypto}=require('node:crypto');
const flush=async()=>{for(let i=0;i<60;i++)await Promise.resolve();};
async function harness(){
 const output=await build({entryPoints:['src/domains/internal-chat/ui/chat-store.ts'],bundle:true,write:false,platform:'node',format:'cjs',packages:'external'});
 let network='ok',clock=0,serial=0;const timers=new Map(),requests=[],storage=new Map();
 const browser=new EventTarget(),document=new EventTarget();document.visibilityState='visible';document.hasFocus=()=>true;
 const navigator={onLine:true};
 const bootstrap={userId:'user',people:[{id:'user',name:'Long',active:true}],conversations:[{id:'room',kind:'COMMON',name:'Nhóm',accessRevision:'one',latestSequence:'1',lastReadSequence:'0',muted:false,unreadCount:0,lastMessage:null}]};
 const message={id:'m1',conversationId:'room',requestId:'old',sequence:'1',body:'Tin nhắn đã tải',sender:{id:'other',name:'Đạt'},references:[],attachments:[],mentionedUserIds:[],replyTo:null,createdAt:'2026-12-24T00:00:00Z'};
 const fetch=async(url,options={})=>{
  requests.push({url,body:options.body?JSON.parse(options.body):null});
  if(network==='notices-lost'&&url.startsWith('/api/admin/notifications'))throw new TypeError('Failed to fetch');
  if(url.startsWith('/api/admin/notifications'))return {ok:true,status:200,json:async()=>({userId:'user',items:[],unreadCount:0,nextCursor:null})};
  if(network==='hang')return new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(new DOMException('signal is aborted without reason','AbortError')),{once:true}));
  if(network==='abort')throw new DOMException('signal is aborted without reason','AbortError');
  if(network==='lost')throw new TypeError('Failed to fetch');
  if(network==='401'||network==='403'||network==='503')return {ok:false,status:Number(network),json:async()=>({error:'raw server detail'})};
  if(options.method==='POST')return {ok:true,status:200,json:async()=>({id:'sent',sequence:'2'})};
  return {ok:true,status:200,json:async()=>url.includes('conversationId=')?{items:[message],hasOlder:false,hasNewer:false,readStates:[],recipientIds:['other'],typing:[]}:bootstrap};
 };
 const loaded={exports:{}};
 vm.runInNewContext(output.outputFiles[0].text,{module:loaded,exports:loaded.exports,require,console,fetch,window:browser,document,navigator,localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},crypto:webcrypto,AbortController,DOMException,Event,CustomEvent,URL,URLSearchParams,Date,Error,TypeError,BroadcastChannel:undefined,setTimeout:(fn,ms)=>{const id=++serial;timers.set(id,{fn,at:clock+ms});return id;},clearTimeout:id=>timers.delete(id)});
 const store=loaded.exports.createChatStore('user');
 return {store,navigator,browser,requests,setNetwork:value=>{network=value;},advance:async ms=>{clock+=ms;for(const [id,timer]of [...timers])if(timer.at<=clock){timers.delete(id);timer.fn();}await flush();},timers};
}
(async()=>{
 const helper=await build({entryPoints:['src/domains/internal-chat/shared/chat-connection.ts'],bundle:true,write:false,platform:'node',format:'cjs'});const policy={exports:{}};vm.runInNewContext(helper.outputFiles[0].text,{module:policy,exports:policy.exports,Error,TypeError,SyntaxError});assert.equal(policy.exports.chatPollDelay('reconnecting',30,true,true),15000);assert.equal(policy.exports.chatPollDelay('online',0,true,true),1000);assert.equal(policy.exports.chatPollDelay('offline',0,false,false),20000);
 const h=await harness();await h.store.refresh();await h.store.select('room');h.store.updateDraft('room',{body:'Bản nháp còn giữ'});
 const original=h.store.getSnapshot().messages.room;
 h.setNetwork('lost');await h.store.refresh();
 assert.equal(h.store.getSnapshot().connection,'reconnecting');assert.equal(h.store.getSnapshot().error,'');assert.equal(h.store.getSnapshot().messages.room,original);assert.equal(h.store.draft('room').body,'Bản nháp còn giữ');
 await assert.rejects(()=>h.store.select('room'));assert.equal(h.store.getSnapshot().errors.room,'');
 h.setNetwork('ok');await h.store.retryConnection();assert.equal(h.store.getSnapshot().connection,'online');
 h.setNetwork('abort');await h.store.refresh();assert.equal(h.store.getSnapshot().error,'');assert.equal(h.store.getSnapshot().connection,'online');
 h.setNetwork('503');await h.store.refresh();assert.equal(h.store.getSnapshot().connection,'reconnecting');assert.equal(h.store.getSnapshot().error,'');h.setNetwork('ok');await h.store.retryConnection();
 h.setNetwork('notices-lost');await h.store.refreshNotifications();assert.equal(h.store.getSnapshot().connection,'online');
 h.setNetwork('hang');const cancelled=new AbortController();const search=h.store.searchReferences('seiko',cancelled.signal);await flush();cancelled.abort();await assert.rejects(()=>search,error=>error.name==='AbortError');assert.equal(h.store.getSnapshot().connection,'online');
 h.setNetwork('hang');const slow=h.store.refresh();await flush();await h.advance(20000);await slow;assert.equal(h.store.getSnapshot().connection,'reconnecting');assert.equal(h.store.getSnapshot().error,'');
 h.setNetwork('ok');await h.store.retryConnection();
 h.setNetwork('lost');await assert.rejects(()=>h.store.send('room'));
 const failed=h.store.getSnapshot().messages.room.find(item=>item.error);assert(failed);assert(!failed.error.includes('Failed to fetch'));assert.equal(h.store.getSnapshot().errors.room,'');assert.equal(h.store.draft('room').body,'Bản nháp còn giữ');
 const posted=()=>h.requests.filter(request=>request.body?.action==='send');assert.equal(posted().length,1);
 h.setNetwork('ok');await h.store.retryConnection();assert.equal(posted().length,1,'reconnection must not resend a mutation');
 await h.store.send('room',failed);assert.equal(posted().length,2);assert.equal(posted()[0].body.input.requestId,posted()[1].body.input.requestId,'manual resend retains idempotency key');
 const offline=await harness();const disconnect=offline.store.connect(true);await flush();offline.navigator.onLine=false;offline.browser.dispatchEvent(new Event('offline'));assert.equal(offline.store.getSnapshot().connection,'offline');const before=offline.requests.length;await offline.advance(20000);assert.equal(offline.requests.length,before,'offline poll must not issue HTTP requests');offline.navigator.onLine=true;offline.browser.dispatchEvent(new Event('online'));await flush();assert.equal(offline.store.getSnapshot().connection,'online');disconnect();
 const auth=await harness();auth.setNetwork('401');await auth.store.refresh();assert(auth.store.getSnapshot().expired);assert(!auth.store.getSnapshot().error.includes('raw server'));
 const forbidden=await harness();await forbidden.store.refresh();forbidden.setNetwork('403');await assert.rejects(()=>forbidden.store.select('room'));assert.equal(forbidden.store.getSnapshot().connection,'online');assert.match(forbidden.store.getSnapshot().errors.room,/quyền/);
 console.log('PASS chat recovery: cancellation silent; timeout/network calm; cached thread/draft preserved; offline/online wake; no automatic resend; retry idempotency and auth preserved');
 // Exercise the actual notice at desktop-sidebar and phone widths, including delayed display.
 await fs.mkdir('.generated/chat-connection',{recursive:true});
 await build({stdin:{contents:`import React,{useState}from'react';import{createRoot}from'react-dom/client';import{ChatConnectionNotice}from'./src/domains/internal-chat/ui/ChatConnectionNotice';function App(){const[state,set]=useState('online');window.changeConnection=set;return <aside style={{width:'100%',fontFamily:'Arial'}}><ChatConnectionNotice connection={state} onRetry={async()=>set('online')}/></aside>}createRoot(document.getElementById('root')).render(<App/>);`,loader:'tsx',resolveDir:process.cwd()},bundle:true,platform:'browser',format:'iife',outfile:'.generated/chat-connection/notice.js',jsx:'automatic'});
 const {chromium}=require('playwright');const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try{for(const width of [220,390]){const page=await browser.newPage({viewport:{width,height:240}});await page.setContent('<style>body{margin:8px}</style><div id="root"></div>');await page.addStyleTag({content:await fs.readFile('.generated/chat-connection/notice.css','utf8')});await page.addScriptTag({content:await fs.readFile('.generated/chat-connection/notice.js','utf8')});await page.waitForFunction(()=>!!window.changeConnection);await page.evaluate(()=>window.changeConnection('reconnecting'));await page.waitForTimeout(100);assert.equal(await page.getByRole('status').count(),0);await page.getByRole('status').waitFor();assert((await page.getByRole('status').innerText()).includes('Đang kết nối lại'));assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.getByRole('button',{name:'Thử kết nối lại hội thoại'}).click();await page.getByRole('status').waitFor({state:'detached'});await page.evaluate(()=>window.changeConnection('offline'));await page.getByRole('status').waitFor();assert((await page.getByRole('status').innerText()).includes('ngoại tuyến'));await page.close();}console.log('PASS notice: short retry silent, delayed status, retry clears, offline immediate, no horizontal overflow at 220/390px');}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
