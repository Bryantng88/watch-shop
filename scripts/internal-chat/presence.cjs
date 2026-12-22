/* eslint-disable @typescript-eslint/no-require-imports -- Isolated activity policy and real browser lifecycle acceptance. */
const {buildSync}=require('esbuild'),{build}=require('../lib/admin-fixture-esbuild.cjs'),assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
(async()=>{
 const root=path.resolve(__dirname,'../..'),port={exports:{}};
 const code=buildSync({entryPoints:[path.join(root,'src/domains/internal-chat/server/chat-presence.service.ts')],bundle:true,platform:'node',format:'cjs',write:false}).outputFiles[0].text;
 new Function('module','exports',code)(port,port.exports);
 let allowed=true,last=null,writes=0;
 const db={user:{findFirst:async q=>{assert.equal(q.where.id,'owner');assert.equal(q.where.isActive,true);return allowed?{id:'owner'}:null;},updateMany:async q=>{assert.equal(q.where.id,'owner');assert.equal(q.where.isActive,true);if(!last||last<q.where.OR[1].lastActiveAt.lt){last=q.data.lastActiveAt;writes++;}return {count:writes};}}};
 const actor={id:'owner',roles:['ADMIN'],permissions:[]},now=new Date('2026-12-21T05:00:00Z');
 await port.exports.recordChatActivity(db,actor,now);assert.equal(last,now);await port.exports.recordChatActivity(db,actor,new Date(now.getTime()+30000));assert.equal(writes,1);await port.exports.recordChatActivity(db,actor,new Date(now.getTime()+61000));assert.equal(writes,2);
 allowed=false;await assert.rejects(port.exports.recordChatActivity(db,actor,new Date(now.getTime()+120000)),e=>e.status===403);assert.equal(writes,2,'role snapshot cannot bypass live staff validation');
 const out=await build({stdin:{resolveDir:root,loader:'tsx',contents:`import React from'react';import{createRoot}from'react-dom/client';import{UserActivityHeartbeat}from'./src/domains/shared/ui/navigation/UserActivityHeartbeat';createRoot(document.getElementById('root')).render(<UserActivityHeartbeat/>);`},bundle:true,write:false,format:'iife',jsx:'automatic'});
 let requests=0,fail=false;
 const server=http.createServer((req,res)=>{if(req.url==='/api/admin/internal-chat'){assert.equal(req.method,'POST');let body='';req.on('data',chunk=>body+=chunk);req.on('end',()=>{assert.deepEqual(JSON.parse(body),{action:'presence'});requests++;res.writeHead(fail?503:204);res.end();});return;}if(req.url==='/app.js'){res.setHeader('Content-Type','text/javascript');return res.end(out.outputFiles.find(f=>f.path.endsWith('.js')).text);}res.setHeader('Content-Type','text/html');res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script src="/app.js"></script>');});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});
 try{const p=await b.newPage({viewport:{width:390,height:844}});p.setDefaultTimeout(10000);
 await p.addInitScript(()=>{const interval=window.setInterval.bind(window);window.setInterval=(fn,delay,...args)=>{if(delay===30000){window.presenceTick=fn;return 98765;}return interval(fn,delay,...args);};});
 const response=()=>p.waitForResponse(r=>r.url().endsWith('/api/admin/internal-chat'));
 const first=response();await p.goto('http://127.0.0.1:'+server.address().port);await first;assert.equal(requests,1);
 await p.evaluate(()=>{window.activityClock=Date.now();Date.now=()=>window.activityClock;document.dispatchEvent(new PointerEvent('pointerdown'));document.dispatchEvent(new KeyboardEvent('keydown'));});await p.waitForTimeout(100);assert.equal(requests,1,'burst events are throttled');
 const second=response();await p.evaluate(()=>{window.activityClock+=31000;window.presenceTick();});await second;assert.equal(requests,2,'foreground reading refreshes activity without needing a keypress');
 await p.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'hidden'});window.activityClock+=31000;window.presenceTick();window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'));});await p.waitForTimeout(100);assert.equal(requests,2,'hidden app never refreshes presence');
 await p.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'visible'});Object.defineProperty(document,'hasFocus',{configurable:true,value:()=>false});window.presenceTick();});await p.waitForTimeout(100);assert.equal(requests,2,'visible but unfocused windows do not claim activity');
 const third=response();await p.evaluate(()=>{Object.defineProperty(document,'hasFocus',{configurable:true,value:()=>true});window.dispatchEvent(new Event('focus'));});await third;assert.equal(requests,3);
 fail=true;const failed=response();await p.evaluate(()=>{window.activityClock+=31000;window.presenceTick();});await failed;await p.waitForTimeout(30);fail=false;
 const retry=response();await p.evaluate(()=>{window.activityClock+=11000;window.presenceTick();});await retry;assert.equal(requests,5,'failed writes can retry without waiting for another user interaction');
 console.log('PASS presence: authenticated owner, live staff guard, server throttling, existing chat route, focused foreground heartbeat, background/unfocused exclusion and retry');
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
