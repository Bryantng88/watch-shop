/* eslint-disable @typescript-eslint/no-require-imports -- Actual React hook browser regression fixture. */
const {build}=require('./lib/admin-fixture-esbuild.cjs'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
(async()=>{
 const built=await build({adminScope:false,stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`import React from'react';import{createRoot}from'react-dom/client';import{useNotifications}from'./src/app/(admin)/admin/__hooks/useNotifications';function Fixture(){const{unreadCount}=useNotifications();return <output id="count">{unreadCount}</output>}const root=createRoot(document.getElementById('root'));root.render(<React.StrictMode><Fixture/></React.StrictMode>);window.teardown=()=>root.unmount();`},bundle:true,write:false,format:'iife',jsx:'automatic'});
 let count=1,delay=0,calls=0,active=0,maxActive=0;
 const server=http.createServer(async(req,res)=>{
  if(req.url==='/app.js'){res.setHeader('Content-Type','text/javascript');return res.end(built.outputFiles[0].text);}
  if(req.url.startsWith('/api/')){calls++;active++;maxActive=Math.max(maxActive,active);await new Promise(r=>setTimeout(r,delay));active--;res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({userId:'fixture',unreadCount:count}));}
  res.end('<div id="root"></div><script src="/app.js"></script>');
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});
 try{for(const width of [390,1280]){
  count=1;delay=0;const page=await browser.newPage({viewport:{width,height:844}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{const events=new EventTarget();Object.defineProperty(navigator,'serviceWorker',{configurable:true,value:events});window.pushHint=()=>events.dispatchEvent(new MessageEvent('message',{data:{type:'BEN_NOTIFICATION_RECEIVED',kind:'ASSIGNED',unreadCount:999}}));});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>document.querySelector('#count')?.textContent==='1');
  count=2;await page.evaluate(()=>window.pushHint());await page.waitForFunction(()=>document.querySelector('#count')?.textContent==='2',null,{timeout:2000});
  const before=calls;maxActive=0;delay=200;count=3;
  await page.evaluate(()=>window.pushHint());const deadline=Date.now()+2000;while(!active&&Date.now()<deadline)await new Promise(r=>setTimeout(r,10));assert(active,"push must start an immediate read");
  await page.evaluate(()=>{for(let i=0;i<30;i++)window.pushHint();});
  await page.waitForFunction(()=>document.querySelector('#count')?.textContent==='3',null,{timeout:2000});
  await page.waitForTimeout(500);assert.equal(maxActive,1,'push bursts never abort/restart concurrent requests');assert.equal(calls-before,2,'a burst coalesces to one in-flight read and one trailing read');
  await page.evaluate(()=>window.teardown());const ended=calls;await page.evaluate(()=>window.pushHint());await page.waitForTimeout(100);assert.equal(calls,ended,'unmounted listeners are removed');assert.deepEqual(errors,[]);await page.close();
 }
 console.log('PASS actual notification hook: mobile/desktop immediate push refresh, StrictMode resume, authenticated counts, burst coalescing and cleanup');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(error=>{console.error(error);process.exitCode=1;});
