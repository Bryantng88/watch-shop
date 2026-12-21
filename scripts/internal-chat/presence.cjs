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
 let requests=0;
 const server=http.createServer((req,res)=>{if(req.url==='/api/admin/presence'){assert.equal(req.method,'POST');requests++;res.writeHead(204);return res.end();}if(req.url==='/app.js'){res.setHeader('Content-Type','text/javascript');return res.end(out.outputFiles.find(f=>f.path.endsWith('.js')).text);}res.setHeader('Content-Type','text/html');res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script src="/app.js"></script>');});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});
 try{const p=await b.newPage({viewport:{width:390,height:844}});const first=p.waitForResponse(r=>r.url().endsWith('/api/admin/presence'));await p.goto('http://127.0.0.1:'+server.address().port);await first;assert.equal(requests,1);
 await p.evaluate(()=>{window.activityClock=Date.now();Date.now=()=>window.activityClock;document.dispatchEvent(new PointerEvent('pointerdown'));document.dispatchEvent(new KeyboardEvent('keydown'));});await p.waitForTimeout(100);assert.equal(requests,1,'burst events are throttled');
 const second=p.waitForResponse(r=>r.url().endsWith('/api/admin/presence'));await p.evaluate(()=>{window.activityClock+=61000;document.dispatchEvent(new PointerEvent('pointerdown'));});await second;assert.equal(requests,2);
 await p.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'hidden'});window.activityClock+=61000;window.dispatchEvent(new Event('focus'));document.dispatchEvent(new KeyboardEvent('keydown'));document.dispatchEvent(new Event('visibilitychange'));});await p.waitForTimeout(100);assert.equal(requests,2,'background app never refreshes last access');
 const third=p.waitForResponse(r=>r.url().endsWith('/api/admin/presence'));await p.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'visible'});document.dispatchEvent(new Event('visibilitychange'));});await third;assert.equal(requests,3);
 await p.waitForTimeout(200);assert.equal(requests,3,'no idle polling updates last access');console.log('PASS last access: authenticated owner, live staff guard, server throttling, foreground visit/activity, burst throttling, background and idle exclusion');
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
