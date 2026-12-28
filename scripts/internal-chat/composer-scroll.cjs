/* eslint-disable @typescript-eslint/no-require-imports -- Real shared chat keyboard/scroll regression fixture. */
const {build}=require('../lib/admin-fixture-esbuild.cjs'),{chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright'),assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path');
(async()=>{
 const root=path.resolve(__dirname,'../..');
 const built=await build({stdin:{resolveDir:root,loader:'tsx',contents:`import React from'react';import{createRoot}from'react-dom/client';import{WorkChatLayout}from'./src/domains/internal-chat/ui/WorkChatLayout';import{MobileBusinessProvider}from'./src/domains/shared/ui/navigation/MobileBusinessNavigation';import{sharedChatStore}from'./src/domains/internal-chat/ui/chat-store';window.chatStore=sharedChatStore('owner');createRoot(document.getElementById('root')).render(<MobileBusinessProvider permissions={[]} admin><WorkChatLayout userId="owner"><p>Công việc</p></WorkChatLayout></MobileBusinessProvider>);`},bundle:true,write:false,format:'iife',jsx:'automatic',plugins:[{name:'next-navigation-image',setup(b){b.onResolve({filter:/^next\/(navigation|image)$/},a=>({path:a.path,namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},a=>({loader:'tsx',resolveDir:root,contents:a.path.endsWith('navigation')?'const params=new URLSearchParams(location.search);export const useSearchParams=()=>params;':`import React from'react';export default function Image({unoptimized,...props}){return <img {...props}/>} `}));}}]});
 const owner={id:'owner',name:'Long',active:true,avatarUrl:null},peer={id:'peer',name:'Đạt',active:true,avatarUrl:null},people=[owner,peer];
 const latest={senderId:'owner',senderName:'Long',body:'Tin cuối do tôi gửi',createdAt:new Date().toISOString()};
 const common={id:'group',kind:'COMMON',name:'Vintic',memberIds:['owner','peer'],accessRevision:'group:1',version:1,latestSequence:'60',lastReadSequence:'0',unreadCount:1,lastMessage:latest,muted:false};
 const rooms=[common,{...common,id:'direct',kind:'DIRECT',name:'Đạt',other:peer,accessRevision:'direct'},{...common,id:'vault',kind:'DIRECT',isVault:true,unreadCount:120,name:'Kho riêng',other:owner,lastMessage:{...latest,senderId:null,isBen:true,senderName:'Thành viên',body:'Ben đã trả lời yêu cầu này.'}}];
 const rows=Array.from({length:60},(_,i)=>({id:'m'+i,sequence:String(i+1),conversationId:'group',sender:i%2?owner:peer,requestId:'request'+i,body:`Tin ${i} · Nội dung đủ dài để kiểm tra cuộn khi mở bàn phím trên điện thoại.`,createdAt:new Date(Date.now()-(60-i)*60000).toISOString(),mentionedUserIds:[],references:[],attachments:[],replyTo:null}));
 const pendingImages=new Set();let holdImages=false;
 const photo='<svg xmlns="http://www.w3.org/2000/svg" width="220" height="1600"><rect width="220" height="1600" fill="#c7d5dc"/><circle cx="110" cy="800" r="80" fill="#546675"/></svg>';
 const releaseImages=()=>{holdImages=false;for(const response of pendingImages)response.end(photo);pendingImages.clear();};
 const server=http.createServer(async(req,res)=>{const u=new URL(req.url,'http://localhost'),json=value=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value));};
  if(u.pathname==='/slow-photo.svg'){res.setHeader('Content-Type','image/svg+xml');res.setHeader('Cache-Control','no-store');if(holdImages){pendingImages.add(res);res.once('close',()=>pendingImages.delete(res));return;}return res.end(photo);}
  if(u.pathname==='/app.js'){res.setHeader('Content-Type','text/javascript');return res.end(built.outputFiles.find(f=>f.path.endsWith('.js')).text)}
  if(u.pathname.startsWith('/api/')){
   if(req.method==='POST')return json({ok:true,sequence:'0'});
   if(u.searchParams.has('conversationId')){
    const token=new URL(req.headers.referer||'http://fixture').searchParams.get('lateImages'),pageRows=token?rows.map((row,i)=>i>=57&&i<59?{...row,attachments:[{id:'photo-'+i,name:'Ảnh tải chậm '+i,mimeType:'image/svg+xml',size:photo.length,url:'/slow-photo.svg?token='+encodeURIComponent(token)+'&image='+i}]}:row):rows;
    return json({items:u.searchParams.has('around')?pageRows.slice(10,25):pageRows,hasOlder:false,hasNewer:u.searchParams.has('around'),readStates:[],recipientIds:['owner','peer'],typing:[{userId:'peer',name:'Đạt',avatarUrl:null,expiresAt:new Date(Date.now()+60000).toISOString()}]});
   }
   return json({userId:'owner',people,conversations:rooms,canCreateGroup:false,managedGroups:[],managedGroup:null});
  }
  res.setHeader('Content-Type','text/html');res.end('<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:14px Arial}*{box-sizing:border-box}main{height:100dvh;overflow:hidden}#root{height:100%}</style><main><div id="root"></div></main><script src="/app.js"></script>');});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});
 try{for(const width of [320,390,600]){
  const p=await browser.newPage({viewport:{width,height:844}});await p.goto(origin);const roster=p.getByRole('navigation',{name:'Danh sách hội thoại'});
  await roster.getByRole('button',{name:'Vintic',exact:true}).getByText('Bạn: Tin cuối do tôi gửi',{exact:true}).waitFor();assert.equal(await roster.getByRole('button',{name:'Nhắn riêng với Đạt',exact:true}).getByText('Bạn: Tin cuối do tôi gửi',{exact:true}).count(),1);assert.equal(await roster.getByRole('button',{name:'Kho riêng',exact:true}).getByText('Ben: Ben đã trả lời yêu cầu này.',{exact:true}).count(),1);
  for(const name of ['Vintic','Nhắn riêng với Đạt','Kho riêng']){
   const row=roster.getByRole('button',{name,exact:true}),meta=row.locator('[class*=navMeta]'),time=await meta.locator('time').boundingBox(),badge=await meta.locator('[data-unread-badge]').boundingBox(),box=await row.boundingBox();
   assert(badge.y+badge.height<=time.y+1,'unread count stays on name line above preview time');const preview=await row.locator('[class*=navCopy]>small').boundingBox();assert(Math.abs(preview.y+preview.height/2-time.y-time.height/2)<2,'time aligns with preview line');assert(Math.abs(time.x+time.width-badge.x-badge.width)<1,'time and count share a right edge');assert(box.x+box.width-badge.x-badge.width<12,'metadata stays at the trailing row edge');
   assert.equal(await meta.locator('[data-unread-badge]').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 91, 99)');
  }
  assert.equal(await roster.getByRole('button',{name:'Kho riêng',exact:true}).locator('[class*=navMeta] [data-unread-badge]').textContent(),'99+');
  await roster.getByRole('button',{name:'Vintic',exact:true}).click();await p.getByRole('article').last().waitFor();
  const typing=p.getByRole('status').filter({hasText:'Đạt đang soạn tin'});await typing.waitFor();assert.match(await typing.innerText(),/Đạt đang soạn tin/);assert.equal(await typing.locator('img,[title="Đạt"]').count(),0,'typing status does not repeat the participant avatar');assert(!(await typing.innerText()).includes('…'),'no literal ellipsis beside animation');assert.equal(await typing.locator('[class*=typingDots] i').count(),3,'one animated ellipsis, no duplicate punctuation');
  const scroller=p.locator('[class*=messages]').filter({has:p.getByRole('article')}).first(),input=p.getByRole('textbox',{name:'Nội dung tin nhắn',exact:true});
  const bottom=()=>p.waitForFunction(()=>{const article=document.querySelector('article[data-message-id]'),root=article?.parentElement;return root&&root.scrollHeight-root.scrollTop-root.clientHeight<4;});
  await scroller.evaluate(e=>{e.scrollTop=100;e.dispatchEvent(new Event('scroll'))});await input.focus();await bottom();
  await p.setViewportSize({width,height:480});await bottom();
  await scroller.evaluate(e=>{e.dispatchEvent(new WheelEvent('wheel',{bubbles:true,deltaY:-100}));e.scrollTop=100;e.dispatchEvent(new Event('scroll'));});await p.setViewportSize({width,height:520});await p.waitForTimeout(80);assert(await scroller.evaluate(e=>e.scrollTop<150),'intentional reading above stays in place');
  await input.dispatchEvent('pointerdown');await bottom();
  await input.blur();await scroller.evaluate(e=>{e.scrollTop=100;e.dispatchEvent(new Event('scroll'));});await p.getByRole('button',{name:'Về danh sách hội thoại',exact:true}).click();await roster.getByRole('button',{name:'Vintic',exact:true}).click();await bottom();await input.focus();

  await input.blur();await p.evaluate(()=>window.chatStore.around('group','m15'));await p.getByRole('button',{name:'Về tin nhắn mới nhất',exact:true}).waitFor();await input.focus();await p.getByRole('button',{name:'Về tin nhắn mới nhất',exact:true}).waitFor({state:'detached'});await bottom();assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await p.close();
 }
 for(const width of [390,1440])for(const readingOlder of [false,true]){
  holdImages=true;const p=await browser.newPage({viewport:{width,height:844}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8000);
  await p.goto(origin+'/?lateImages='+width+'-'+readingOlder);const roster=p.getByRole('navigation',{name:'Danh sách hội thoại'});await roster.getByRole('button',{name:'Vintic',exact:true}).click();await p.getByRole('article').last().waitFor();
  const scroller=p.locator('[class*=messages]').filter({has:p.getByRole('article')}).first(),images=scroller.locator('img[alt^="Ảnh tải chậm"]');
  const bottom=()=>p.waitForFunction(()=>{const article=document.querySelector('article[data-message-id]'),root=article?.parentElement;return root&&root.scrollHeight-root.scrollTop-root.clientHeight<4;},null,{timeout:4000});
  await bottom();assert.equal(await images.count(),2);
  await new Promise((resolve,reject)=>{const started=Date.now(),timer=setInterval(()=>{if(pendingImages.size>=2){clearInterval(timer);resolve();}else if(Date.now()-started>4000){clearInterval(timer);reject(Error('delayed images were not requested'));}},20)});
  if(readingOlder)await scroller.evaluate(e=>{e.dispatchEvent(new WheelEvent('wheel',{bubbles:true,deltaY:-100}));e.scrollTop=100;e.dispatchEvent(new Event('scroll'));});
  releaseImages();await images.evaluateAll(es=>Promise.all(es.map(image=>image.complete?Promise.resolve():new Promise(resolve=>image.addEventListener('load',resolve,{once:true})))));
  if(readingOlder){await p.waitForTimeout(80);assert(await scroller.evaluate(e=>e.scrollTop<150),'late images must not pull someone reading older messages to the bottom');}
  else{
   await bottom();
   const composer=p.getByRole('textbox',{name:'Nội dung tin nhắn',exact:true});await composer.focus();await composer.blur();
   await scroller.getByRole('article').last().evaluate(e=>{const detail=document.createElement('div');detail.style.height='240px';detail.textContent='Nội dung tải muộn';e.append(detail);});
   await bottom();
   await scroller.evaluate(e=>{e.scrollTop=100;e.dispatchEvent(new Event('scroll'));});
   await scroller.getByRole('article').last().evaluate(e=>{e.lastElementChild.style.height='400px';});await p.waitForTimeout(80);assert(await scroller.evaluate(e=>e.scrollTop<150),'intentional scrollbar/keyboard-style upward scrolling cancels following');
   if(width<=760)await p.getByRole('button',{name:'Về danh sách hội thoại',exact:true}).click();await roster.getByRole('button',{name:'Nhắn riêng với Đạt',exact:true}).click();await p.getByRole('article').last().waitFor();await bottom();
   if(width<=760)await p.getByRole('button',{name:'Về danh sách hội thoại',exact:true}).click();await roster.getByRole('button',{name:'Vintic',exact:true}).click();await bottom();
  }
  assert.deepEqual(errors,[]);await p.close();
 }
 console.log('PASS sender-aware roster; focus/re-tap, keyboard resize, history return, delayed images/content on entry, manual reading preserved, cached conversation reopen; 320/390/600/1440');}finally{releaseImages();await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1});
