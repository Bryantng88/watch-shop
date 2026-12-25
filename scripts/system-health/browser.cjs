/* eslint-disable @typescript-eslint/no-require-imports -- Real components; unread state and incident resolution remain independent. */
const {createFixture}=require('./fixture.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
(async()=>{
 const {server,controls}=await createFixture();await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});
 try{
  await fs.mkdir('.generated/system-health-real',{recursive:true});
  for(const width of [390,1440])for(const theme of ['simple','dark']){
   const page=await browser.newPage({viewport:{width,height:1000}}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/admin/system/health?theme='+theme);
   await page.getByRole('heading',{name:'Tình trạng hệ thống',exact:true}).waitFor();
   assert.equal(await page.locator('details').count(),3);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   if(width===1440){
    const system=page.getByRole('navigation',{name:'Điều hướng quản trị'}).getByRole('link',{name:/System/});
    await system.locator('[data-unread-badge=dot]').waitFor();
    assert.equal(await system.locator('[data-unread-badge=dot]').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 91, 99)');
    assert.equal(await page.locator('[data-admin-pane=sidebar] [data-unread-badge=count]').textContent(),'3','unread incidents include a recovered incident');
   }
   await page.getByRole('button',{name:/Cần xử lý/}).click();assert.equal(await page.locator('details').count(),2);
   await page.getByRole('button',{name:/Đã phục hồi/}).click();assert.equal(await page.locator('details').count(),1);
   await page.locator('details summary').click();assert.equal(await page.locator('details[open]').count(),1);
   await page.getByRole('button',{name:/Tất cả/}).click();await page.getByLabel('Nhóm dịch vụ',{exact:true}).selectOption('website');
   assert.equal(await page.locator('details').count(),2);await page.getByLabel('Nhóm dịch vụ',{exact:true}).selectOption('all');
   await page.screenshot({path:'.generated/system-health-real/'+theme+'-'+width+'.png',fullPage:true});assert.deepEqual(errors,[]);await page.close();
  }
  assert.equal(controls.writes.length,0,'viewing/filtering never implicitly marks read or resolves incidents');
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  await page.goto(origin+'/admin/system/health');const badge=page.locator('[data-admin-pane=sidebar] [data-unread-badge=count]');await badge.waitFor();
  await page.getByRole('button',{name:/Cần xử lý/}).click();assert.equal(await page.locator('details').count(),2);
  await page.getByRole('button',{name:'Đánh dấu đã xem',exact:true}).click();await badge.waitFor({state:'hidden'});
  assert.equal(await page.locator('details').count(),2,'reading does not resolve or delete open incidents');
  assert.equal(controls.readRequests.length,1);assert.ok(controls.readRequests[0].readThrough);
  await page.reload();await page.getByRole('heading',{name:'Tình trạng hệ thống',exact:true}).waitFor();assert.equal(await badge.count(),0);
  assert.equal(await page.locator('details').count(),3,'read history remains after reload');
  await page.getByRole('button',{name:/Cần xử lý/}).click();controls.recover();
  await page.getByRole('button',{name:'Làm mới dữ liệu',exact:true}).click();await badge.waitFor();
  assert.equal(await badge.textContent(),'2','new recovery events are unread independently of incident resolution');
  assert.equal(await page.locator('details').count(),0,'the open-only filter reflects actual recovery');
  await page.getByRole('button',{name:/Tất cả/}).click();assert.equal(await page.locator('details').count(),3);
  await page.getByRole('button',{name:'Đánh dấu đã xem',exact:true}).click();await badge.waitFor({state:'hidden'});
  assert.equal(await page.locator('details').count(),3);assert.equal(controls.writes.length,2,'only explicit mark-seen clicks write');
  await page.close();const before=controls.healthCalls.length,denied=await browser.newPage();
  await denied.goto(origin+'/admin/system/health?denied');await denied.getByText('Không có quyền xem tình trạng hệ thống.',{exact:true}).waitFor();
  assert.equal(controls.healthCalls.length,before,'no summary request without system permission');await denied.close();
  console.log('PASS System UI at390/1440 Simple/Dark: shared red unread badges, explicit read/reload, unchanged incident history/status, new recovery unread state and permission gating');
 }finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
})().catch(error=>{console.error(error);process.exitCode=1;});
