/* eslint-disable @typescript-eslint/no-require-imports -- Actual work UI; isolated transport and sample data. */
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {buildFixture}=require('./smoke-work-responsive-ui.cjs'),{chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
(async()=>{
 const root=path.resolve(__dirname,'..'),built=await buildFixture();
 const css=(await require('postcss')([require('tailwindcss')({...require('../tailwind.config.js'),content:[path.join(root,'src/**/*.{ts,tsx}')]} )]).process(await fs.readFile(path.join(root,'src/app/globals.css'),'utf8'),{from:undefined})).css+built.css;
 const server=http.createServer((req,res)=>{
  if(req.url.startsWith('/api/admin/personal-work/')){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({items:[],canEdit:true,limit:20}));}
  res.setHeader('Content-Type','text/html;charset=utf-8');res.end(`<meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${css}</style><div id="root"></div><script>${built.js.replace(/<\/script/gi,'<\\/script')}</script>`);
 });await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const browser=await chromium.launch();
 try{for(const width of [320,390,1280]){
  const page=await browser.newPage({viewport:{width,height:900}}),errors=[];page.on('pageerror',error=>errors.push(error.message));page.setDefaultTimeout(12000);
  await page.goto('http://127.0.0.1:'+server.address().port+'/?view=list');await page.locator('[data-work-row=item-23]').waitFor();
  assert.equal(await page.evaluate(()=>(window.__actions||[]).filter(a=>a.name==='recordPersonalWorkViewedAction').length),0,'listing never marks viewed');
  await page.evaluate(()=>{const [vi,nam]=window.__fixture.availableUsers;window.__fixture={...window.__fixture,items:window.__fixture.items.map(item=>item.id==='item-23'?{...item,attachmentCount:2,sharedWith:[{user:vi,accessLevel:'VIEWER',firstViewedAt:'2026-12-03T03:00:00Z'},{user:nam,accessLevel:'EDITOR',firstViewedAt:null}]}:item)};window.__renderFixture();});
  const row=page.locator('[data-work-row=item-23]');await row.getByRole('button',{name:/^Ng\u01b0\u1eddi t\u1ea1o/}).click();const context=page.getByRole('group',{name:'Thông tin thêm CV-23',exact:true});await context.getByText('2 tệp đính kèm',{exact:true}).waitFor();await page.keyboard.press('Escape');await context.waitFor({state:'hidden'});await row.getByRole('button',{name:/^Mở CV-23:/}).click();
  const dialog=page.getByRole('dialog');await dialog.getByRole('button',{name:'Người nhận đã xem công việc',exact:true}).click();const panel=page.getByRole('group',{name:'Người nhận đã xem công việc',exact:true});await panel.getByText('Đã xem',{exact:true}).waitFor();await panel.getByText('Chưa xem',{exact:true}).waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(width<=760){
   const receipts=page.getByRole('dialog',{name:'Người nhận đã xem công việc',exact:true});
   await receipts.getByRole('button',{name:'Đóng hộp thoại',exact:true}).click();
   await receipts.waitFor({state:'hidden'});
  }else await dialog.getByRole('button',{name:'Người nhận đã xem công việc',exact:true}).click();
  await dialog.getByRole('button',{name:'Đóng',exact:true}).click();
  await page.evaluate(()=>{window.__fixture={...window.__fixture,items:window.__fixture.items.map(item=>item.id==='item-23'?{...item,access:'VIEWER',sharedWith:[]}:item)};window.__renderFixture();});
  assert.equal(await page.evaluate(()=>(window.__actions||[]).filter(a=>a.name==='recordPersonalWorkViewedAction').length),0,'owner never acknowledges for recipients');
  await row.getByRole('button',{name:/^Mở CV-23:/}).click();await page.waitForFunction(()=>(window.__actions||[]).some(a=>a.name==='recordPersonalWorkViewedAction'&&a.input==='item-23'));assert.equal(await dialog.getByRole('button',{name:'Người nhận đã xem công việc',exact:true}).count(),0,'recipient cannot inspect others receipts');
  assert.deepEqual(errors,[]);await page.close();
 }console.log('PASS viewed/attachments UI: no list acknowledgement; owner seen/unseen panel; recipient detail acknowledgement; attachment indicator; 320/390/1280px');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
