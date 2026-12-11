/* eslint-disable @typescript-eslint/no-require-imports -- Real contact UI with an owned synthetic HTTP server. */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const {createPreviewServer}=require('./preview-contact-directory-local.cjs');
(async()=>{
 const server=await createPreviewServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin=`http://127.0.0.1:${server.address().port}`,browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  for(const width of [320,390,768,1440,1840])for(const kind of ['customers','vendors']){
   await page.setViewportSize({width,height:1000});await page.goto(`${origin}/admin/${kind}?access=full`);
   const table=page.getByRole('table',{name:`Danh sách ${kind==='customers'?'khách hàng':'nhà cung cấp'}`,exact:true});
   await table.getByRole('row').nth(1).waitFor();
   assert.deepEqual(await table.getByRole('columnheader').allTextContents(),kind==='customers'?['Khách hàng','Số đơn','Tổng giá trị','Tình trạng đơn','Điện thoại / Email','Địa chỉ','Thao tác']:['Nhà cung cấp','Vai trò','Giao dịch','Giá trị giao dịch','Thanh toán','Điện thoại / Email','Địa chỉ','Thao tác']);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`contained scrolling at ${width}/${kind}`);
   const text=await table.innerText();assert.match(text,kind==='customers'?/2 đơn chưa hoàn tất/:/Thanh toán một phần/);
   if(kind==='vendors'){assert.match(text,/Chưa chốt giá trị/);assert.match(text,/Cần đối chiếu/);assert.match(text,/Đã tất toán/);}
   if(width>=1440){
    const headers=await table.getByRole('columnheader').evaluateAll(cells=>cells.map(cell=>({x:cell.getBoundingClientRect().x,width:cell.getBoundingClientRect().width,align:getComputedStyle(cell).textAlign})));
    const countIndex=kind==='vendors'?2:1;
    assert.ok(headers[0].width>=180&&headers[0].width<=225);assert.equal(headers[countIndex].align,'right');assert.equal(headers[countIndex+1].align,'right');
    assert.ok(headers[countIndex].x-headers[0].x<(kind==='vendors'?360:230),'count stays close to identity and vendor roles');
   }
   await fs.mkdir(process.env.CONTACT_STATUS_SCREENSHOT_DIR||path.resolve(__dirname,'../outputs/contact-status-local'),{recursive:true});await page.screenshot({path:path.join(process.env.CONTACT_STATUS_SCREENSHOT_DIR||path.resolve(__dirname,'../outputs/contact-status-local'),`${kind}-${width}.png`),fullPage:true});
  }
  await page.setViewportSize({width:1440,height:1000});await page.goto(`${origin}/admin/customers?access=full`);
  await page.getByRole('button',{name:'Xem 3 đơn hàng của Nguyễn Minh An',exact:true}).click();await page.getByRole('dialog').getByRole('link',{name:/OD-M01-1/}).waitFor();await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Thao tác với Nguyễn Minh An',exact:true}).click();await page.getByRole('menuitem',{name:'Sửa',exact:true}).click();
  const form=page.getByRole('form',{name:'Sửa liên hệ',exact:true});await form.getByLabel('Tên liên hệ').fill('Nguyễn Minh An · đã sửa');await page.getByRole('button',{name:'Lưu liên hệ',exact:true}).click();await page.getByRole('button',{name:'Nguyễn Minh An · đã sửa',exact:true}).waitFor();
  await page.getByRole('searchbox',{name:'Tìm tên, điện thoại hoặc email',exact:true}).fill('Khánh Linh');await page.getByRole('button',{name:'Tìm',exact:true}).click();await page.waitForFunction(()=>document.querySelector('tbody')?.rows.length===1);
  await page.goto(`${origin}/admin/vendors?access=full`);await page.getByRole('button',{name:'Xem 2 giao dịch của Xưởng Đồng hồ Mẫu',exact:true}).click();await page.getByRole('table',{name:'Giao dịch nhà cung cấp',exact:true}).waitFor();await page.keyboard.press('Escape');
  await page.goto(`${origin}/admin/customers?access=limited`);const restricted=page.getByRole('table',{name:'Danh sách khách hàng',exact:true});await restricted.getByRole('row').nth(1).waitFor();assert.equal(await restricted.getByRole('columnheader').count(),4);
  const data=await page.evaluate(()=>fetch('/api/admin/contacts?kind=customers').then(r=>r.json()));assert.equal(data.items[0].transactionSummary,undefined);assert.equal(data.items[0].totalOrderValue,undefined);
  await page.evaluate(()=>document.documentElement.style.zoom='2');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log('PASS contact status tables: 320/390/768/1440/1840, semantic columns, alignment, empty/partial/unknown statuses, preview/edit/search, restricted payload and 200% zoom.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});

