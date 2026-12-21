/* eslint-disable @typescript-eslint/no-require-imports -- Browser acceptance for the real session keeper. */
const {build}=require('esbuild'),{chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright'),assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path');
(async()=>{
 const built=await build({stdin:{resolveDir:path.resolve(__dirname,'..'),loader:'tsx',contents:`import React from 'react';import {createRoot} from 'react-dom/client';import {AuthSessionKeeper} from './src/domains/shared/ui/navigation/AuthSessionKeeper';createRoot(document.getElementById('root')).render(<AuthSessionKeeper vendor={location.search.includes('vendor')}/>);`},bundle:true,write:false,format:'iife',jsx:'automatic'});
 let status=200,marker=true;const calls=[];
 const server=http.createServer((req,res)=>{if(req.url==='/app.js'){res.setHeader('Content-Type','text/javascript');return res.end(built.outputFiles[0].text);}if(req.url.startsWith('/api/')){calls.push({path:req.url,method:req.method});res.statusCode=status;if(marker)res.setHeader('X-Watchshop-Session','1');return res.end('{}');}res.setHeader('Content-Type','text/html');res.end(req.url.startsWith('/login')||req.url.startsWith('/vendor/login')?'<p>Login</p>':'<div id="root"></div><script src="/app.js"></script>');});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const initial=page.waitForResponse(r=>r.url().includes('/api/auth/session'));await page.goto(origin+'/admin/messages');await initial;assert.equal(calls.at(-1).path,'/api/auth/session');
  async function wake(){const before=calls.length,response=page.waitForResponse(r=>r.url().includes('/api/auth/session'));await page.evaluate(()=>{window.__offset=(window.__offset||0)+61000;if(!window.__nativeNow){window.__nativeNow=Date.now;Date.now=()=>window.__nativeNow()+window.__offset;}window.dispatchEvent(new Event('focus'));});await response;assert.equal(calls.length,before+1);}
  status=503;await wake();assert.equal(new URL(page.url()).pathname,'/admin/messages');
  status=401;marker=false;await wake();assert.equal(new URL(page.url()).pathname,'/admin/messages');
  status=200;marker=true;await page.context().setOffline(true);await page.evaluate(()=>window.dispatchEvent(new Event('online')));assert.equal(new URL(page.url()).pathname,'/admin/messages');await page.context().setOffline(false);
  status=401;await wake();await page.waitForURL(origin+'/login?next=%2Fadmin%2Fmessages');
  status=200;const vendorResponse=page.waitForResponse(r=>r.url().includes('/api/vendor/auth/session'));await page.goto(origin+'/vendor/technical?vendor');await vendorResponse;assert.equal(calls.at(-1).path,'/api/vendor/auth/session');
  console.log('PASS foreground renewal, network/gateway failures, explicit application expiry and separate vendor session endpoint');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(error=>{console.error(error);process.exitCode=1});
