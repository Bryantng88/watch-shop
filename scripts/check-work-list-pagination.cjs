/* eslint-disable @typescript-eslint/no-require-imports -- Real work UI with synthetic page action transport. */
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {buildFixture}=require('./smoke-work-responsive-ui.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
(async()=>{
 const root=path.resolve(__dirname,'..'),built=await buildFixture();
 const css=(await require('postcss')([require('tailwindcss')({...require(path.join(root,'tailwind.config.js')),content:[path.join(root,'src/**/*.{ts,tsx}')],corePlugins:{preflight:true}})]).process(await fs.readFile(path.join(root,'src/app/globals.css'),'utf8'),{from:undefined})).css+'\n'+built.css;
 const server=http.createServer((req,res)=>{res.setHeader('content-type','text/html; charset=utf-8');res.end(`<meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}body{margin:0}</style><div id="root"></div><script>${built.js.replace(/<\/script/gi,'<\\/script')}</script>`)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const origin='http://127.0.0.1:'+server.address().port;
 await page.goto(origin+'/?full=1&pagination=1');
 await page.waitForFunction(()=>document.querySelectorAll('[data-work-row]').length===30);
 const list=page.locator('[data-work-scroll]');
 const initialHeight=await list.evaluate(el=>el.clientHeight);const bodyHeight=await page.evaluate(()=>document.documentElement.scrollHeight);assert.ok(initialHeight>=280&&initialHeight<=900,'workspace scroll owner fits inside viewport');assert.ok(await list.evaluate(el=>el.scrollHeight>el.clientHeight));
 const nav=page.getByRole('button',{name:'Hiển thị công việc',exact:true});
 const openView=async()=>{if(!await nav.isVisible())await page.getByRole('button',{name:/^(Tìm kiếm và lọc|Bộ lọc và thao tác)$/}).click();await nav.click();};
 const chooseView=async label=>{await openView();await page.getByRole('menuitem',{name:label,exact:true}).click();};
 await openView();
 for(const name of ['Hôm nay · 88','Tất cả · 88','Đã xong · 8'])assert.equal(await page.getByRole('menuitem',{name,exact:true}).isVisible(),true);
 await page.keyboard.press('Escape');
 await page.evaluate(()=>window.__pageFail=true);
 await list.evaluate(el=>{el.scrollTop=el.scrollHeight;});
 await page.getByRole('alert').filter({hasText:'Không tải được danh sách'}).waitFor();
 assert.equal(await page.locator('[data-work-row]').count(),30);
 await page.evaluate(()=>window.__pageFail=false);
 await page.getByRole('button',{name:'Thử lại',exact:true}).click();
 await page.waitForFunction(()=>document.querySelectorAll('[data-work-row]').length===60);
 await openView();assert.equal(await page.getByRole('menuitem',{name:'Tất cả · 88',exact:true}).isVisible(),true);await page.keyboard.press('Escape');assert.equal(await list.evaluate(el=>el.clientHeight),initialHeight);assert.ok(Math.abs(await page.evaluate(()=>document.documentElement.scrollHeight)-bodyHeight)<3);
 await list.evaluate(el=>{el.scrollTop=el.scrollHeight;});
 await page.waitForFunction(()=>document.querySelectorAll('[data-work-row]').length===88);
 const ids=await page.locator('[data-work-row]').evaluateAll(rows=>rows.map(row=>row.dataset.workRow));assert.equal(new Set(ids).size,88);
 const last=page.locator('[data-work-row]').last();await last.scrollIntoViewIfNeeded();const scroll=await page.evaluate(()=>scrollY);const listScroll=await list.evaluate(el=>el.scrollTop);
 await last.getByRole('button',{name:/^Mở CV/}).click();await page.getByRole('dialog').waitFor();
 await page.getByRole('button',{name:'Đóng',exact:true}).click();assert.equal(await page.locator('[data-work-row]').count(),88);assert.ok(Math.abs(await page.evaluate(()=>scrollY)-scroll)<100);assert.ok(Math.abs(await list.evaluate(el=>el.scrollTop)-listScroll)<3);
 // Refresh keeps all loaded pages, rather than collapsing to the first 30.
 await page.evaluate(()=>{window.__fixture={...window.__fixture,items:[...window.__fixture.items]};window.__renderFixture();});
 await page.waitForFunction(()=>window.__actions.filter(x=>x.name==='loadPersonalWorkPageAction').length>=7);
 await page.getByText('Đã hiển thị 88 công việc',{exact:true}).waitFor();
 await chooseView('Đã xong · 8');await page.waitForFunction(()=>document.querySelectorAll('[data-work-row]').length===8);assert.equal(await list.evaluate(el=>el.scrollTop),0);
 await page.evaluate(()=>window.__pageDelay=400);
 await chooseView('Tất cả · 88');
 await chooseView('Đã xong · 8');
 await page.waitForTimeout(600);assert.equal(await page.locator('[data-work-row]').count(),8);
 await page.setViewportSize({width:390,height:844});await page.getByRole("link",{name:"Công việc",exact:true}).first().click();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.ok(await list.evaluate(el=>el.clientHeight<=window.innerHeight));
 for(const width of [390,320]){
  await page.setViewportSize({width,height:844});await page.goto(origin+'/?view=list&pagination=1');await page.waitForFunction(()=>document.querySelectorAll('[data-work-row]').length===30);
  const pane=page.getByRole('list',{name:'Công việc',exact:true}),height=await pane.evaluate(el=>el.clientHeight),documentHeight=await page.evaluate(()=>document.documentElement.scrollHeight);
  assert.ok(height>=280&&height<=680);await pane.evaluate(el=>{el.scrollTop=el.scrollHeight;});await page.waitForFunction(()=>document.querySelectorAll('[data-work-row]').length===60);
  assert.equal(await pane.evaluate(el=>el.clientHeight),height);assert.ok(Math.abs(await page.evaluate(()=>document.documentElement.scrollHeight)-documentHeight)<3);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 // Preloaded rows paint without any initial page action, even if that action fails.
 await page.addInitScript(()=>{window.__pageFail=true;window.__pageDelay=700;});
 await page.goto(origin+'/?full=1&pagination=1&preloaded=1');if(page.viewportSize().width<=760)await page.getByRole('link',{name:'Công việc',exact:true}).first().click();await page.waitForFunction(()=>document.querySelectorAll('[data-work-row]').length===30);await page.waitForTimeout(150);
 assert.equal(await page.evaluate(()=>(window.__actions||[]).filter(x=>x.name==='loadPersonalWorkPageAction').length),0);
 assert.equal(await page.getByText(/^Đang tải (thêm )?công việc…$/).count(),0);
 await page.locator('[data-work-row]').first().getByRole('button',{name:/^Mở CV/}).click();await page.getByRole('dialog').waitFor();await page.waitForTimeout(100);
 assert.equal(await page.evaluate(()=>(window.__actions||[]).filter(x=>x.name==='loadPersonalWorkDetailAction').length),1);
 await page.getByRole('button',{name:'Đóng',exact:true}).click();
 // A link-only calendar snapshot must not trigger another list request.
 const calendarItems=await page.evaluate(()=>window.__fixture.items.map(item=>({...item,calendar:{...item.calendar,lastSyncedAt:new Date().toISOString()}})));
 let calendarReads=0;await page.route('**/api/admin/personal-work/calendar',route=>{calendarReads++;return route.fulfill({json:{items:calendarItems,events:[],lastSyncedAt:new Date().toISOString(),loadError:null}});});
 await page.evaluate(()=>{window.__fixture={...window.__fixture,calendar:{...window.__fixture.calendar,configured:true,connected:true}};window.__renderFixture();});
 await page.waitForTimeout(250);assert.equal(calendarReads,0,"Chat workspace does not poll the retired calendar pane");assert.equal(await page.evaluate(()=>(window.__actions||[]).filter(x=>x.name==='loadPersonalWorkPageAction').length),0);
 await page.goto(origin+'/?view=list&pagination=1&preloaded=1&tiny=1');await page.waitForFunction(()=>document.querySelectorAll('[data-work-row]').length===2);await page.waitForTimeout(100);assert.equal(await page.evaluate(()=>(window.__actions||[]).filter(x=>x.name==='loadPersonalWorkPageAction').length),0);assert.equal(await page.getByText(/^Đang tải (thêm )?công việc…$/).count(),0);
 // Non-preloaded fallback still presents just one initial loader/error/retry.
 await page.goto(origin+'/?view=list&pagination=1');await page.getByText('Đang tải công việc…',{exact:true}).waitFor();assert.equal(await page.getByText(/^Đang tải (thêm )?công việc…$/).count(),1);
 await page.getByRole('alert').filter({hasText:'Không tải được danh sách'}).waitFor();assert.equal(await page.getByRole('button',{name:'Thử lại',exact:true}).count(),1);
 await page.evaluate(()=>window.__pageFail=false);await page.getByRole('button',{name:'Thử lại',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('[data-work-row]').length===30);
 // Newest creation wins over continuous/overdue priority and recent edits, including load-more.
 const beforeSortRefresh=await page.evaluate(()=>{const count=window.__actions.filter(x=>x.name==='loadPersonalWorkPageAction').length;window.__pageDelay=200;window.__fullItems=window.__fullItems.map((item,i)=>({...item,workType:i===1?'CONTINUOUS':item.workType,dueAt:i===0?'2099-12-20T00:00:00Z':i===2?'2000-01-01T00:00:00Z':item.dueAt,updatedAt:i===87?new Date(Date.now()+1000).toISOString():item.updatedAt}));window.__fixture={...window.__fixture,items:window.__fullItems.map(item=>({...item,detailsLoaded:false}))};window.__renderFixture();return count;});
 await page.waitForFunction(count=>window.__actions.filter(x=>x.name==='loadPersonalWorkPageAction').length>count,beforeSortRefresh);
 await page.getByRole('button',{name:'Tải thêm',exact:true}).waitFor();
 assert.deepEqual(await page.locator('[data-work-row]').evaluateAll(rows=>rows.map(row=>row.dataset.workRow)),Array.from({length:30},(_,i)=>'paged-'+i),'newest-first first page');
 await page.getByRole('list',{name:'Công việc',exact:true}).evaluate(el=>{el.scrollTop=el.scrollHeight;});
 await page.waitForFunction(()=>document.querySelectorAll('[data-work-row]').length===60);
 assert.deepEqual(await page.locator('[data-work-row]').evaluateAll(rows=>rows.map(row=>row.dataset.workRow)),Array.from({length:60},(_,i)=>'paged-'+i),'newest-first order survives the cursor boundary');
 assert.deepEqual(errors,[]);console.log('PASS real work pagination: preloaded first paint with zero page actions, one detail read, calendar deduplication, single fallback loader, bounded internal scroll 30/60/88, exact full counts, automatic load, retry, no duplicates, filter races, refresh depth and detail scroll return; newest-first across priority/date/edit changes and cursor pages');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(error=>{console.error(error);process.exitCode=1;});
