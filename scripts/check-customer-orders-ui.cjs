/* eslint-disable @typescript-eslint/no-require-imports -- Real directory UI with synthetic HTTP/provider ports. */
const assert = require('node:assert/strict'), fs = require('node:fs/promises'), path = require('node:path'), http = require('node:http');
const esbuild = require('./lib/admin-fixture-esbuild.cjs');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
(async () => {
  const root = path.resolve(__dirname, '..');
  const entry = `import React from'react';import{createRoot}from'react-dom/client';import Contacts from'./src/domains/contacts/client/ContactDirectory';import Workspace from'./src/domains/contacts/client/DirectoryWorkspace';import Detail from'./src/domains/contacts/client/CustomerDetail';createRoot(document.getElementById('root')).render(location.pathname==='/admin/customers/c1'?<Detail customer={{id:'c1',name:'Nguyễn Văn An',phone:'0900123456',email:'an@example.invalid',address:'Hồ Chí Minh',ward:'Bến Nghé',district:'Quận 1',city:'TP HCM',createdAt:'2026-01-01T00:00:00Z',updatedAt:'2026-11-30T00:00:00Z',orderCount:12,totalOrderValue:102000000}} canUpdate={true} canReadOrders={!location.search.includes('restricted')}/>:<Workspace entries={[{href:'/admin/customers',label:'Khách hàng'}]} selected="/admin/customers"><Contacts kind="customers" canCreate={false} canUpdate={true}/></Workspace>);`;
  const bundle = await esbuild.build({stdin: {contents: entry, loader: 'tsx', resolveDir: root}, bundle: true, write: false, format: 'iife', jsx: 'automatic', plugins: [{name: 'ports', setup(build) {
    build.onResolve({filter: /^next\/navigation$|AppDialogProvider$|AppToastProvider$/}, args => ({path: args.path, namespace: 'ports'}));
    build.onLoad({filter: /.*/, namespace: 'ports'}, args => ({loader: 'tsx', resolveDir: root, contents: args.path === 'next/navigation' ? `export const useRouter=()=>({push(path){location.href=path;}});` : args.path.endsWith('AppDialogProvider') ? `const api={confirm:async()=>true};export const useAppDialog=()=>api;` : `const api={success(){},error(){}};export const useNotify=()=>api;`}));
  }}]});
  const css = (await require('postcss')([require('tailwindcss')({...require(path.join(root, 'tailwind.config.js')), content: [path.join(root, 'src/**/*.{ts,tsx}')], corePlugins: {preflight: true}})]).process(await fs.readFile(path.join(root, 'src/app/globals.css'), 'utf8'), {from: undefined})).css;
  const historyCalls = [];
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/admin/contacts' && req.method === 'POST') {let raw='';req.on('data',chunk=>raw+=chunk);req.on('end',()=>{const input=JSON.parse(raw);res.setHeader('Content-Type','application/json');res.end(JSON.stringify({item:{...input,updatedAt:'2026-11-30T04:00:00Z'}}));});return;}
    if (url.pathname === '/api/admin/contacts') {
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({items: [{id: 'c1', name: 'Nguyễn Văn An', phone: '0900123456', email: null, address: 'Hồ Chí Minh', updatedAt: '2026-11-30T00:00:00Z', orderCount: 12, totalOrderValue:102000000}, {id: 'c2', name: 'Nguyễn Văn An — khách khác', phone: '0900123456', email: null, address: 'Hà Nội', updatedAt: '2026-11-30T00:00:00Z', orderCount: 0, totalOrderValue:0}], total: 2, page: 1, pageSize: 30}));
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
  const browser = await chromium.launch({headless: true});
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

    assert.deepEqual(errors, []);
    console.log('PASS customer directory: count/value columns, modal paging/empty/retry/Escape, actions, full detail/edit saved state, restricted sales, 320/390/768/1440, touch and zoom.');
  } finally {await browser.close(); await new Promise(resolve => server.close(resolve));}
})().catch(error => {console.error(error); process.exitCode = 1;});
