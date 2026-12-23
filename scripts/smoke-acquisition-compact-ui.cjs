// Production form/share components; synthetic vendors, network and media only.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const esbuild = require('./lib/admin-fixture-esbuild.cjs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
(async () => {
  const root = path.resolve(__dirname, '..');
  const summaryModule={exports:{}};const summaryCode=esbuild.buildSync({entryPoints:[path.join(root,'src/domains/acquisition/client/form/acquisition-form.summary.ts')],bundle:true,platform:'node',format:'cjs',write:false}).outputFiles[0].text;new Function('module','exports',summaryCode)(summaryModule,summaryModule.exports);const summarize=summaryModule.exports.acquisitionWatchSummary;
  const blank={id:'blank',audienceSegment:'MEN',quickInput:'',aiHint:'',cost:'',salePrice:'',imageKey:null,imageUrl:null,tradeInSource:'EXTERNAL',sourceOrderItemId:null};
  assert.equal(summarize([blank]).total,0);assert.equal(summarize([blank]).complete,false);
  const six=Array.from({length:6},(_,i)=>({...blank,id:String(i),quickInput:'Watch '+i,cost:100,salePrice:200}));assert.equal(summarize([...six,blank]).total,6);assert(summarize(six).fields.every(field=>field.count===6));assert(summarize(six).complete);
  const invalid=summarize([blank,{...blank,id:'bad',imageKey:'image',quickInput:' Untitled watch 2 ',cost:NaN,salePrice:Infinity}]);assert.equal(invalid.total,1);assert(invalid.fields.every(field=>field.count===0&&field.rows[0]===2));assert.equal(summarize([{...blank,aiHint:'hint only'}]).total,1);

  const entry = `import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
import Form from './src/domains/acquisition/client/AcquisitionFormClient';import{ADMIN_DARK_COLORS}from'./src/domains/shared/ui/admin-design-contract/admin-ui.foundation';window.__setDark=()=>{document.documentElement.dataset.adminAppearance='dark';for(const[k,v]of Object.entries(ADMIN_DARK_COLORS))document.documentElement.style.setProperty('--admin-color-'+k,v);};
import Accessories from './src/domains/acquisition/client/AccessoryAcquisitionEntryClient';
import {AdminShellHeadingProvider} from './src/domains/shared/ui/admin-design-contract/AdminShellHeading';
import Edit from './src/domains/acquisition/ui/edit/AcquisitionEditModal';
import Money from './src/domains/acquisition/ui/shared/AcquisitionMoneyInput';
import {PersonalChecklistShare} from './src/domains/personal-work/ui/PersonalChecklistShare';
const vi={id:'vi',name:'Vi',email:'vi@example.invalid'};
function App(){const [shares,setShares]=useState([]);const [money,setMoney]=useState(2500000);const mode=new URLSearchParams(location.search).get('mode');
if(location.pathname.includes('/accessories/'))return <AdminShellHeadingProvider><Accessories vendors={[]} strapColors={[{id:'black',code:'BLACK',name:'Black',colorHex:'#000000'}]} canCreateWatches/></AdminShellHeadingProvider>;
if(mode==='edit')return <Edit open acquisitionId="fixture" canManage canViewFinancials onClose={()=>{}}/>;
if(mode==='money')return <><Money label="Số tiền" value={money} currency={new URLSearchParams(location.search).get('currency')||'VND'} onChange={v=>{setMoney(v);window.__amount=v}}/><button>Rời ô</button></>;
if(mode==='share')return <div style={{display:'flex',justifyContent:'flex-end',padding:32}}><PersonalChecklistShare users={[vi]} shares={shares} onSave={async next=>{window.__calls=(window.__calls||0)+1;await new Promise(r=>setTimeout(r,50));if(window.__fail)throw new Error('Không lưu được');window.__shares=next;setShares(next)}}/></div>;
return <AdminShellHeadingProvider><Form vendors={[{id:'vendor',name:'Vendor mẫu'}]} canApprove={false} canCreateAccessories canReadCustomers canCreateCustomers/></AdminShellHeadingProvider>;}
createRoot(document.getElementById('root')).render(<App/>);`;
  const mocks = {
    AppToastProvider: `const notify={success(){},warning(x){window.__warning=x},error(x){window.__error=x}};export const useNotify=()=>notify;`,
    AppProgressProvider: `const progress={show(){},hide(){},update(){}};export const useAppProgress=()=>progress;`,
    AppDialogProvider: `const dialog={confirm:async(input)=>{if(input.title==='Phiếu nhập còn thiếu thông tin'){window.__summaryDialogs=(window.__summaryDialogs||0)+1;if(window.__deferSummary)return new Promise(resolve=>window.__resolveSummary=resolve);return window.__summaryConfirm!==false;}return window.__interactivePreview?window.confirm(input.message):window.__confirmKindChange!==false;}};export const useAppDialog=()=>dialog;`,
    'strap.actions': `export const listStrapColorsAction=async()=>[];export const createQuickStrapColorAction=async()=>({id:'black',code:'BLACK',name:'Black',colorHex:'#000000'});`,
    'vendor.actions': `export const createQuickVendor=async()=>({id:'new',name:'New'});`,
    'operation-delivery.client': `export const waitForOperationProjectionDeliveries=async()=>{};`,
    MediaPickerInline: `export default function Picker({value,onChange}){window.__pickerRenders=(window.__pickerRenders||0)+1;window.__pickers=window.__pickers||{};window.__pickers[value]=onChange;return <button type="button" aria-label="Chọn ảnh">Ảnh</button>;}`,
    AcquisitionBulkImagePicker: `export default function Picker({onImport}){return <button type="button" onClick={()=>onImport([1,2,3].map(n=>({key:'media/men/inline/fixture-'+n+'.jpg',url:'/fixture.jpg'})))}>Chọn nhiều ảnh</button>;}`,
    AcquisitionCreatedDialog: `export default function Dialog({open}){return open?<p>Đã lưu phiếu mẫu</p>:null;}`,
  };
  const bundle = await esbuild.build({ stdin: { contents: entry, loader: 'tsx', resolveDir: root }, bundle: true, platform: 'browser', jsx: 'automatic', write: false,
    define: { 'process.env.NODE_ENV': '"production"' }, plugins: [{ name: 'fixture', setup(build) {
      build.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: 'navigation', namespace: 'fixture' }));
      build.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: `export const useRouter=()=>({push(path){window.__route=path;if(window.__interactivePreview)location.href=path},refresh(){}});` }));
      build.onLoad({ filter: /\.(tsx?|jsx?)$/ }, args => {
        const key = Object.keys(mocks).find(name => args.path.replaceAll('\\','/').endsWith('/' + name + '.tsx') || args.path.replaceAll('\\','/').endsWith('/' + name + '.ts'));
        if (key) return { contents: mocks[key], loader: 'tsx' };
      });
    } }] });
  const css = process.env.ACQUISITION_PREVIEW_CSS ? await fs.readFile(process.env.ACQUISITION_PREVIEW_CSS, 'utf8') : '';
  const server = http.createServer((req, res) => {
    if (req.url === '/app.js') { res.setHeader('content-type', 'text/javascript'); res.end(bundle.outputFiles[0].text); }
    else { res.setHeader('content-type', 'text/html'); res.end(`<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}\nbody{margin:0;font-family:Arial,sans-serif}input,select,button{font:inherit}</style><div id="root"></div><script src="/app.js"></script>`); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', e => {errors.push(e.message);console.error(e.message)});
    let created, edited;
    await page.goto(origin);await page.getByRole('heading',{name:'Tạo phiếu nhập đồng hồ',exact:true}).waitFor();assert.equal(await page.getByRole('heading',{level:1}).count(),1);const kindNav=page.getByRole('navigation',{name:'Loại sản phẩm nhập',exact:true});assert.equal(await kindNav.getByRole('link',{name:'Đồng hồ',exact:true}).getAttribute('aria-current'),'page');await page.getByPlaceholder('VD: Seiko 5 7009 Automatic').first().fill('Draft watch');await page.evaluate(()=>window.__confirmKindChange=false);await kindNav.getByRole('link',{name:'Phụ kiện',exact:true}).click();assert.equal(await page.getByPlaceholder('VD: Seiko 5 7009 Automatic').first().inputValue(),'Draft watch');assert.equal(await page.evaluate(()=>window.__route),undefined);await page.evaluate(()=>window.__confirmKindChange=true);await kindNav.getByRole('link',{name:'Phụ kiện',exact:true}).click();assert.equal(await page.evaluate(()=>window.__route),'/admin/acquisitions/accessories/new');

    await page.route('**/api/admin/acquisitions/inline-submit', async route => { created = route.request().postDataJSON(); await route.fulfill({ json: { id: 'fixture' } }); });
    const detail = { id: 'fixture', refNo: 'PN-MẪU', status: 'DRAFT', audienceSegment: 'MEN', vendorName: 'Vendor mẫu', currency: 'VND', notes: '', totalAmount: 2500000, paidAmount: 0, unpaidAmount: 2500000,
      items: [{ id: 'watch', productType: 'WATCH', title: 'Seiko mẫu', quantity: 1, unitCost: 2500000, aiHint: '', imageKey: null, imageUrl: null }] };
    await page.route('**/api/admin/acquisitions/fixture/edit', async route => {
      if (route.request().method() === 'PUT') { edited = route.request().postDataJSON(); await route.fulfill({ json: { ok: true } }); }
      else await route.fulfill({ json: detail });
    });
    await page.goto(origin);
    await page.getByRole('combobox', { name: 'Vendor', exact: true }).selectOption('vendor');
    await page.getByRole('textbox', {name:'Tên đồng hồ 1',exact:true}).fill('Seiko mẫu');
    const cost = page.getByRole('textbox', { name: 'Giá nhập đồng hồ 1', exact: true });
    await cost.fill('2500');
    await page.getByRole('textbox', { name: 'Giá bán đồng hồ 1', exact: true }).fill('3200');
    assert.ok(await page.getByText('2.500.000 VND', { exact: true }).count());
    if (process.env.ACQUISITION_SCREENSHOT) await page.screenshot({ path: process.env.ACQUISITION_SCREENSHOT, fullPage: true });
    await page.getByRole('button', { name: 'Lưu phiếu nhập', exact: true }).click();
    await page.getByText('Đã lưu phiếu mẫu').waitFor();
    assert.equal(created.items[0].cost, 2500000); assert.equal(created.items[0].salePrice, 3200000);
    await page.goto(origin);await page.getByRole('combobox',{name:'Vendor',exact:true}).selectOption('vendor');
    for(let i=1;i<6;i++)await page.getByRole('button',{name:'Thêm đồng hồ',exact:true}).click();
    for(let i=1;i<=6;i++){await page.getByRole('textbox',{name:'Tên đồng hồ '+i,exact:true}).fill('Đồng hồ '+i);await page.getByRole('textbox',{name:'Giá nhập đồng hồ '+i,exact:true}).fill('1000');await page.getByRole('textbox',{name:'Giá bán đồng hồ '+i,exact:true}).fill('1500');}
    await page.getByRole('button',{name:'Thêm đồng hồ',exact:true}).click();
    for(const field of ['giá mua','giá bán','tiêu đề']){const metric=page.getByRole('progressbar',{name:'6/6 đồng hồ có '+field,exact:true});await metric.waitFor();assert.equal(await metric.getAttribute('aria-valuenow'),'100');}
    await fs.mkdir('.generated/acquisition-summary',{recursive:true});for(const width of [390,1280]){await page.setViewportSize({width,height:900});await page.locator('footer[aria-label="Thao tác tài liệu"]').scrollIntoViewIfNeeded();await page.screenshot({path:'.generated/acquisition-summary/complete-'+width+'.png'});}
    await page.getByRole('button',{name:'Lưu phiếu nhập',exact:true}).click();await page.getByText('Đã lưu phiếu mẫu').waitFor();assert.equal(created.items.length,6,'blank extra row excluded from recap and payload');assert.equal(await page.evaluate(()=>window.__summaryDialogs||0),0,'complete receipt follows current save flow directly');
    await page.goto(origin);await page.getByRole('combobox',{name:'Vendor',exact:true}).selectOption('vendor');await page.getByRole('button',{name:'Thêm đồng hồ',exact:true}).click();
    for(let i=1;i<=2;i++)await page.getByRole('textbox',{name:'Tên đồng hồ '+i,exact:true}).fill('Đồng hồ '+i);
    await page.getByRole('textbox',{name:'Giá nhập đồng hồ 1',exact:true}).fill('1000');await page.getByRole('textbox',{name:'Giá bán đồng hồ 1',exact:true}).fill('1500');
    await page.getByRole('progressbar',{name:'1/2 đồng hồ có giá mua',exact:true}).waitFor();await page.getByRole('progressbar',{name:'1/2 đồng hồ có giá bán',exact:true}).waitFor();
    const savedBeforeWarning=JSON.stringify(created);await page.evaluate(()=>{window.__deferSummary=true;const button=[...document.querySelectorAll('button')].find(node=>node.textContent.includes('Lưu phiếu nhập'));button.click();button.click();});await page.waitForFunction(()=>Boolean(window.__resolveSummary));assert.equal(await page.evaluate(()=>window.__summaryDialogs),1,'rapid clicks open one warning');await page.evaluate(()=>window.__resolveSummary(false));assert.equal(JSON.stringify(created),savedBeforeWarning,'cancel warning never saves');
    await page.getByText('Thiếu giá mua: đồng hồ #2.',{exact:true}).waitFor();await page.getByText('Thiếu giá bán: đồng hồ #2.',{exact:true}).waitFor();
    for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});if(width===1280)await page.evaluate(()=>window.__setDark());const footer=page.locator('footer[aria-label="Thao tác tài liệu"]');assert.equal(await footer.evaluate(el=>getComputedStyle(el).position),'static');await footer.scrollIntoViewIfNeeded();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:'.generated/acquisition-summary/missing-'+width+'.png'});}
    await page.evaluate(()=>{window.__deferSummary=false;window.__summaryConfirm=true;});await page.getByRole('button',{name:'Lưu phiếu nhập',exact:true}).click();await page.getByText('Đã lưu phiếu mẫu').waitFor();assert.equal(created.items.length,2,'optional missing prices retain the draft-save route after explicit warning consent');
    await page.route('**/api/admin/acquisitions/customers?q=*',route=>route.fulfill({json:{items:[{id:'customer',name:'Khách mẫu',phone:'0901234567',address:'Địa chỉ mẫu'}]}}));
    for(const width of [390,1280]) {
      await page.setViewportSize({width,height:900});await page.goto(origin);
      await page.getByLabel('Nguồn thu mua',{exact:true}).selectOption('CUSTOMER');
      assert.equal(await page.getByRole('combobox',{name:'Loại phiếu',exact:true}).inputValue(),'BUY_BACK');
      assert.equal(await page.getByRole('combobox',{name:'Vendor',exact:true}).count(),0);
      await page.getByRole('textbox',{name:'Tìm người bán',exact:true}).fill('0901');
      await page.getByRole('button').filter({hasText:/Khách mẫu.*0901234567/}).click();
      await page.getByRole('textbox',{name:'Tên đồng hồ 1',exact:true}).fill('Đồng hồ mua lại');
      await page.getByRole('textbox',{name:'Giá nhập đồng hồ 1',exact:true}).fill('2500');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await page.getByRole('button',{name:'Lưu phiếu nhập',exact:true}).click();await page.getByText('Đã lưu phiếu mẫu').waitFor();
      assert.equal(created.customerId,'customer');assert.equal(created.type,'BUY_BACK');assert.equal(created.vendorId,undefined);
      await page.goto(origin);await page.getByLabel('Nguồn thu mua',{exact:true}).selectOption('CUSTOMER');
      await page.getByRole('button',{name:'Thêm khách',exact:true}).click();
      await page.getByRole('textbox',{name:'Tên người bán',exact:true}).fill('Khách mới');
      await page.getByRole('textbox',{name:'Số điện thoại',exact:true}).fill('0902345678');
      await page.getByRole('textbox',{name:'Địa chỉ (tùy chọn)',exact:true}).fill('12 Đường mẫu');
      await page.getByRole('textbox',{name:'Tên đồng hồ 1',exact:true}).fill('Seiko mua lại');
      await page.getByRole('textbox',{name:'Giá nhập đồng hồ 1',exact:true}).fill('1500');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await fs.mkdir('.generated/customer-buyback',{recursive:true});await page.screenshot({path:'.generated/customer-buyback/form-'+width+'.png',fullPage:true});
      await page.getByRole('button',{name:'Lưu phiếu nhập',exact:true}).click();await page.getByText('Đã lưu phiếu mẫu').waitFor();
      assert.equal(created.newCustomer.name,'Khách mới');assert.equal(created.newCustomer.phone,'0902345678');assert.equal(created.customerId,undefined);assert.equal(created.vendorId,undefined);
    }
    await page.setViewportSize({width:1280,height:900});
    await page.goto(origin + '/?mode=quick');
    await page.getByRole('button',{name:'Chọn nhiều ảnh',exact:true}).click();
    const imagePreview=page.getByRole('button',{name:'Xem ảnh lớn',exact:true}).first();assert.equal(await imagePreview.getAttribute('data-admin-button'),'contextual');assert.equal(await imagePreview.evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');assert.equal(await imagePreview.locator('span').evaluate(el=>getComputedStyle(el).whiteSpace),'nowrap');await imagePreview.click();await page.getByAltText('Preview đồng hồ #1',{exact:true}).waitFor();await page.getByRole('button',{name:'Đóng ảnh lớn',exact:true}).click();
    const names=[1,2,3].map(n=>page.getByRole('textbox',{name:'Tên đồng hồ '+n,exact:true}));
    const initialRenders=await page.evaluate(()=>window.__pickerRenders);
    await names[0].pressSequentially('Seiko tự động',{delay:0});
    assert.equal(await names[0].inputValue(),'Seiko tự động');
    assert.equal(await names[1].inputValue(),'');
    assert.equal(await page.evaluate(()=>window.__pickerRenders),initialRenders,'typing must not rerender NAS pickers');
    let previewRequest,completePreview=false;
    await page.route('**/api/admin/acquisitions/quick-names',async route=>{previewRequest=route.request().postDataJSON();await route.fulfill({json:{ids:['job1','job2','job3']}})});
    await page.route('**/api/admin/acquisitions/quick-names?*',async route=>{await route.fulfill({json:{items:previewRequest.lines.map((line,i)=>({id:'job'+(i+1),line,status:completePreview?'APPLIED':'RUNNING',title:completePreview?'Seiko 5 7009 Automatic · mặt bạc · vỏ tròn':null,notes:[],error:null}))}})});
    await page.getByRole('button',{name:'Codex gợi ý tên',exact:true}).click();
    await page.waitForFunction(()=>document.querySelectorAll('[role=status]').length>=3);
    await names[0].fill('Tên mình vừa sửa');
    await page.getByRole('textbox',{name:'Giá nhập đồng hồ 1',exact:true}).fill('1500');
    await page.evaluate(()=>window.__pickers['media/men/inline/fixture-2.jpg']('media/men/inline/replaced.jpg'));
    completePreview=true;
    await page.getByText('Tên Codex đề xuất · Bạn có thể sửa lại.',{exact:true}).waitFor();
    assert.equal(await names[0].inputValue(),'Tên mình vừa sửa');assert.equal(await names[1].inputValue(),'');assert.equal(await names[2].inputValue(),'Seiko 5 7009 Automatic · mặt bạc · vỏ tròn');
    await page.getByRole('combobox',{name:'Vendor',exact:true}).selectOption('vendor');
    const previousCreated=JSON.stringify(created);
    await page.getByRole('button',{name:'Lưu phiếu nhập',exact:true}).click();
    assert.equal(await page.evaluate(()=>window.__warning?.title),'Chưa có tên sản phẩm');
    assert.equal(JSON.stringify(created),previousCreated,'blank watch name must not submit');
    await names[1].fill('Untitled watch 2');
    await page.getByRole('button',{name:'Lưu phiếu nhập',exact:true}).click();
    assert.equal(JSON.stringify(created),previousCreated,'placeholder watch name must not submit');
    await names[1].fill('Seiko thay ảnh');
    await page.getByRole('button',{name:'Lưu phiếu nhập',exact:true}).click();await page.getByText('Đã lưu phiếu mẫu').waitFor();
    assert.ok(!created.items[2].quickInput.includes('PN'));
    assert.equal(created.items[0].quickInput,'Tên mình vừa sửa');assert.equal(created.items[0].cost,1500000);assert.equal(created.items[1].imageKey,'media/men/inline/replaced.jpg');assert.equal(created.items[2].quickInput,'Seiko 5 7009 Automatic · mặt bạc · vỏ tròn');
    await page.goto(origin + '/?mode=edit');
    await page.getByRole('button', { name: 'Chỉnh thông tin', exact: true }).click();
    const editCost = page.getByRole('textbox', { name: 'Giá nhập Seiko mẫu', exact: true });
    await editCost.waitFor(); assert.equal(await editCost.inputValue(), '2500');
    await Promise.all([page.waitForResponse(response => response.url().endsWith('/fixture/edit') && response.request().method() === 'PUT'), page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click()]);
    assert.equal(edited.items[0].unitCost, 2500000); // Existing VND amounts never scale twice.
    await editCost.fill('2750,5');
    await Promise.all([page.waitForResponse(response => response.url().endsWith('/fixture/edit') && response.request().method() === 'PUT'), page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click()]);
    assert.equal(edited.items[0].unitCost, 2750500);
    await page.goto(origin + '/?mode=money');
    const money = page.getByRole('textbox', { name: 'Số tiền', exact: true });
    await money.fill('2,5'); assert.equal(await page.evaluate(() => window.__amount), 2500);
    await money.fill(''); assert.equal(await page.evaluate(() => window.__amount), '');
    await money.fill('12'); await money.fill('-5'); assert.equal(await page.evaluate(() => window.__amount), 12000);
    await money.fill('1e9'); assert.equal(await page.evaluate(() => window.__amount), 12000);
    await money.fill('999999999999999999'); assert.equal(await page.evaluate(() => window.__amount), 12000);
    await page.goto(origin + '/?mode=money&currency=USD');
    await money.fill('25.5'); assert.equal(await page.evaluate(() => window.__amount), 25.5);
    await page.goto(origin + '/?mode=share');
    await page.getByRole('button', { name: 'Chia sẻ đầu việc', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Chia sẻ đầu việc', exact: true });
    assert.equal(await dialog.getByRole('button', { name: 'Lưu chia sẻ' }).count(), 0);
    await dialog.getByRole('combobox', { name: 'Thêm người xem đầu việc' }).selectOption('vi');
    await page.waitForFunction(() => window.__shares?.length === 1);
    assert.equal(await page.evaluate(() => window.__shares[0].accessLevel), 'VIEWER');
    await dialog.getByRole('combobox', { name: 'Quyền đầu việc của Vi' }).selectOption('EDITOR');
    await page.waitForFunction(() => window.__shares[0].accessLevel === 'EDITOR');
    await page.evaluate(() => window.__fail = true);
    await dialog.getByRole('button', { name: 'Bỏ chia sẻ đầu việc với Vi' }).click();
    await dialog.getByRole('alert').waitFor();
    assert.equal(await dialog.getByRole('combobox', { name: 'Quyền đầu việc của Vi' }).inputValue(), 'EDITOR');
    await page.evaluate(() => window.__fail = false);
    await dialog.getByRole('button', { name: 'Bỏ chia sẻ đầu việc với Vi' }).click();
    await page.waitForFunction(() => window.__shares.length === 0);
    await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAttribute('aria-busy') === 'false');
    await page.keyboard.press('Escape'); await dialog.waitFor({state:'hidden'}); assert.equal(await dialog.count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Chia sẻ đầu việc', exact: true }).evaluate(el => el === document.activeElement), true);
    for (const width of [390, 768]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(origin);
      await cost.waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `form overflow at ${width}`);
      await page.goto(origin + '/?mode=share');
      await page.getByRole('button', { name: 'Chia sẻ đầu việc', exact: true }).click();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `share overflow at ${width}`);
    }
    assert.deepEqual(errors, []);
    console.log('PASS: six-watch recap and blank exclusion; incomplete price warning/cancel/continue; one dialog for rapid clicks; shared responsive document footer; real create/edit payloads in VND; prefilled edit unchanged; decimal, blank, invalid, overflow and USD; compact immediate sharing with default VIEWER, role change, failed revoke rollback, successful revoke and Escape focus; mobile/tablet no overflow.');
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });

