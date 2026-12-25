/* eslint-disable @typescript-eslint/no-require-imports -- Real profile/provider and chat CSS browser acceptance. */
const {build}=require('./lib/admin-fixture-esbuild.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
(async()=>{
 const root=process.cwd(),out=path.join(root,'.generated/chat-bubble-profile');await fs.mkdir(out,{recursive:true});
 const fixture=`import React,{useState}from'react';import{createRoot}from'react-dom/client';
 import{AdminNavigationProfileProvider}from'./src/domains/shared/ui/admin-design-contract/AdminNavigationProfile';
 import{AdminAppearanceSettings}from'./src/domains/shared/ui/admin-design-contract/AdminAppearanceSettings';
 import styles from'./src/domains/internal-chat/ui/InternalChat.module.css';
 function App(){const[user,setUser]=useState('owner');return <AdminNavigationProfileProvider userId={user}><main><button onClick={()=>setUser(user==='owner'?'other':'owner')}>Đổi tài khoản thử</button><h2>Giao diện</h2><AdminAppearanceSettings userId={user}/><section className={styles.root+' '+styles.workspaceChat} aria-label="Chat minh họa"><h3>Trao đổi · Minh họa</h3><div className={styles.message} data-own="false"><div className={styles.messageBody} data-incoming><div className={styles.body}>Em kiểm tra rồi anh nhé.</div></div></div><div className={styles.message} data-own="true"><div className={styles.messageBody} data-outgoing><div className={styles.quote} data-quote><b>Đạt</b><p>Em kiểm tra rồi anh nhé.</p></div><div className={styles.body}>Ok <span className={styles.mention}>@Đạt</span>, cập nhật giúp anh nha.</div><span className={styles.bubbleStamp} data-stamp>10:07</span></div></div><div className={styles.message} data-own="true" data-media="true"><div className={styles.messageBody} data-photo-shell><div className={styles.body} data-caption>Ảnh kiểm tra</div><div style={{width:100,height:65,background:'#bcc7d2',borderRadius:6}}>Ảnh minh họa</div><span className={styles.bubbleStamp} data-photo-stamp>10:08</span></div></div></section></main></AdminNavigationProfileProvider>};createRoot(document.getElementById('root')).render(<App/>);`;
 const built=await build({stdin:{contents:fixture,loader:'tsx',resolveDir:root},bundle:true,format:'iife',platform:'browser',jsx:'automatic',write:false,define:{'process.env.NODE_ENV':'"production"'}});
 const js=built.outputFiles.find(f=>f.path.endsWith('.js')).text;
 const server=http.createServer((req,res)=>{if(req.url==='/app.js'){res.setHeader('Content-Type','application/javascript');res.end(js);return;}res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:var(--admin-color-pageBackground,#fff);color:var(--admin-color-text,#18283c);font-family:Arial,sans-serif}main{max-width:660px;padding:20px;margin:auto}main>button{margin-bottom:12px}h2{font-size:18px}section{margin-top:24px;padding:16px;border:1px solid var(--admin-color-divider,#dce4ee);border-radius:10px;gap:16px}section h3{font-size:14px;margin:0 0 4px}</style><div id="root"></div><script src="/app.js"></script></html>');});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});const origin='http://127.0.0.1:'+server.address().port;
  for(const width of [320,390,1440]){
   const context=await browser.newContext({viewport:{width,height:960}});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin);await page.getByRole('radio',{name:'Nhẹ nhàng',exact:true}).waitFor();
   for(const theme of ['Simple','Midnight Blue']){
    await page.getByRole('radio',{name:theme,exact:true}).check();const incoming=await page.locator('[data-incoming]').evaluate(e=>getComputedStyle(e).background);
    for(const tone of ['Nổi bật','Nhẹ nhàng']){
     await page.getByRole('radio',{name:tone,exact:true}).check();const vivid=tone==='Nổi bật';await page.waitForFunction(v=>document.documentElement.dataset.adminChatBubbles===v,vivid?'vivid':'soft');
     const c=await page.locator('[data-outgoing]').evaluate(e=>({background:getComputedStyle(e).background,color:getComputedStyle(e).color}));assert.equal(c.color,vivid?'rgb(255, 255, 255)':'rgb(22, 62, 104)');assert(c.background.includes(vivid?'linear-gradient':'rgb(234, 243, 255)'));
     assert.equal(await page.locator('[data-incoming]').evaluate(e=>getComputedStyle(e).background),incoming,'incoming untouched');assert.equal(await page.locator('[data-photo-shell]').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)','photos unframed');
     assert.notEqual(await page.locator('[data-photo-stamp]').evaluate(e=>getComputedStyle(e).color),'rgb(238, 234, 255)','photo time uses canvas metadata color');
     assert.equal(await page.locator('[data-caption]').evaluate(e=>getComputedStyle(e).color),c.color);assert.equal(await page.locator('[data-stamp]').evaluate(e=>getComputedStyle(e).color),vivid?'rgb(238, 234, 255)':'rgb(73, 106, 141)');
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no overflow');assert.equal(await page.getByRole('radio',{name:'Nổi bật',exact:true}).count(),1);
     if(width===390)await page.screenshot({path:path.join(out,theme==='Simple'?(vivid?'simple-vivid.png':'simple-soft.png'):(vivid?'dark-vivid.png':'dark-soft.png')),fullPage:true});
    }
   }
   await page.getByRole('radio',{name:'Nổi bật',exact:true}).check();await page.reload();await page.getByRole('radio',{name:'Nổi bật',exact:true}).waitFor();assert(await page.getByRole('radio',{name:'Nổi bật',exact:true}).isChecked(),'reload preserves choice');
   await page.getByRole('button',{name:'Đổi tài khoản thử'}).click();assert(await page.getByRole('radio',{name:'Nhẹ nhàng',exact:true}).isChecked(),'account isolation');await page.getByRole('button',{name:'Đổi tài khoản thử'}).click();assert(await page.getByRole('radio',{name:'Nổi bật',exact:true}).isChecked());
   const second=await context.newPage();await second.goto(origin);await second.getByRole('radio',{name:'Nhẹ nhàng',exact:true}).check();await page.waitForFunction(()=>document.documentElement.dataset.adminChatBubbles==='soft');
   await page.evaluate(()=>{localStorage.setItem('admin:chat-bubbles:v1:owner','invalid');dispatchEvent(new StorageEvent('storage',{key:'admin:chat-bubbles:v1:owner'}));});assert(await page.getByRole('radio',{name:'Nhẹ nhàng',exact:true}).isChecked(),'invalid choice normalizes');
   await page.evaluate(()=>{Storage.prototype.setItem=function(){throw new Error('Storage unavailable');};});await page.getByRole('radio',{name:'Nổi bật',exact:true}).check();assert(await page.getByRole('radio',{name:'Nổi bật',exact:true}).isChecked(),'storage failure retains session choice');assert.deepEqual(errors,[]);await context.close();
  }
  console.log('PASS real profile/provider/chat CSS: two styles in both themes at 320/390/1440, caption/stamp colors, unframed media, incoming unchanged, reload, account isolation, cross-tab, invalid and unavailable storage.');
 }finally{if(browser)await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
