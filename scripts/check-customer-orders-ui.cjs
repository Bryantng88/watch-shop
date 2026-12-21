/* eslint-disable @typescript-eslint/no-require-imports -- Real directory UI with synthetic HTTP/provider ports. */
const assert = require('node:assert/strict'), fs = require('node:fs/promises'), path = require('node:path'), http = require('node:http');
const esbuild = require('./lib/admin-fixture-esbuild.cjs');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
(async () => {
  const root = path.resolve(__dirname, '..');
  const entry = `import React from'react';import{createRoot}from'react-dom/client';import Contacts from'./src/domains/contacts/client/ContactDirectory';import Workspace from'./src/domains/contacts/client/DirectoryWorkspace';import Detail from'./src/domains/contacts/client/CustomerDetail';const vendor=location.pathname.startsWith('/admin/vendors'),kind=vendor?'vendors':'customers';const common={phone:'0900123456',email:'an@example.invalid',address:'Hồ Chí Minh',createdAt:'2026-01-01T00:00:00Z',updatedAt:'2026-11-30T00:00:00Z'};const record=vendor?{...common,id:'v1',name:'Nhà cung cấp mẫu',role:'BOTH',isActive:true,isAuthorized:false,bankName:'Ngân hàng mẫu',bankAcc:'12345'}:{...common,id:'c1',name:'Nguyễn Văn An',ward:'Bến Nghé',district:'Quận 1',city:'TP HCM',orderCount:12,totalOrderValue:102000000};createRoot(document.getElementById('root')).render(location.pathname==='/admin/customers/c1'||location.pathname==='/admin/vendors/v1'?<Detail customer={record} kind={kind} canUpdate={true} canReadOrders={!location.search.includes('restricted')}/>:<Workspace entries={[{href:'/admin/customers',label:'Khách hàng'},{href:'/admin/vendors',label:'Nhà cung cấp'}]} selected={'/admin/'+kind}><Contacts kind={kind} canCreate={false} canUpdate={true} canReadTransactions={true}/></Workspace>);`;

  const bundle = await esbuild.build({stdin: {contents: entry, loader: 'tsx', resolveDir: root}, bundle: true, write: false, format: 'iife', jsx: 'automatic', plugins: [{name: 'ports', setup(build) {
    build.onResolve({filter: /^next\/navigation$|^@\/domains\/task\/actions\/task\.actions$|AppDialogProvider$|AppToastProvider$/}, args => ({path: args.path, namespace: 'ports'}));
    build.onLoad({filter: /.*/, namespace: 'ports'}, args => ({loader: 'tsx', resolveDir: root, contents: args.path === '@/domains/task/actions/task.actions' ? `export async function getOperationProjectionDeliveriesAction(){throw Error('Server action unavailable in customer orders preview');}` : args.path === 'next/navigation' ? `export const useRouter=()=>({push(path){location.href=path;}});` : args.path.endsWith('AppDialogProvider') ? `const api={confirm:async()=>true};export const useAppDialog=()=>api;` : `const api={success(){},error(){}};export const useNotify=()=>api;`}));
  }}]});
  const css = (await require('postcss')([require('tailwindcss')({...require(path.join(root, 'tailwind.config.js')), content: [path.join(root, 'src/**/*.{ts,tsx}')], corePlugins: {preflight: true}})]).process(await fs.readFile(path.join(root, 'src/app/globals.css'), 'utf8'), {from: undefined})).css;
  const historyCalls = [];
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/admin/contacts' && req.method === 'POST') {let raw='';req.on('data',chunk=>raw+=chunk);req.on('end',()=>{const input=JSON.parse(raw);res.setHeader('Content-Type','application/json');res.end(JSON.stringify({item:{...input,updatedAt:'2026-11-30T04:00:00Z'}}));});return;}
    if(url.pathname==='/api/admin/contacts'&&url.searchParams.get('kind')==='vendors'){
      res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({items:[{id:'v1',name:'Nhà cung cấp mẫu',phone:'0900123456',email:null,address:'TP HCM',updatedAt:'2026-11-30T00:00:00Z',role:'BOTH',isActive:true,orderCount:5,transactionCounts:{acquisitions:1,technicalIssues:1,consignments:2,services:1},totalOrderValue:null,orderCurrency:'VND'}],total:1,page:1,pageSize:30,viewCounts:{all:1,unpaid:1,paid:1}}));
    }
    if(url.pathname.includes('/contacts/vendors/')&&url.pathname.endsWith('/orders')){
      historyCalls.push(url.pathname+url.search);
      let items=['ACQUISITION','TECHNICAL_ISSUE','SERVICE','CONSIGNMENT','CONSIGNMENT'].map((kind,index)=>({id:kind==='CONSIGNMENT'?'kg-'+index:'same',kind,refNo:'GD-'+index,createdAt:'2026-11-30T00:00:00Z',status:kind==='CONSIGNMENT'?(index===4?'ACTIVE':'SOLD'):'POSTED',total:index===4?null:1000000,currency:'VND',settled:index<2,cancelled:false,direction:index===3?'IN':'OUT',paidAmount:index<2?1000000:index===2?250000:0,remainingAmount:index===4?null:index<2?0:index===2?750000:1000000,paymentCount:index<2?1:0,lastPaymentAt:index<2?'2026-11-30T00:00:00Z':null,href:kind==='CONSIGNMENT'?'/admin/consignments?id=kg-'+index:kind==='ACQUISITION'?'/admin/acquisitions?focus=a':'/admin/services/s/technical',title:kind==='CONSIGNMENT'?(index===3?'Gửi đối tác':'Nhận ký gửi'):kind==='TECHNICAL_ISSUE'?'Sửa khóa đồng hồ':'Seiko khách A'}));
      if(url.searchParams.get('source')&&url.searchParams.get('source')!=='all')items=items.filter(i=>i.kind===url.searchParams.get('source'));
      if(url.searchParams.get('direction')&&url.searchParams.get('direction')!=='all')items=items.filter(i=>i.direction===url.searchParams.get('direction'));
      if(url.searchParams.get('view')==='paid')items=items.filter(i=>i.settled);if(url.searchParams.get('view')==='unpaid')items=items.filter(i=>!i.settled);
      if(url.searchParams.get('q'))items=items.filter(i=>(i.title+' '+i.refNo).toLowerCase().includes(url.searchParams.get('q').toLowerCase()));
      const directionSummaries=['OUT','IN'].flatMap(direction=>{const rows=items.filter(i=>i.direction===direction);return rows.length?[{direction,currency:'VND',count:rows.length,total:rows.some(i=>i.total===null)?null:rows.reduce((n,i)=>n+i.total,0),paid:rows.reduce((n,i)=>n+i.paidAmount,0),remaining:rows.reduce((n,i)=>n+(i.remainingAmount||0),0),unpriced:rows.filter(i=>i.total===null).length,drafts:0}]:[];});
      const transactionCounts={acquisitions:items.filter(i=>i.kind==='ACQUISITION').length,technicalIssues:items.filter(i=>i.kind==='TECHNICAL_ISSUE').length,consignments:items.filter(i=>i.kind==='CONSIGNMENT').length,services:items.filter(i=>i.kind==='SERVICE').length};
      res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({total:items.length,page:1,pageSize:url.searchParams.get('mode')==='detail'?25:10,transactionCounts,directionSummaries,totalsByCurrency:[{currency:'VND',value:items.some(i=>i.total===null)?null:items.reduce((n,i)=>n+i.total,0)}],items}));
    }
    if (url.pathname === '/api/admin/contacts') {
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({viewCounts:{all:2,open:1,completed:1},items: [{id: 'c1', name: 'Nguyễn Văn An', phone: '0900123456', email: null, address: 'Hồ Chí Minh', updatedAt: '2026-11-30T00:00:00Z', orderCount: 12, totalOrderValue:102000000}, {id: 'c2', name: 'Nguyễn Văn An — khách khác', phone: '0900123456', email: null, address: 'Hà Nội', updatedAt: '2026-11-30T00:00:00Z', orderCount: 0, totalOrderValue:0}], total: 2, page: 1, pageSize: 30}));
    }
    if (url.pathname.includes('/orders')) {
      historyCalls.push(url.pathname + url.search);
      const page = Number(url.searchParams.get('page') || 1), empty = url.pathname.includes('/c2/');
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({total: empty ? 0 : 12, totalValue:empty?0:102000000, completed: 9, cancelled: 2, page, pageSize: 10, items: empty ? [] : Array.from({length: page === 1 ? 10 : 2}, (_, index) => {
        const n = (page - 1) * 10 + index + 1;
        return {id: `o${n}`, refNo: `OD-${n}`, createdAt: '2026-11-30T02:00:00Z', status: n === 2 ? 'CANCELLED' : 'COMPLETED', total: 8500000, itemCount: n === 1 ? 7 : 1, items: [{id: `line-${n}`, title: 'Seiko Tank Quartz mặt trắng — sản phẩm mẫu có tên dài', sku: 'SEI-001', quantity: 1, unitPrice: 8500000, subtotal: 8500000}]};
      })}));
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(`<meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><div id="root"></div><script>${bundle.outputFiles.find(file => file.path.endsWith('.js')).text}</script>`);
  });
  await new Promise(resolve => server.listen(process.env.CUSTOMER_ORDERS_LOCAL ? 4193 : 0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  if (process.env.CUSTOMER_ORDERS_LOCAL) {console.log(`Customer orders local: ${origin}`); return;}
  const browser = await chromium.launch({headless: true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
  try {
    const page = await browser.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({width, height: 1000}); await page.goto(origin);
      await page.getByRole('button', {name: 'Xem 12 đơn hàng của Nguyễn Văn An', exact: true}).waitFor();
      assert.equal(await page.getByRole('region',{name:'Đơn hàng của Nguyễn Văn An',exact:true}).count(),0,'history never expands inline');
      const before = historyCalls.length;
      await page.getByRole('button', {name: 'Xem 12 đơn hàng của Nguyễn Văn An', exact: true}).click();
      const panel = page.getByRole('region', {name: 'Đơn hàng của Nguyễn Văn An', exact: true});
      await panel.getByRole('link', {name: /OD-1 · Mở chi tiết đơn/, exact: true}).waitFor();
      assert.equal(historyCalls.length, before + 1, 'history is lazy');
      assert.equal(await panel.getByRole('list', {name: 'Đơn hàng của khách', exact: true}).locator(':scope > li').count(), 10);
      assert.match(await panel.innerText(), /12 đơn · 9 hoàn tất · 2 đã hủy/);
      assert.match(await panel.innerText(), /SKU: SEI-001/);
      assert.equal(await panel.getByRole('link', {name: 'Xem đủ 7 sản phẩm / dịch vụ'}).getAttribute('href'), '/admin/orders/o1');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await panel.getByRole('button', {name: 'Trang đơn sau'}).click();
      await panel.getByRole('link', {name: /OD-11 · Mở chi tiết đơn/, exact: true}).waitFor();
      assert.equal(await panel.getByRole('list', {name: 'Đơn hàng của khách', exact: true}).locator(':scope > li').count(), 2);
      await page.keyboard.press('Escape');
      await page.getByRole('button', {name: 'Xem 0 đơn hàng của Nguyễn Văn An — khách khác', exact: true}).click();
      await page.getByText('Khách hàng chưa có đơn hàng được liên kết.').waitFor();
      assert.equal(await page.getByRole('link', {name: /OD-11/}).count(), 0, 'same phone never keeps another customer history');
      await page.getByRole('button',{name:'Đóng xem nhanh'}).click();
      await page.getByRole('button', {name: 'Xem 12 đơn hàng của Nguyễn Văn An', exact: true}).click();
      await panel.getByRole('link', {name: /OD-1 · Mở chi tiết đơn/, exact: true}).waitFor();
      await fs.mkdir(path.join(root, '../customer-orders-screenshots'), {recursive: true});
      await page.screenshot({path: path.join(root, `../customer-orders-screenshots/${width}.png`), fullPage: true});
    }
    await page.goto(origin+'/admin/customers');
    const sidebar=page.getByRole('navigation',{name:'Đơn hàng khách hàng',exact:true}).filter({visible:true});
    await Promise.all([page.waitForResponse(response=>response.url().includes('view=open')&&response.status()===200),page.getByRole('button',{name:'Chưa hoàn tất',exact:false}).filter({visible:true}).click()]);
    await Promise.all([page.waitForResponse(response=>response.url().includes('sort=ordersDesc')&&response.status()===200),page.getByLabel('Sắp xếp theo số đơn',{exact:true}).selectOption('ordersDesc')]);
    assert.ok(await sidebar.isVisible());
    await page.getByRole('button',{name:'Tất cả',exact:false}).filter({visible:true}).click();
    await page.reload(); await page.getByRole('button', {name: 'Xem 12 đơn hàng của Nguyễn Văn An', exact: true}).waitFor();
    await page.route('**/api/admin/contacts/customers/c1/orders?*', route => route.fulfill({status: 500, contentType: 'application/json', body: JSON.stringify({error: 'Không tải được đơn hàng.'})}));
    await page.getByRole('button', {name: 'Xem 12 đơn hàng của Nguyễn Văn An', exact: true}).click();
    await page.getByRole('alert').filter({hasText: 'Không tải được đơn hàng.'}).waitFor();
    await page.unroute('**/api/admin/contacts/customers/c1/orders?*');
    await page.getByRole('button', {name: 'Thử lại', exact: true}).click();
    await page.getByRole('link', {name: /OD-1 · Mở chi tiết đơn/, exact: true}).waitFor();
    await page.evaluate(() => {document.documentElement.style.zoom = '2';});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const touch = await browser.newPage({viewport: {width: 390, height: 900}, hasTouch: true});
    await touch.goto(origin);
    const touchTrigger = touch.getByRole('button', {name: 'Xem 12 đơn hàng của Nguyễn Văn An', exact: true});
    await touchTrigger.waitFor();
    assert.ok((await touchTrigger.boundingBox()).height >= 44);
    await touch.close();
    await page.evaluate(()=>{document.documentElement.style.zoom='1';});
    await page.keyboard.press('Escape');
    await page.getByRole('button',{name:'Thao tác với Nguyễn Văn An',exact:true}).click();
    await page.getByRole('menuitem',{name:'Sửa',exact:true}).click();
    await page.getByRole('form',{name:'Sửa liên hệ'}).getByLabel('Tên liên hệ').fill('Tên đã sửa');
    await page.getByRole('button',{name:'Lưu liên hệ',exact:true}).click();
    await page.getByRole('form',{name:'Sửa liên hệ'}).waitFor({state:'detached'});
    await page.getByRole('button',{name:'Thao tác với Nguyễn Văn An',exact:true}).click();
    await page.getByRole('menuitem',{name:'Xem chi tiết',exact:true}).click();
    await page.getByRole('heading',{name:'Thông tin khách hàng',exact:true}).waitFor();
    assert.match(await page.locator('main').innerText(),/Bến Nghé/);
    await page.getByText(/102.000.000/).first().waitFor();
    assert.match(await page.locator('main').innerText(),/102.000.000/);
    await page.getByRole('button',{name:'Sửa khách hàng',exact:true}).click();
    await page.getByRole('form',{name:'Sửa liên hệ'}).getByLabel('Tên liên hệ').fill('Khách hàng đã cập nhật');
    await page.getByRole('button',{name:'Lưu liên hệ',exact:true}).click();
    await page.getByRole('heading',{level:1,name:'Khách hàng đã cập nhật',exact:true}).waitFor();
    await page.getByRole('button',{name:'Sửa khách hàng',exact:true}).click();
    assert.equal(await page.getByRole('form',{name:'Sửa liên hệ'}).getByLabel('Tên liên hệ').inputValue(),'Khách hàng đã cập nhật');
    await page.goto(origin+'/admin/customers/c1?restricted');
    await page.getByRole('heading',{name:'Thông tin khách hàng',exact:true}).waitFor();
    assert.equal(await page.getByRole('region',{name:'Đơn hàng của Nguyễn Văn An',exact:true}).count(),0);

    await page.goto(origin+'/admin/vendors');
    await page.getByRole('button',{name:'Xem 5 giao dịch của Nhà cung cấp mẫu',exact:true}).click();
    await page.getByRole('link',{name:/GD-0 · Mở giao dịch/,exact:true}).waitFor();
    assert.equal(await page.getByRole('table',{name:'Giao dịch nhà cung cấp',exact:true}).locator('tbody > tr').count(),5,'different owner kinds keep distinct keys');
    assert.match(await page.getByRole('region',{name:'Giao dịch của Nhà cung cấp mẫu',exact:true}).innerText(),/Chưa thanh toán/);
    const vendorRegion=page.getByRole('region',{name:'Giao dịch của Nhà cung cấp mẫu',exact:true});
    assert.match(await vendorRegion.innerText(),/1 phiếu nhập · 1 TI · 2 ký gửi · 1 dịch vụ/);
    assert.match(await vendorRegion.innerText(),/Thu từ đối tác/);assert.match(await vendorRegion.innerText(),/Chưa chốt giá trị/);
    assert.equal(await vendorRegion.getByRole('link',{name:/GD-3/}).getAttribute('href'),'/admin/consignments?id=kg-3');
    const paymentCell=ref=>vendorRegion.getByRole('table').locator('tbody > tr').filter({has:page.getByRole('link',{name:new RegExp(ref+' · Mở giao dịch')})}).locator('td').nth(1);
    assert.match(await paymentCell('GD-2').innerText(),/Đã trả 25%/);
    for(const [ref,color,background] of [['GD-0','rgb(4, 120, 87)','rgb(236, 253, 245)'],['GD-2','rgb(109, 40, 217)','rgb(245, 243, 255)'],['GD-3','rgb(194, 65, 12)','rgb(255, 247, 237)'],['GD-4','rgb(51, 65, 85)','rgb(241, 245, 249)']]){
      const badge=paymentCell(ref).locator('span[title]').first();
      const style=await badge.evaluate(el=>{const s=getComputedStyle(el);return {color:s.color,background:s.backgroundColor,weight:s.fontWeight,radius:s.borderRadius,height:el.getBoundingClientRect().height,shadow:s.boxShadow}});
      assert.equal(style.color,color);assert.equal(style.background,background);assert.equal(style.weight,'600');assert.equal(style.radius,'6px');assert.ok(style.height>=24);assert.equal(style.shadow,'none');
      assert.equal(await paymentCell(ref).locator('svg').count(),0,'payment badge has text without an icon');
    }
    await page.getByRole('button',{name:'Đóng xem nhanh',exact:true}).click();
    for(const width of [320,390]){await page.setViewportSize({width,height:844});await page.getByRole('button',{name:'Xem 5 giao dịch của Nhà cung cấp mẫu',exact:true}).click();await page.getByRole('region',{name:'Giao dịch của Nhà cung cấp mẫu',exact:true}).waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.getByRole('button',{name:'Đóng xem nhanh',exact:true}).click();}
    await page.setViewportSize({width:1440,height:1000});
    await page.getByRole('button',{name:'Chưa thanh toán',exact:false}).filter({visible:true}).click();
    await page.getByRole('button',{name:'Xem 5 giao dịch của Nhà cung cấp mẫu',exact:true}).waitFor();
    await page.getByRole('button',{name:'Thao tác với Nhà cung cấp mẫu',exact:true}).click();
    await page.getByRole('menuitem',{name:'Xem chi tiết',exact:true}).click();
    await page.getByRole('heading',{name:'Thông tin nhà cung cấp',exact:true}).waitFor();
    assert.match(await page.locator('main').innerText(),/Ngân hàng mẫu/);
    await page.getByRole('search',{name:'Lọc giao dịch nhà cung cấp',exact:true}).waitFor();
    const ledger=page.getByRole('table',{name:'Giao dịch nhà cung cấp',exact:true});await ledger.getByRole('columnheader',{name:'Còn lại',exact:true}).waitFor();
    assert.equal(await ledger.getByRole('columnheader').count(),6);assert.equal(await page.getByRole('region',{name:'Khoản trả nhà cung cấp',exact:true}).count(),1);assert.equal(await page.getByRole('region',{name:'Khoản thu từ đối tác',exact:true}).count(),1);
    assert.equal(await ledger.locator('..').evaluate(el=>getComputedStyle(el).maxHeight),'none','detail ledger uses natural page flow instead of the quick-view scroll box');
    await page.getByRole('combobox',{name:'Loại giao dịch',exact:true}).selectOption('TECHNICAL_ISSUE');await page.waitForFunction(()=>document.querySelector('table tbody')?.rows.length===1);
    assert.match(historyCalls.at(-1),/mode=detail/);assert.match(historyCalls.at(-1),/source=TECHNICAL_ISSUE/);assert.match(await ledger.innerText(),/Sửa khóa đồng hồ/);
    for(const width of [320,390,1440]){await page.setViewportSize({width,height:1000});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
    await page.getByRole('combobox',{name:'Loại giao dịch',exact:true}).selectOption('all');await page.waitForFunction(()=>document.querySelector('table tbody')?.rows.length===5);

    await page.getByRole('button',{name:'Sửa nhà cung cấp',exact:true}).click();
    await page.getByRole('form',{name:'Sửa liên hệ',exact:true}).getByLabel('Số điện thoại').fill('');
    await page.getByRole('button',{name:'Lưu liên hệ',exact:true}).click();
    await page.getByRole('form',{name:'Sửa liên hệ',exact:true}).waitFor({state:'detached'});
    assert.deepEqual(errors, []);
    console.log('PASS customer directory: count/value columns, modal paging/empty/retry/Escape, actions, full detail/edit saved state, restricted sales, 320/390/768/1440, touch and zoom.');
  } finally {await browser.close(); await new Promise(resolve => server.close(resolve));}
})().catch(error => {console.error(error); process.exitCode = 1;});
