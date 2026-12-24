/* eslint-disable @typescript-eslint/no-require-imports -- Real components, synthetic records, no live mutations. */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
(async()=>{
 const root=process.cwd(),work=await require('./smoke-work-responsive-ui.cjs').buildFixture({sharedChat:true}),business=await require('./lib/mobile-business-fixture.cjs').buildMobileBusinessFixture();
 const css=(await require('postcss')([require('tailwindcss')({...require('../tailwind.config.js'),content:[path.join(root,'src/**/*.{ts,tsx}')]})]).process(await fs.readFile('src/app/globals.css','utf8'),{from:path.join(root,'src/app/globals.css')})).css+business.css+work.css;
 const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://fixture');if(u.pathname==='/app.js'){res.setHeader('Content-Type','text/javascript');return res.end(u.searchParams.has('work')?work.js:business.js);}if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({userId:'long',people:[],conversations:[],counts:{},items:[]}));}res.setHeader('Content-Type','text/html');res.end('<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'body{margin:0;font-family:Arial}*{box-sizing:border-box}</style><div id="root"></div><script src="/app.js'+(u.pathname.includes('personal-work')?'?work=1':'')+'"></script>');});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch(),output='.generated/mobile-work-polish';await fs.mkdir(output,{recursive:true});
 try{for(const width of[320,390,760,1440]){
  const p=await browser.newPage({viewport:{width,height:844},hasTouch:width<=760}),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin+'/admin/personal-work?full=1&section=work');await p.locator('[data-work-row]').first().waitFor();
  const create=p.getByRole('button',{name:'Tạo việc nhanh',exact:true});
  if(width<=760){
   await create.waitFor();assert.equal((await create.innerText()).trim(),'');const geometry=await create.evaluate(e=>{const r=e.getBoundingClientRect();return {w:r.width,h:r.height,radius:getComputedStyle(e).borderRadius};});assert.equal(geometry.w,48);assert.equal(geometry.h,48);assert.equal(geometry.radius,'50%');
   const shared=p.locator('[data-work-row]').filter({has:p.getByRole('button',{name:/^Chia sẻ CV-23:/})});assert.equal(await shared.locator('[class*=desktopShareAvatar]').isVisible(),false);await shared.getByText('Long · chia sẻ',{exact:true}).waitFor();await shared.getByRole('button',{name:/^Chia sẻ CV-23:/}).click();await p.getByRole('group',{name:'Thông tin thêm CV-23',exact:true}).waitFor();await p.keyboard.press('Escape');
   if(width===390){await p.mouse.move(0,800);await p.evaluate(()=>document.activeElement?.blur());await p.waitForTimeout(360);await p.screenshot({path:output+'/work-list.png'});}
   await p.getByRole('button',{name:'Bộ lọc và thao tác',exact:true}).click();const fields=p.locator('[class*=mobileFilterFields] label');assert.equal(await fields.count(),3);const tops=await fields.evaluateAll(es=>es.map(e=>e.getBoundingClientRect().top));assert.ok(Math.max(...tops)-Math.min(...tops)<2,'three filters share one row');
   await p.getByRole('combobox',{name:'Trạng thái công việc',exact:true}).selectOption('OVERDUE');await p.getByRole('combobox',{name:'Phạm vi công việc',exact:true}).selectOption('MINE');if(width===390)await p.screenshot({path:output+'/work-filters.png'});await p.keyboard.press('Escape');
   await create.click();await p.getByRole('textbox',{name:'Tên công việc',exact:true}).waitFor();await p.keyboard.press('Escape');
  }else{assert.equal(await create.isVisible(),false);assert.equal(await p.locator('[data-work-row] [class*=desktopShareAvatar]').first().isVisible(),true);}
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await p.goto(origin+'/admin/services/technician?create=1');const intake=p.getByRole('button',{name:'Tiếp nhận kỹ thuật',exact:true});
  if(width<=760){await intake.waitFor();assert.equal((await intake.innerText()).trim(),'');if(width===390)await p.screenshot({path:output+'/technical-list.png'});await intake.click();await p.getByRole('dialog',{name:'Tiếp nhận kỹ thuật',exact:true}).waitFor();await p.getByRole('button',{name:'Đóng',exact:true}).click();await p.getByRole('dialog',{name:'Tiếp nhận kỹ thuật',exact:true}).waitFor({state:'hidden'});}else assert.equal(await intake.isVisible(),false);
  await p.goto(origin+'/admin/services/technician');assert.equal(await p.getByRole('button',{name:'Tiếp nhận kỹ thuật',exact:true}).count(),0,'view-only users have no create entry');assert.deepEqual(errors,[]);await p.close();
 }console.log('PASS mobile work polish: text sharing/popup, one-row filters,48px icon-only create, technical permission/open/close, desktop retained;320/390/760/1440. Synthetic data.');}
 finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
