/* eslint-disable @typescript-eslint/no-require-imports -- Browser acceptance against real components and synthetic payment transport. */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
(async()=>{
 const {server}=await require('./unified-operations/fixture.cjs').createFixture();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});
 const output=process.env.UNIFIED_OPERATIONS_SCREENSHOTS||path.join(process.cwd(),'.generated/unified-operations');await fs.mkdir(output,{recursive:true});
 try{
  for(const width of [320,390,760,768,1440])for(const theme of ['simple','dark']){
   const page=await browser.newPage({viewport:{width,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);
   await page.goto(origin+'/admin/coordination/unpaid?area=technical&theme='+theme);
   const table=page.getByRole('table',{name:'Hồ sơ chưa thanh toán',exact:true});await table.getByRole('button',{name:'Xem khoản còn thiếu của SR-250926-000002',exact:true}).waitFor();
   const top=page.getByRole('navigation',{name:'Điều hướng quản trị',exact:true});assert.equal(await top.getByRole('link',{name:'Mua bán',exact:true}).count(),0);
   assert.equal(await top.getByRole('link',{name:'Vận hành',exact:true,includeHidden:true}).count(),1);
   assert.equal(await table.locator('tbody tr').count(),3,'one row per case despite multiple outstanding payments');
   const first=table.locator('tbody tr').first();await first.getByText('3 khoản',{exact:false}).waitFor();
   assert.equal(await table.locator('tbody tr').nth(1).getByText('USD',{exact:true}).count(),1,'currencies remain separate');
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow at '+width);
   if(width===390||width===1440)await page.screenshot({path:path.join(output,'unpaid-'+theme+'-'+width+'.png'),fullPage:true});
   await table.getByRole('button',{name:'Xem khoản còn thiếu của SR-250926-000002',exact:true}).click();const dialog=page.getByRole('dialog');await dialog.getByText('Lau dầu',{exact:true}).waitFor();assert.equal(await dialog.getByRole('table').locator('tbody tr').count(),3);
   const action=dialog.getByRole('link',{name:'Mở thanh toán TT-P1',exact:true});const target=new URL(await action.getAttribute('href'),origin);assert.equal(target.searchParams.get('view'),'payment-collection-flow');assert.equal(target.searchParams.get('flowPaymentDirection'),'OUT');assert.equal(target.searchParams.get('flowQuery'),'p1');
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'dialog fits at '+width);
   if(width===390||width===1440)await page.screenshot({path:path.join(output,'case-'+theme+'-'+width+'.png'),fullPage:true});
   await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
   await page.getByRole('search',{name:'Tìm hồ sơ chưa thanh toán',exact:true}).getByRole('searchbox').fill('Longines');await page.getByRole('button',{name:'Tìm',exact:true}).click();await table.getByRole('button',{name:'Xem khoản còn thiếu của SR-260726-000012',exact:true}).waitFor();assert.equal(await table.locator('tbody tr').count(),1);
   assert.deepEqual(errors,[]);await page.close();console.log('PASS merged navigation, grouped cases, debt currencies/directions, dialog, canonical payment links, search',width,theme);
  }
  const page=await browser.newPage({viewport:{width:1440,height:1000}});page.setDefaultTimeout(15000);
  await page.goto(origin+'/admin/coordination/unpaid?area=technical');const open=()=>page.getByRole('button',{name:'Xem khoản còn thiếu của SR-250926-000002',exact:true});await open().waitFor();await open().click();await page.getByRole('link',{name:'Mở thanh toán TT-P1',exact:true}).click();await page.waitForURL(/flowQuery=p1/);assert.equal(new URL(page.url()).searchParams.get('flowPaymentDirection'),'OUT');
  await page.goto(origin+'/admin/coordination/unpaid?area=technical');await open().waitFor();
  await page.request.post(origin+'/fixture/control',{data:{error:true}});await page.getByRole('button',{name:'Tải lại hồ sơ chưa thanh toán',exact:true}).click();await page.getByRole('alert').getByText(/Chưa tải được/).waitFor();assert.equal(await page.getByText('Không có hồ sơ chưa thanh toán phù hợp.',{exact:true}).count(),0,'read failure is not a paid/empty state');await page.request.post(origin+'/fixture/control',{data:{error:false}});await page.getByRole('button',{name:'Thử lại',exact:true}).click();await open().waitFor();
  await page.request.post(origin+'/fixture/settle',{data:{paymentId:'p1'}});await page.getByRole('button',{name:'Tải lại hồ sơ chưa thanh toán',exact:true}).click();await page.getByRole('table').getByText('2 khoản',{exact:false}).first().waitFor();assert.equal(await open().count(),1,'partial payment keeps the case');
  for(const paymentId of ['p2','in'])await page.request.post(origin+'/fixture/settle',{data:{paymentId}});await page.getByRole('button',{name:'Tải lại hồ sơ chưa thanh toán',exact:true}).click();await open().waitFor({state:'hidden'});assert.equal(await page.getByRole('table').locator('tbody tr').count(),2);
  const requests=(await (await page.request.get(origin+'/fixture/state')).json()).requests;assert(!requests.some(r=>r.path.startsWith('/api/')&&r.method!=='GET'),'unpaid surface never mutates financial records');
  await page.close();
  for(const role of ['order','task','service']){
   const p=await browser.newPage({viewport:{width:1440,height:1000}});await p.goto(origin+'/admin/coordination/operation?role='+role);const top=p.getByRole('navigation',{name:'Điều hướng quản trị',exact:true});await top.waitFor();
   if(role==='order')assert.equal(await top.getByRole('link',{name:'Vận hành',exact:true}).getAttribute('href'),'/admin/orders');
   if(role==='task')assert.equal(await p.getByRole('link',{name:/Chưa thanh toán/}).count(),0,'task read alone does not expose debt');
   if(role==='service'){await p.getByRole('link',{name:/Chưa thanh toán/}).waitFor();await p.getByRole('button',{name:'Vận chuyển',exact:true}).click();await p.getByRole('heading',{name:'Vận chuyển',exact:true}).waitFor();assert.equal(await p.getByRole('link',{name:/Chưa thanh toán/}).count(),0,'scope-specific permission does not expose another debt scope');}
   await p.close();
  }
  console.log('PASS payment deep link, recovery, partial/full settlement refresh and scope-specific navigation');
 }finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
