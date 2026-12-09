/* eslint-disable @typescript-eslint/no-require-imports -- Local synthetic browser check. */
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const screenshots=process.env.CONTACT_STATUS_SCREENSHOT_DIR||path.resolve(__dirname,'../outputs/contact-status-local');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const {createPreviewServer}=require('./preview-contact-directory-local.cjs');
(async()=>{
 const server=await createPreviewServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
  const page=await browser.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await fs.mkdir(screenshots,{recursive:true});
  for(const width of [320,390,768,1440]){
   await page.setViewportSize({width,height:1000});await page.goto(`http://127.0.0.1:${server.address().port}/admin/status-review`);
   await page.getByRole('heading',{name:'Trạng thái · Mua bán & vận hành'}).waitFor();
   assert.equal(await page.getByRole('table').count(),7);
   for(const [state,bg] of [['READY','rgb(241, 245, 249)'],['HOLD','rgb(255, 251, 235)'],['SOLD','rgb(236, 253, 245)'],['CONSIGNED_TO','rgb(239, 246, 255)']]){
    assert.equal(await page.locator('[data-sale-badge-case="'+state+'"] > span').evaluate(el=>getComputedStyle(el).backgroundColor),bg,'sale badge palette is shared across list and detail');
   }
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`no page overflow at ${width}`);
   const payment=page.getByRole('table',{name:'Mẫu Thanh toán',exact:true});
   assert.match(await payment.innerText(),/Đã trả 35%/);assert.match(await payment.innerText(),/Chưa chốt giá trị/);
   const consignment=page.getByRole('table',{name:'Mẫu Ký gửi',exact:true});assert.match(await consignment.innerText(),/Đã bán · Chờ quyết toán/);assert.match(await consignment.innerText(),/Đã quyết toán/);
   const signals=page.getByRole('table').filter({hasNotText:/Phiếu nhập|Ký gửi/}).locator('tbody td:nth-child(2) > span');
   assert.ok(await signals.count()>20);
   for(const signal of await signals.all())assert.equal(await signal.evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)','no badge background');
   for(const [group,state] of [['Thanh toán','paid'],['Thanh toán','settled'],['Giao hàng','DELIVERED'],['TI','DONE'],['Vận hành','DONE'],['Service','COMPLETED']]){
    const row=page.getByRole('table',{name:'Mẫu '+group,exact:true}).locator('tbody tr[data-status="'+state+'"]');
    const signal=row.locator('td').nth(1).locator(':scope > span');
    assert.equal(await signal.evaluate(el=>getComputedStyle(el).color),'rgb(100, 116, 139)',`${group} completed text is neutral`);
    assert.equal(await signal.locator(':scope > span').first().evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)',`${group} completed state has no visible dot`);
   }
   for(const completed of await page.locator('[data-completion-case] > span').all()){
    assert.equal(await completed.evaluate(el=>getComputedStyle(el).color),'rgb(100, 116, 139)','completed detail/preview is neutral');
    assert.equal(await completed.evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)','completed detail/preview has no badge fill');
    assert.equal(await completed.locator('svg').count(),0,'completed detail/preview has no success icon');
   }
   for(const badge of await page.locator('[data-payment-badge-case] > span, [data-success-badge-case] > span').all()){
    assert.equal(await badge.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(236, 253, 245)','paid/settled badge keeps its soft success fill');
    assert.equal(await badge.evaluate(el=>getComputedStyle(el).color),'rgb(4, 120, 87)','paid/settled badge keeps semantic success text');
    assert.equal(await badge.locator('svg').count(),0,'payment badge remains text-only');
   }
   for(const attention of await page.locator('[data-attention-case] > span').all()){
    assert.notEqual(await attention.evaluate(el=>getComputedStyle(el).color),'rgb(100, 116, 139)','warnings and SOLD remain emphasized');
   }
   for(const signal of await page.getByRole('table',{name:'Mẫu Phiếu nhập',exact:true}).locator('tbody td:nth-child(2) > span').all())assert.equal(await signal.evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)','document lifecycle stays outside commercial badges');
   for(const row of await consignment.locator('tbody tr').all()){const commercial=['ACTIVE','SOLD','SETTLED'].includes(await row.getAttribute('data-status'));const bg=await row.locator('td:nth-child(2) > span').evaluate(el=>getComputedStyle(el).backgroundColor);assert.equal(bg!=='rgba(0, 0, 0, 0)',commercial,'only sale/settlement consignment states have badge fills');}
   const unpaid=payment.locator('tbody tr[data-status="unpaid"]').locator('td').nth(1).locator(':scope > span');
   assert.notEqual(await unpaid.locator(':scope > span').first().evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)','outstanding payments retain attention');
   await page.screenshot({path:path.join(screenshots,`status-rollout-${width}.png`),fullPage:true});
   await page.getByRole('button',{name:'Ký gửi',exact:true}).click();assert.equal(await page.getByRole('table').count(),1);
   await page.getByRole('button',{name:'Tất cả',exact:true}).click();assert.equal(await page.getByRole('table').count(),7);
  }
  assert.deepEqual(errors,[]);console.log('PASS status rollout: seven actual component families, mobile/tablet/desktop, no overflow, visible labels, plain signals, group filters.');
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
