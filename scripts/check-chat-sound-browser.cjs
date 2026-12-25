/* eslint-disable @typescript-eslint/no-require-imports -- Real Web Audio, shared store and menu controls with fixture HTTP data. */
const fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {build}=require('./lib/admin-fixture-esbuild.cjs'),{chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright'),postcss=require('postcss'),tailwind=require('tailwindcss');

(async()=>{
  const root=process.cwd(),out=path.join(root,'.generated/chat-sound');await fs.mkdir(out,{recursive:true});
  const fixture=`import React,{useEffect}from'react';import{createRoot}from'react-dom/client';
    import{createChatStore}from'./src/domains/internal-chat/ui/chat-store';
    import{createChatSound,playChatChirp}from'./src/domains/internal-chat/ui/chat-sound';
    import{ChatSoundControl}from'./src/domains/internal-chat/ui/ChatSoundControl';
    import{AdminWorkspaceChromeProvider,AdminWorkspaceManagement}from'./src/domains/shared/ui/admin-design-contract/AdminWorkspaceChrome';
    import{AdminWorkspaceNavigationHeader}from'./src/domains/shared/ui/admin-design-contract/AdminWorkspaceHeading';
    import{AppToastProvider}from'./src/domains/shared/feedback/AppToastProvider';
    const nativeFocus=document.hasFocus.bind(document);document.hasFocus=()=>window.fixtureFocused===undefined?nativeFocus():window.fixtureFocused;
    const user=new URLSearchParams(location.search).get('user')||'owner';const store=createChatStore(user);window.fixtureStore=store;window.beepCount=0;
    window.otherAccountPreference=()=>{const sound=createChatSound('another-account',()=>null);sound.start();const enabled=sound.getSnapshot();sound.stop();return enabled;};
    const Audio=window.AudioContext;if(Audio){const original=Audio.prototype.createOscillator;Audio.prototype.createOscillator=function(){const node=original.call(this),start=node.start.bind(node);node.start=(...args)=>{window.beepCount++;return start(...args)};return node;};}
    window.renderChirp=async()=>{const audio=new OfflineAudioContext(1,Math.ceil(44100*.25),44100);playChatChirp(audio);const result=await audio.startRendering();return Array.from(result.getChannelData(0));};
    function App(){useEffect(()=>store.connect(false),[]);return <AppToastProvider><AdminWorkspaceChromeProvider><div className="admin-ui fixture"><p className="caption">Preview · âm báo trên web · dữ liệu mẫu</p><AdminWorkspaceNavigationHeader title="Trao đổi"/><AdminWorkspaceManagement><ChatSoundControl store={store}/></AdminWorkspaceManagement><p className="hint">Âm báo là tùy chọn trong menu “…”. Tin nhắn đang đọc và hội thoại tắt thông báo sẽ im lặng.</p><button id="gesture" onClick={()=>void store.refresh()}>Thao tác trên web</button></div></AdminWorkspaceChromeProvider></AppToastProvider>}
    createRoot(document.getElementById('root')).render(<App/>);`;
  const bundle=await build({stdin:{contents:fixture,resolveDir:root,loader:'tsx'},bundle:true,write:false,platform:'browser',format:'iife',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"','process.env':'{}'}});
  const js=bundle.outputFiles.find(file=>file.path.endsWith('.js')).text;
  const css=await postcss([tailwind({content:[path.join(root,'src/**/*.{ts,tsx}')],theme:{extend:{}},plugins:[]})]).process(await fs.readFile('src/app/globals.css','utf8'),{from:path.join(root,'src/app/globals.css')});
  let sequence=10,patch={},failAuth=false;
  const room=(id='room')=>({id,kind:'COMMON',name:id==='room'?'Quản trị Vintic':'Nhóm khác',latestSequence:String(id==='room'?sequence:1),lastReadSequence:'0',unreadCount:1,muted:false,other:null,lastMessage:{id:'m'+sequence,senderId:'peer',senderName:'Đạt',body:'Tin mới',createdAt:new Date().toISOString()},...(id==='room'?patch:{})});
  const server=http.createServer((req,res)=>{
    const url=new URL(req.url,'http://local');
    const json=value=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value));};
    if(url.pathname==='/app.js'){res.setHeader('Content-Type','application/javascript');return res.end(js);}
    if(url.pathname==='/api/admin/internal-chat'){
      if(failAuth){res.statusCode=401;return json({error:'Expired'});}
      if(url.searchParams.has('conversationId'))return json({items:[],hasOlder:false,hasNewer:url.searchParams.has('around'),readStates:[],recipientIds:[],typing:[]});
      return json({userId:url.searchParams.get('unused')||'owner',people:[],conversations:[room(),room('other')]});
    }
    if(url.pathname.startsWith('/api/'))return json({userId:'owner',items:[],unreadCount:0,nextCursor:null});
    res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"/><style>'+css.css+'\nbody{margin:0;font:14px Arial;background:#fff;color:#18283c}.fixture{max-width:620px;padding:20px}.caption{font-size:12px;color:#64748b;margin-bottom:16px}.hint{line-height:1.7;color:#64748b;margin-top:24px}#gesture{padding:8px;border:1px solid #cbd5e1;border-radius:8px;margin-top:20px}html{--admin-color-canvas:#fff;--admin-color-text:#18283c;--admin-color-body:#334155;--admin-color-muted:#64748b;--admin-color-divider:#e2e8f0;--admin-color-controlBorder:#cbd5e1;--admin-color-link:#2563eb}</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>');
  });await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let browser;
  try{
    browser=await chromium.launch({...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),headless:true,args:['--no-sandbox','--autoplay-policy=user-gesture-required']});
    const origin='http://127.0.0.1:'+server.address().port,context=await browser.newContext({viewport:{width:1000,height:700}});
    const open=async(page)=>{await page.goto(origin);await page.waitForFunction(()=>window.fixtureStore?.getSnapshot().bootstrap);};
    const menu=async(page)=>{const button=page.getByRole('button',{name:'Thao tác khu vực',exact:true});if(await button.getAttribute('aria-expanded')!=='true')await button.click();};
    const count=page=>page.evaluate(()=>window.beepCount);
    const refresh=page=>page.evaluate(()=>window.fixtureStore.refresh());
    const advance=async(page,nextPatch={})=>{sequence++;patch=nextPatch;await refresh(page);};
    const page=await context.newPage();await open(page);assert.equal(await count(page),0,'initial backlog is silent');
    await menu(page);await page.getByRole('button',{name:'Bật âm báo trên web',exact:true}).click();await page.waitForFunction(()=>window.beepCount===1);assert.equal(await page.evaluate(()=>localStorage.getItem('watchshop:internal-chat:sound:v1:owner')),'on');
    assert.equal(await page.evaluate(()=>window.otherAccountPreference()),false,'sound preferences are scoped to the signed-in account');
    await page.waitForTimeout(1600);await advance(page);assert.equal(await count(page),2,'new incoming message plays');await refresh(page);assert.equal(await count(page),2,'repeated refresh does not replay');
    await advance(page);assert.equal(await count(page),2,'bursts are coalesced');
    for(const next of [{muted:true},{unreadCount:0},{isVault:true},{lastMessage:{...room().lastMessage,senderId:'owner'}},{lastMessage:{...room().lastMessage,isBen:true}}]){await advance(page,next);assert.equal(await count(page),2);}
    patch={};await page.evaluate(async()=>{window.readingDisconnect=window.fixtureStore.connect(true);await window.fixtureStore.select('room');});
    await page.waitForTimeout(1600);await advance(page);assert.equal(await count(page),2,'focused open conversation stays quiet');
    await page.evaluate(()=>window.fixtureStore.select('other'));await advance(page);assert.equal(await count(page),3,'another conversation still sounds');
    await page.evaluate(()=>window.readingDisconnect());

    const push=async(page,messageId,supportsWebSound=true,deadline=Date.now()+200)=>page.evaluate(({messageId,supportsWebSound,deadline})=>new Promise(resolve=>{const channel=new MessageChannel();channel.port1.onmessage=event=>{channel.port1.close();resolve(event.data)};navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{data:{type:'CHAT_PUSH_VISIBILITY',conversationId:'room',messageId,supportsWebSound,webSoundDeadline:deadline},ports:[channel.port2]}));}),{messageId,supportsWebSound,deadline});
    await page.evaluate(async()=>{window.readingDisconnect=window.fixtureStore.connect(true);await window.fixtureStore.select('room');});sequence++;const quietBefore=await count(page);assert.equal((await push(page,'m'+sequence)).webSoundHandled,true);await refresh(page);assert.equal(await count(page),quietBefore,'push also stays silent in a focused live conversation');await page.evaluate(()=>window.readingDisconnect());
    patch={muted:true};await refresh(page);sequence++;assert.equal((await push(page,'m'+sequence)).webSoundHandled,true);await refresh(page);assert.equal(await count(page),quietBefore,'an in-flight push honors a newly muted conversation');patch={};await refresh(page);
    await page.waitForTimeout(1600);sequence++;patch={};const before=await count(page),ack=await push(page,'m'+sequence);assert.equal(ack.webSoundHandled,true);assert.equal(await count(page),before+1);await refresh(page);assert.equal(await count(page),before+1,'push and subsequent bootstrap share the message watermark');
    await page.waitForTimeout(1600);sequence++;await refresh(page);const afterPoll=await count(page);assert.equal((await push(page,'m'+sequence)).webSoundHandled,true);assert.equal(await count(page),afterPoll,'poll before push also sounds once');
    for(const [supported,deadline]of [[false,Date.now()+200],[true,Date.now()-500]]){sequence++;const before=await count(page);assert.equal((await push(page,'m'+sequence,supported,deadline)).webSoundHandled,false);await refresh(page);assert.equal(await count(page),before,'old worker or late handshake leaves audio to the OS');}

    const second=await context.newPage();await open(second);await menu(second);await second.getByRole('button',{name:'Nghe thử âm báo',exact:true}).click();const secondBefore=await count(second);
    // Headless Chrome may mark every target focused. Supply deterministic platform focus inputs.
    await page.evaluate(()=>{window.fixtureFocused=true;});await second.evaluate(()=>{window.fixtureFocused=false;});await page.bringToFront();await page.waitForTimeout(1600);await advance(page);await refresh(second);assert.equal(await count(second),secondBefore,'background tab does not play a second sound');
    await page.evaluate(()=>{window.fixtureFocused=false;});await second.evaluate(()=>{window.fixtureFocused=true;});await second.bringToFront();await refresh(second);assert.equal(await count(second),secondBefore,'focus changes do not replay an already sounded message');
    await menu(second);await second.getByRole('button',{name:'Tắt âm báo trên web',exact:true}).click();await page.waitForFunction(()=>!window.fixtureStore.sound.getSnapshot());await page.evaluate(()=>{window.fixtureFocused=true;});await page.bringToFront();const beforeOff=await count(page);await advance(page);assert.equal(await count(page),beforeOff,'preference changes reach the other tab');
    await second.close();await page.close();

    const persisted=await context.newPage();await persisted.addInitScript(()=>localStorage.setItem('watchshop:internal-chat:sound:v1:owner','on'));await open(persisted);await advance(persisted);assert.equal(await count(persisted),0,'saved preference does not bypass the first gesture requirement');await persisted.locator('#gesture').click();const beforeGesture=await count(persisted);await persisted.waitForTimeout(1600);await advance(persisted);assert.equal(await count(persisted),beforeGesture+1,'a real gesture re-arms audio after reload without replaying old arrivals');
    await menu(persisted);await persisted.screenshot({path:path.join(out,'desktop-menu.png'),animations:'disabled'});
    const samples=await persisted.evaluate(()=>window.renderChirp());const wav=Buffer.alloc(44+samples.length*2);wav.write('RIFF');wav.writeUInt32LE(36+samples.length*2,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(44100,24);wav.writeUInt32LE(88200,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(samples.length*2,40);samples.forEach((value,index)=>wav.writeInt16LE(Math.max(-32768,Math.min(32767,Math.round(value*32767))),44+index*2));await fs.writeFile(path.join(out,'message-chirp.wav'),wav);assert(Math.max(...samples.map(Math.abs))>0.01,'rendered notification contains audio');
    failAuth=true;await refresh(persisted);const expired=await count(persisted);assert.equal(await persisted.evaluate(()=>window.fixtureStore.getSnapshot().expired),true);assert.equal((await push(persisted,'expired-message')).webSoundHandled,false);assert.equal(await count(persisted),expired,'expired session closes audio and never rings');failAuth=false;await persisted.close();

    const unsupported=await context.newPage();await unsupported.addInitScript(()=>{localStorage.setItem('watchshop:internal-chat:sound:v1:owner','off');Object.defineProperty(window,'AudioContext',{value:undefined});Object.defineProperty(window,'webkitAudioContext',{value:undefined});});await open(unsupported);await menu(unsupported);await unsupported.getByRole('button',{name:'Bật âm báo trên web',exact:true}).click();await unsupported.getByText(/Trình duyệt chưa cho phát âm thanh/).waitFor();assert.equal(await unsupported.evaluate(()=>window.fixtureStore.sound.getSnapshot()),false);assert(await unsupported.evaluate(()=>!!window.fixtureStore.getSnapshot().bootstrap));await unsupported.close();
    const blocked=await context.newPage();await blocked.addInitScript(()=>{localStorage.setItem('watchshop:internal-chat:sound:v1:owner','off');Object.defineProperty(window,'AudioContext',{value:class{state='suspended';resume(){return new Promise(()=>{})}close(){this.state='closed';return Promise.resolve()}}});});await open(blocked);await menu(blocked);await blocked.getByRole('button',{name:'Bật âm báo trên web',exact:true}).click();await blocked.getByText(/Trình duyệt chưa cho phát âm thanh/).waitFor();await menu(blocked);assert(await blocked.getByRole('button',{name:'Bật âm báo trên web',exact:true}).isEnabled(),'a blocked resume cannot leave the menu permanently busy');await blocked.close();
    const privatePage=await context.newPage();await privatePage.addInitScript(()=>{Storage.prototype.getItem=function(){throw Error('blocked')};Storage.prototype.setItem=function(){throw Error('blocked')};});await open(privatePage);await menu(privatePage);await privatePage.getByRole('button',{name:'Bật âm báo trên web',exact:true}).click();await privatePage.waitForFunction(()=>window.beepCount===1);await privatePage.waitForTimeout(1600);await advance(privatePage);assert.equal(await count(privatePage),2,'storage-denied sessions still support web sound');await privatePage.close();
    console.log('PASS real store/menu/Web Audio: opt-in, first load/gesture, incoming/self/muted/read/vault/Ben, burst/refresh dedup, focused conversation, two tabs, push/poll ordering, old/late worker fallback, expired auth, unsupported audio and denied storage');
  }finally{if(browser)await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
