/* eslint-disable @typescript-eslint/no-require-imports -- Two real chat clients; isolated presence transport only. */
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path');
const {build}=require('../lib/admin-fixture-esbuild.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
(async()=>{
 const root=path.resolve(__dirname,'../..');
 const bundle=await build({stdin:{resolveDir:root,loader:'tsx',contents:`import React from 'react';import{createRoot}from'react-dom/client';import{MobileBusinessProvider}from'./src/domains/shared/ui/navigation/MobileBusinessNavigation';import{WorkChatLayout}from'./src/domains/internal-chat/ui/WorkChatLayout';const user=new URLSearchParams(location.search).get('user');createRoot(document.getElementById('root')).render(<MobileBusinessProvider permissions={[]} admin={false}><WorkChatLayout userId={user}><p>Work</p></WorkChatLayout></MobileBusinessProvider>);`},bundle:true,write:false,format:'iife',jsx:'automatic',plugins:[{name:'next-ports',setup(b){b.onResolve({filter:/^next\/(navigation|image)$/},a=>({path:a.path,namespace:'port'}));b.onLoad({filter:/.*/,namespace:'port'},a=>({resolveDir:root,loader:'tsx',contents:a.path.endsWith('navigation')?`const params=new URLSearchParams(location.search);export const useSearchParams=()=>params;`:`import React from 'react';export default function Image({unoptimized,...props}){return <img {...props}/>} `}));}}]});
 const js=bundle.outputFiles.find(file=>file.path.endsWith('.js')).text;
 const people=[{id:'an',name:'An',avatarUrl:null,active:true},{id:'vi',name:'Vi',avatarUrl:null,active:true}];
 const presence=new Map(),calls=[],messages=[];let sequence=0;
 const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://fixture'),user=String(req.headers['x-fixture-user']||'an');
  const json=value=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value));};
  if(url.pathname==='/app.js'){res.setHeader('Content-Type','text/javascript');return res.end(js);}
  if(url.pathname.startsWith('/api/')){
   if(req.method==='POST'){
    let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);
    if(body.action==='typing'){
     assert.deepEqual(Object.keys(body).sort(),['action','active','conversationId','sessionId']);calls.push({user,...body});
     if(body.active)presence.set(user,{sessionId:body.sessionId,expiresAt:new Date(Date.now()+8000).toISOString()});
     else if(presence.get(user)?.sessionId===body.sessionId)presence.delete(user);
     return json({ok:true});
    }
    if(body.action==='send'){presence.delete(user);const message={...body.input,id:'message-'+(++sequence),sequence:String(sequence),sender:people.find(person=>person.id===user),createdAt:new Date().toISOString(),mentionedUserIds:[],references:[],attachments:[],replyTo:null};messages.push(message);return json({id:message.id,sequence:message.sequence});}
    return json({sequence:'0'});
   }
   if(url.searchParams.has('conversationId'))return json({typing:[...presence].filter(([id,state])=>id!==user&&Date.parse(state.expiresAt)>Date.now()).map(([id,state])=>({userId:id,name:people.find(person=>person.id===id).name,avatarUrl:null,expiresAt:state.expiresAt})),items:messages.filter(message=>!url.searchParams.has('after')||Number(message.sequence)>Number(url.searchParams.get('after'))),readStates:[],recipientIds:people.map(person=>person.id),hasOlder:false,hasNewer:false});
   return json({userId:user,people,conversations:[{id:'group',kind:'COMMON',name:'Vintic',memberIds:['an','vi'],other:null,latestSequence:String(sequence),lastReadSequence:'0',unreadCount:0,lastMessage:null,muted:false,accessRevision:'member:1'}]});
  }
  res.setHeader('Content-Type','text/html;charset=utf-8');res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:14px Arial}*{box-sizing:border-box}#root{height:100dvh}</style><div id="root"></div><script>document.documentElement.dataset.adminAppearance='+JSON.stringify(url.searchParams.get('mode')||'simple')+'</script><script src="/app.js"></script>');
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch();
 try{for(const [width,mode] of [[390,'simple'],[1280,'dark']]){
  presence.clear();calls.length=0;messages.length=0;sequence=0;
  const sender=await browser.newPage({viewport:{width,height:844},extraHTTPHeaders:{'x-fixture-user':'an'}}),receiver=await browser.newPage({viewport:{width,height:844},extraHTTPHeaders:{'x-fixture-user':'vi'}});
  await sender.goto(origin+'/?user=an&mode='+mode);await receiver.goto(origin+'/?user=vi&mode='+mode);
  await sender.getByRole('button',{name:'Vintic',exact:true}).click();await receiver.getByRole('button',{name:'Vintic',exact:true}).click();
  const input=sender.getByRole('textbox',{name:'Nội dung tin nhắn',exact:true}),indicator=receiver.getByRole('status').filter({hasText:'An đang soạn tin…'});
  await input.fill('Private draft content');await input.pressSequentially(' fast burst',{delay:5});
  await indicator.waitFor();assert.equal(messages.length,0,'typing creates no transcript message');assert.ok(calls.filter(call=>call.active).length<=2,'typing is throttled, not posted per key');assert.ok(!JSON.stringify(calls).includes('Private draft content'),'draft text is never sent with presence');
  assert.equal(await sender.getByRole('status').filter({hasText:'An đang soạn tin…'}).count(),0,'self typing is hidden');
  await input.blur();await indicator.waitFor({state:'hidden'});
  await input.fill('Sent message');await sender.getByRole('button',{name:'Gửi tin nhắn',exact:true}).click();
  await receiver.locator('article').filter({hasText:'Sent message'}).waitFor();await indicator.waitFor({state:'hidden'});
  await input.fill('Leaving draft');await indicator.waitFor();
  if(width<761)await sender.getByRole('button',{name:'Về danh sách hội thoại',exact:true}).click();else await input.blur();
  await indicator.waitFor({state:'hidden'});
  presence.set('an',{sessionId:'offline-fixture',expiresAt:new Date(Date.now()+1800).toISOString()});await receiver.evaluate(()=>window.dispatchEvent(new Event('focus')));await indicator.waitFor();
  await receiver.route('**/api/admin/internal-chat*',route=>route.fulfill({status:503,json:{error:'fixture offline'}}));await indicator.waitFor({state:'hidden',timeout:3500});
  assert.equal(await receiver.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await sender.close();await receiver.close();
 }console.log('PASS two-user typing: mobile/desktop, throttle, no draft content/messages, self hidden, blur/send/back cleanup and expiry while offline');}
 finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
