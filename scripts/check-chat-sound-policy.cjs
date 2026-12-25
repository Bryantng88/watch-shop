/* eslint-disable @typescript-eslint/no-require-imports -- Exercise real arrival policy and worker push behavior without live notifications. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const vm = require('node:vm');
const {build} = require('esbuild');

async function loadPolicy() {
  const built=await build({entryPoints:['src/domains/internal-chat/shared/chat-sound-policy.ts'],bundle:true,write:false,format:'cjs',platform:'node'});
  const loaded={exports:{}};
  vm.runInNewContext(built.outputFiles[0].text,{module:loaded,exports:loaded.exports});
  return loaded.exports;
}
async function checkWorker(response, {visible=true,kind='INTERNAL_CHAT',fail=false,timeout=false}={}) {
  const handlers={},notifications=[],requests=[];
  class Channel {
    constructor(){this.port1={onmessage:null,close(){}};this.port2={postMessage:data=>queueMicrotask(()=>this.port1.onmessage?.({data}))};}
  }
  const client={visibilityState:visible?'visible':'hidden',focused:visible,postMessage(packet,ports){requests.push(packet);if(fail)throw Error('closed client');if(!timeout)ports[0].postMessage(response);}};
  const self={location:{origin:'https://shop.example'},addEventListener:(type,handler)=>{handlers[type]=handler;},clients:{matchAll:async()=>[client]},registration:{getNotifications:async()=>[],showNotification:async(title,options)=>notifications.push({title,options})}};
  vm.runInNewContext(await fs.readFile('public/ben-sw.js','utf8'),{self,URL,MessageChannel:Channel,setTimeout,clearTimeout,Date,Promise});
  let work;
  const payload={type:'work',kind,group:'chat:owner:room',tag:'message-one',route:'/admin/personal-work?chat=room&chatMessage=m1',presentation:{version:1,title:'Tin nhắn mới',body:'Đạt: Chào anh',actor:'Đạt'}};
  handlers.push({data:{json:()=>payload},waitUntil:promise=>{work=promise;}});
  await work;
  return {notifications,requests};
}
(async()=>{
  const {ChatSoundTracker,chatSequence}=await loadPolicy(),now=Date.now();
  const base={id:'room',latestSequence:'10',unreadCount:1,muted:false,lastMessage:{id:'m10',senderId:'peer',createdAt:new Date(now).toISOString()}};
  const tracker=new ChatSoundTracker();
  assert.equal(tracker.observe([base],'owner',now).length,0,'initial unread backlog stays silent');
  const next={...base,latestSequence:'11',lastMessage:{...base.lastMessage,id:'m11'}};
  const events=tracker.observe([next],'owner',now);
  assert.equal(events.length,1);assert.equal(events[0].messageId,'m11');
  assert.equal(tracker.observe([next],'owner',now).length,0,'repeat bootstrap stays silent');
  tracker.observe([base],'owner',now);
  assert.equal(tracker.observe([next],'owner',now).length,0,'out-of-order snapshots cannot regress the watermark');
  for(const patch of [
    {muted:true},{isVault:true},{unreadCount:0},
    {lastMessage:{...base.lastMessage,senderId:'owner'}},
    {lastMessage:{...base.lastMessage,isBen:true}},
    {lastMessage:{...base.lastMessage,senderId:null}},
    {lastMessage:{...base.lastMessage,createdAt:new Date(now-61000).toISOString()}},
    {lastMessage:{...base.lastMessage,createdAt:'invalid'}},
    {latestSequence:'invalid'},
  ]){
    const isolated=new ChatSoundTracker();isolated.observe([base],'owner',now);
    assert.equal(isolated.observe([{...next,...patch}],'owner',now).length,0,'muted/read/self/Ben/vault/old/malformed arrivals stay silent');
    assert.equal(isolated.observe([next],'owner',now).length,patch.latestSequence?1:0,'filtered arrivals are consumed and never replay on unmute');
  }
  assert.equal(chatSequence('999999999999999999'),BigInt('999999999999999999'));
  assert.equal(chatSequence('-1'),BigInt(0));
  tracker.reset();assert.equal(tracker.observe([next],'owner',now).length,0,'new authenticated session is primed silently');

  let worker=await checkWorker({active:false,webSoundHandled:true});
  assert.equal(worker.notifications.length,1,'visual push remains visible');assert.equal(worker.notifications[0].options.silent,true,'OS sound is silent only after web acknowledgement');
  assert.equal(worker.requests[0].supportsWebSound,true);assert(worker.requests[0].webSoundDeadline>=Date.now()-300);
  worker=await checkWorker({active:true,webSoundHandled:false});assert.equal(worker.notifications.length,1,'visible chat still refreshes a notification for iOS userVisibleOnly');assert.equal(worker.notifications[0].options.silent,true);assert.equal(worker.notifications[0].options.renotify,false);
  for(const [response,options]of [[{active:false},{}],[{active:false,webSoundHandled:false},{}],[{active:false,webSoundHandled:true},{visible:false}],[null,{fail:true}],[null,{timeout:true}],[{active:false,webSoundHandled:true},{kind:'REMINDER'}]]){
    worker=await checkWorker(response,options);assert.equal(worker.notifications.length,1);assert.equal(worker.notifications[0].options.silent,undefined,'background/old clients/errors/timeouts/work alerts retain their normal sound');
  }
  console.log('PASS arrival watermarks, first-load/backlog/mute/self/Ben/vault/read suppression and worker web/OS sound coordination, including timeout and old-client fallbacks');
})().catch(error=>{console.error(error);process.exitCode=1;});
