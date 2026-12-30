/* eslint-disable @typescript-eslint/no-require-imports -- Real detail, menu, table and footer; isolated preview read data. */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),{chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
(async()=>{const{server}=await require('./watch-shell-totals/fixture.cjs').createFixture();await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});const out=path.join(process.cwd(),'.generated/watch-shell-totals');await fs.mkdir(out,{recursive:true});
try{
 for(const width of[320,390,768,1440,1920])for(const theme of['simple','dark']){
  const page=await browser.newPage({viewport:{width,height:1050}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/admin/watches/watch-fixture?theme='+theme);await page.locator('h1').filter({hasText:'Omega Seamaster'}).waitFor();
  const top=page.getByRole('navigation',{name:'Điều hướng quản trị',exact:true});await top.waitFor();
  const pane=page.locator('[data-admin-pane=sidebar]');assert.equal(await pane.getByRole('link',{name:'Đồng hồ',exact:true,includeHidden:true}).getAttribute('aria-current'),'page');
  const frame=page.locator('[data-detail-frame]');assert.equal(await frame.evaluate(e=>getComputedStyle(e).paddingLeft),'0px');assert.equal(await frame.evaluate(e=>getComputedStyle(e).paddingRight),'0px');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'detail overflow '+width);
  if(width===390||width===1440)await page.screenshot({path:out+'/detail-'+theme+'-'+width+'.png',fullPage:width>760});
  await page.getByRole('navigation',{name:'Breadcrumb'}).getByRole('link',{name:'Đồng hồ',exact:true}).click();
  const totals=page.getByRole('group',{name:'Tổng giá theo kết quả lọc',exact:true});await totals.getByText('Tổng giá bán:',{exact:true}).waitFor();assert((await totals.innerText()).includes('566.200.000,25'));assert((await totals.innerText()).includes('313.800.000,5'));
  assert((await totals.boundingBox()).x+(await totals.boundingBox()).width<=width,'totals stay within viewport');const initial=await totals.innerText();await page.getByRole('button',{name:'Trang sau',exact:true}).click();assert.equal(await totals.innerText(),initial,'paging retains complete filtered totals');assert((await page.getByText(/Trang 2\/6/).count())>0);
  await page.getByRole('searchbox',{name:'Tìm đồng hồ',exact:true}).fill('Seiko');await page.getByRole('searchbox',{name:'Tìm đồng hồ',exact:true}).press('Enter');await page.waitForFunction(()=>location.search.includes('q=Seiko'));await totals.getByText('7.000.000',{exact:true}).waitFor();assert((await totals.innerText()).includes('1/2 có giá'));assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'list footer fits '+width);
  if(width===390||width===1440)await page.screenshot({path:out+'/list-'+theme+'-'+width+'.png',fullPage:width>760});
  assert.deepEqual(errors,[]);await page.close();console.log('PASS detail product menus, available-width frame, full filtered totals/paging/search',width,theme);
 }
 const p=await browser.newPage({viewport:{width:1440,height:1050}});
 await p.goto(origin+'/admin/watches?restricted=1');const restricted=p.getByRole('group',{name:'Tổng giá theo kết quả lọc',exact:true});await restricted.getByText('Tổng giá bán:',{exact:true}).waitFor();assert.equal(await restricted.getByText('Tổng giá mua:',{exact:true}).count(),0);assert(!(await restricted.innerText()).includes('313.800.000'));
 for(const state of['pending','error','unknown']){await p.goto(origin+'/admin/watches?'+state+'=1');const group=p.getByRole('group',{name:'Tổng giá theo kết quả lọc',exact:true});await group.waitFor();assert(!(await group.innerText()).includes('566.200.000'));await group.getByText(state==='pending'?'Đang tính tổng giá…':'Chưa tải được tổng giá.',{exact:true}).waitFor();}
 await p.close();console.log('PASS restricted purchase totals and pending/unavailable states never show hidden/stale money');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});
