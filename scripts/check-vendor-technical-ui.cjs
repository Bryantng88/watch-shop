/* eslint-disable @typescript-eslint/no-require-imports -- Exercise real vendor/staff components with controlled HTTP ports. */
const assert = require('node:assert/strict'), http = require('node:http'), path = require('node:path'), fs = require('node:fs/promises');
const esbuild = require('./lib/admin-fixture-esbuild.cjs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const root = path.resolve(__dirname, '..').replaceAll('\\','/');
(async () => {
  const entry = `import React from 'react';import{createRoot}from'react-dom/client';import Workspace from './src/domains/service/ui/vendor-portal/VendorTechnicalWorkspace';import Account from './src/domains/service/ui/vendor-portal/VendorTechnicalAccountPanel';import Review from './src/domains/service/ui/vendor-portal/VendorReportReview';import Detail from './src/domains/contacts/client/CustomerDetail';import Users from './src/app/(admin)/admin/users/_client/ListUser';import Login from './src/app/(admin)/login/_client/LoginForm';import VendorLogin from './src/domains/service/ui/vendor-portal/VendorLoginForm';import{ContactDirectoryTable}from './src/domains/contacts/ui/ContactDirectoryTable';
const report={version:0,instructions:'Thay pin và kiểm tra hoạt động.',progressNote:'',resolutionNote:'',proposedCost:null,status:'DRAFT',reviewNote:null,submittedAt:null};const base={watchTitle:'Seiko vintage',sku:'SK-01',reference:'SR-01',technicalDetailCatalogId:'battery',detail:'Thay pin',dueAt:'2026-12-10T03:00:00Z',issueVersion:'2026-12-07T03:00:00Z',finalCost:null,report};const data={details:[{id:'battery',area:'MOVEMENT',code:'BATTERY',name:'Thay pin'},{id:'case',area:'CASE',code:'SPA',name:'Spa vỏ'}],items:[{...base,id:'a',title:'Thay pin',stage:'PROCESSING'},{...base,id:'b',title:'Vệ sinh vỏ',stage:'WAITING_REVIEW',report:{...report,status:'SUBMITTED',version:1,proposedCost:150000,resolutionNote:'Đã xong'}},{...base,id:'c',title:'Sửa khóa',stage:'DONE',finalCost:140000,report:{...report,status:'ACCEPTED',version:2,proposedCost:150000}}],total:3,page:1,pageSize:25,q:'',view:'ACTIVE',vendorName:'Vendor thử nghiệm',counts:{active:2,waiting:1,done:1}};
const vendor={id:'v',name:'Vendor nhiều vai trò',phone:null,email:null,address:null,updatedAt:'2026-12-07T03:00:00.000Z',createdAt:'2026-12-07T03:00:00.000Z',role:'SUPPLIER',bankName:null,bankAcc:null,businessRoles:['TRADE','TECHNICAL'],isActive:true,isAuthorized:false};window.__requests=[];window.__refresh=0;window.__review={issueId:'a',title:'Thay pin',vendorName:'Vendor thử nghiệm',executionStatus:'IN_PROGRESS',issueVersion:base.issueVersion,finalCost:null,report:{...report,items:[],status:'SUBMITTED',version:1,proposedCost:150000,progressNote:'Đã thay pin',resolutionNote:'Kiểm tra hoạt động tốt'}};window.__account=null;
window.fetch=async(url,options={})=>{const method=options.method||'GET';if(method==='GET'&&String(url).includes('technical-insights')){window.__insightRequests=(window.__insightRequests||[]);window.__insightRequests.push(String(url));if(window.__insightError)return Response.json({error:'Không tải được thống kê'},{status:500});const sample=String(url).includes('group=');return Response.json({groups:window.__insightEmpty?[]:[{key:'SC:oil',name:'Lau dầu',currency:'VND',count:2,average:200000,minimum:100000,maximum:300000,latestAmount:300000,latestAt:'2026-12-08T00:00:00Z'}],total:window.__insightEmpty?0:sample?2:1,page:1,pageSize:sample?10:20,unclassified:1,unpriced:1,samples:[{id:'issue1',source:'TI',serviceRequestId:'sr1',reference:'SR-1',amount:100000,currency:'VND',completedAt:'2026-12-08T00:00:00Z'}]});}if(method==='GET')return Response.json(String(url).includes('technical-access')?{account:window.__account}:window.__review);const body=JSON.parse(options.body);window.__requests.push({url,method,body});if(String(url)==='/api/auth/login'||String(url)==='/api/vendor/auth/login'){await window.__captureLogin(body);return Response.json({user:{homePath:'/vendor/technical'}});}if(String(url)==='/api/admin/contacts')return Response.json({item:{...vendor,...body,updatedAt:new Date().toISOString()}});if(window.__fail)return Response.json({message:'Chưa xác nhận được kết quả. Tải lại để kiểm tra.'},{status:500});if(String(url).includes('technical-access')){window.__account={userId:'external',vendorId:'v',isActive:body.isActive??true,reconciliationEnabled:false,vendor:{reconciliationCustomerId:null,reconciliationCustomer:null},user:{roles:[],username:body.username||'vendor',email:null,name:'Vendor'}};return Response.json({account:window.__account});}if(String(url).includes('vendor-report')){window.__review={...window.__review,executionStatus:body.action==='accept'?'DONE':'IN_PROGRESS',finalCost:body.action==='accept'?window.__review.report.proposedCost:null,report:{...window.__review.report,status:body.action==='accept'?'ACCEPTED':'RETURNED',version:2}};}return Response.json({ok:true});};
const mode=new URLSearchParams(location.search).get('mode');if(mode==='progress')data.items[0].report={...report,items:[{technicalDetailCatalogId:'battery',name:'Thay pin',area:'MOVEMENT',cost:150000,completed:true,replacementPartCodes:[],source:'SHOP',isPrimary:true},{technicalDetailCatalogId:'case',name:'Spa vỏ',area:'CASE',cost:50000,completed:false,replacementPartCodes:[],source:'VENDOR',isPrimary:false}]};if(mode==='ineligible')vendor.businessRoles=['TRADE'];if(mode==='unstarted'){data.items[0].stage='READY';data.items[0].area='MOVEMENT';data.items[0].imageUrl='data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2240%22 height=%2240%22/%3E';data.details=[{id:'oil',area:'MOVEMENT',code:'OIL',name:'Lau dầu'},{id:'case',area:'CASE',code:'SPA',name:'Spa vỏ'}];}createRoot(document.getElementById('root')).render(mode==='vendor-login'?<VendorLogin/>:mode==='login'?<Login/>:(mode==='username-user'||mode==='storage-user')?<Users items={mode==='storage-user'?[{id:'owner',name:'Long',email:'owner@system.local',username:'long',collaboration:{manageGroups:true,quotaMb:0},roles:[{id:'r',name:'STAFF'}],isActive:true,createdAt:'2026-12-01T00:00:00Z',updatedAt:'2026-12-01T00:00:00Z'}]:[]} canManageCollaboration={mode==='storage-user'} roles={[{id:'r',name:'STAFF',description:null,permissions:[]}]} total={0} page={1} pageSize={20} totalPages={1} rawSearchParams={mode==='username-user'?{create:'1'}:{}} canCreate canUpdate canManageRoles/>:(mode==='roles'||mode==='ineligible'||mode==='insights')?<Detail customer={vendor} kind="vendors" canUpdate canReadOrders canManageTechnicalAccount canReadTechnicalInsights={mode==='insights'}/>:mode==='role-list'?<ContactDirectoryTable kind="vendors" items={[{...vendor,businessRoles:['TRADE','TECHNICAL','STRAP'],orderCount:3}]} canUpdate canReadTransactions pending={false} onDetail={()=>{}} onPreview={()=>{window.__preview=(window.__preview||0)+1}} onEdit={()=>{}}/>:mode==='account'?<Account vendorId="v" eligible/>:mode==='review'?<Review issueId="a"/>:<Workspace data={data}/>);`;
  const bundle = await esbuild.build({ stdin: { contents: entry, resolveDir: root, loader: 'tsx' }, bundle: true, jsx: 'automatic', format: 'iife', write: false, plugins: [{ name: 'vendor-fixture', setup(build) {
    const ports = {
      '@/domains/task/actions/task.actions': "export async function getOperationProjectionDeliveriesAction(){throw Error('Server action unavailable in vendor preview');}",
      '@/domains/shared/feedback/AppDialogProvider': 'export const useAppDialog=()=>({confirm:async()=>true})',
      '@/domains/shared/feedback/AppToastProvider': 'export const useNotify=()=>({success:()=>{}})',
      '@/domains/shared/feedback/read-ui-response': 'export const uiFeedbackMessage=(error,fallback)=>error?.message||fallback;export const readUiResponse=async(response,fallback)=>{const data=await response.json();if(!response.ok)throw Error(data.error||fallback);return data;}',
      '../ui/VendorTransactions': 'import React from "react";export const VendorTransactions=()=>React.createElement("div",{"data-fixture-transactions":true},"Giao dịch thử nghiệm")',
      './CustomerOrders': 'export const CustomerOrders=()=>null',
    };
    build.onResolve({ filter: /.*/ }, args => Object.hasOwn(ports,args.path)?{path:args.path,namespace:'contact-port'}:undefined);
    build.onLoad({ filter: /.*/, namespace:'contact-port' }, args => ({contents:ports[args.path],loader:'js',resolveDir:root}));
    build.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: 'navigation', namespace: 'vendor-port' }));
    build.onResolve({ filter: /^@\/domains\/shared\/ui\/admin-design-contract$/ }, () => ({ path: 'foundation', namespace: 'vendor-port' }));
    build.onLoad({ filter: /.*/, namespace: 'vendor-port' }, args => ({ loader: 'js', resolveDir: root, contents: args.path === 'navigation' ? 'export const useRouter=()=>({push:path=>window.__push=path,refresh:()=>window.__refresh++})' : `export {AdminPageCanvas,AdminPageHeader} from '${root}/src/domains/shared/ui/admin-design-contract/AdminPage.tsx';export {ADMIN_UI} from '${root}/src/domains/shared/ui/admin-design-contract/admin-ui.tokens.ts'` }));
  } }] });
  const js = bundle.outputFiles.find(file => file.path.endsWith('.js')).text;
  const css = (await require('postcss')([require('tailwindcss')({ ...require(path.join(root, 'tailwind.config.js')), content: [path.join(root, 'src/domains/service/ui/vendor-portal/*.tsx'), path.join(root, 'src/domains/contacts/client/*.tsx'), path.join(root, 'src/domains/shared/ui/admin-design-contract/*.tsx'), path.join(root, 'src/domains/shared/ui/signals/*.tsx')] })]).process('@tailwind base;@tailwind components;@tailwind utilities;', { from: undefined })).css;
  const server = http.createServer((_request, response) => { response.setHeader('content-type', 'text/html;charset=utf-8'); response.end('<meta name="viewport" content="width=device-width"><style>' + css + '</style><div id="root"></div><script>' + js + '</script>'); });
  await new Promise(resolve => server.listen(Number(process.env.VENDOR_TECHNICAL_PREVIEW_PORT || 0), '127.0.0.1', resolve));
  if(process.env.VENDOR_TECHNICAL_PREVIEW_PORT){console.log('Vendor UI fixture preview: http://127.0.0.1:'+server.address().port+'/?mode=unstarted');return;}
  let browser;
  try {
    browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}) });
    const page = await browser.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const url = 'http://127.0.0.1:' + server.address().port;
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: width===320?640:1000 }); await page.goto(url);
      await page.getByRole('button', { name: /Thay pin.*Seiko/ }).click();
      assert(await page.getByRole('button', { name: 'Báo hoàn tất', exact: true }).isDisabled());
      assert.equal(await page.evaluate(() => window.__requests.length), 0, 'missing result/cost must not submit');
      await page.getByLabel('Chi phí hạng mục 1 (VND)',{exact:true}).fill('1.5');
      await page.getByRole('button',{name:'Lưu cập nhật',exact:true}).click();
      await page.locator('dialog footer').getByRole('alert').waitFor();
      assert.equal(await page.evaluate(()=>window.__requests.length),0,'decimal input is rejected without silently changing the amount');
      await page.goto(url);await page.getByRole('button',{name:/Thay pin.*Seiko/}).click();

      await page.getByLabel('Cập nhật xử lý', { exact: true }).fill('Đã thay pin');
      await page.getByLabel('Kết quả / ghi chú thêm', { exact: true }).fill('Đã kiểm tra hoạt động');
      await page.getByLabel('Chi phí hạng mục 1 (VND)', { exact: true }).fill('150000');
      await page.getByRole('checkbox',{name:'Hoàn thành hạng mục 1',exact:true}).check();
      await page.getByRole('button',{name:'Thêm hạng mục',exact:true}).click();
      await page.getByLabel('Hạng mục 2',{exact:true}).selectOption('case');
      await page.getByLabel('Chi phí hạng mục 2 (VND)',{exact:true}).fill('50000');
      await page.getByRole('checkbox',{name:'Hoàn thành hạng mục 2',exact:true}).check();
      await page.locator('dialog footer').getByText('200.000',{exact:true}).waitFor();
      if (process.env.VENDOR_TECHNICAL_SCREENSHOT_DIR) { await fs.mkdir(process.env.VENDOR_TECHNICAL_SCREENSHOT_DIR, { recursive: true }); await page.screenshot({ path: path.join(process.env.VENDOR_TECHNICAL_SCREENSHOT_DIR, `vendor-report-${width}.png`), fullPage: true }); }
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no page overflow');
      const frame=await page.locator('dialog').boundingBox(),footer=await page.locator('dialog footer').boundingBox();
      assert(footer.y+footer.height<=await page.evaluate(()=>innerHeight) && footer.y>=frame.y,'footer stays in the viewport');
      assert.equal(await page.getByText(/Shop nghiệm thu cả phiếu/).count(),0,'vendor does not see shop acceptance instructions');
      assert.equal(await page.getByRole('button',{name:'Xác nhận nghiệm thu',exact:true}).count(),0);
      await page.getByLabel('Chi phí hạng mục 2 (VND)',{exact:true}).focus();
      assert.equal(await page.getByLabel('Chi phí hạng mục 2 (VND)',{exact:true}).inputValue(),'50000');
      await page.getByLabel('Kết quả / ghi chú thêm',{exact:true}).focus();
      assert.equal(await page.getByLabel('Chi phí hạng mục 2 (VND)',{exact:true}).inputValue(),'50.000');

      await page.getByRole('button', { name: 'Báo hoàn tất', exact: true }).click();
      await page.waitForFunction(() => window.__requests.length === 1 && window.__refresh === 1);
      await page.getByRole('dialog').waitFor({ state: 'hidden' });
      const command = await page.evaluate(() => window.__requests[0].body);
      assert.equal(command.action, 'submit'); assert.equal(command.proposedCost, 200000);assert.equal(command.items.length,2);assert.equal(command.items[1].cost,50000); assert.equal(command.createPayment, undefined); assert.equal(command.vendorId, undefined); assert.equal(command.actualCost, undefined);
      await page.getByRole('button', { name: /Vệ sinh vỏ.*Seiko/ }).click();
      await page.getByRole('dialog').waitFor();
      await page.getByRole('dialog').getByText('Đã xong',{exact:true}).waitFor();
      assert.equal(await page.getByRole('dialog').getByRole('textbox').count(),0,'submitted report is displayed as read-only text');
      assert.equal(await page.getByRole('button', { name: 'Báo hoàn tất', exact: true }).count(), 0);
      await page.getByRole('button', { name: 'Đóng hộp thoại', exact: true }).click();
      assert.equal(await page.getByRole('button', { name: /Nghiệm thu & chốt/ }).count(), 0);
    }
    for (const width of [390,1440]) {
      await page.setViewportSize({width,height:1000}); await page.goto(url+'?mode=roles');
      await page.getByRole('button',{name:'Tài khoản đăng nhập',exact:true}).click();
      const accountDialog=page.getByRole('dialog',{name:'Tài khoản đăng nhập · Vendor nhiều vai trò',exact:true});
      await accountDialog.getByLabel('Tên đăng nhập',{exact:true}).waitFor();
      assert(!page.url().includes('/admin/users'),'account management stays in vendor detail');
      await accountDialog.getByRole('button',{name:'Đóng hộp thoại',exact:true}).click();
      assert.equal(await page.getByRole('textbox',{name:'Tên đăng nhập',exact:true}).count(),0,'vendor business detail must not embed account creation');
      await page.getByRole('button',{name:'Sửa nhà cung cấp',exact:true}).click();
      await page.getByRole('checkbox',{name:'Kỹ thuật',exact:true}).check();
      await page.getByRole('checkbox',{name:'Dây',exact:true}).check();
      await page.getByLabel('Ngân hàng',{exact:true}).fill('Vietcombank');
      await page.getByLabel('Số tài khoản ngân hàng',{exact:true}).fill('001234567890');
      await page.getByRole('button',{name:'Lưu liên hệ',exact:true}).click();
      await page.waitForFunction(()=>window.__requests.some(request=>request.url==='/api/admin/contacts'));
      assert.deepEqual(await page.evaluate(()=>window.__requests[0].body.businessRoles),['TRADE','TECHNICAL','STRAP']);
      assert.equal(await page.evaluate(()=>window.__requests[0].body.bankAcc),'001234567890');
      await page.getByText('001234567890',{exact:true}).waitFor();
      await page.getByRole('button',{name:'Sửa nhà cung cấp',exact:true}).click();
      assert.equal(await page.getByLabel('Số tài khoản ngân hàng',{exact:true}).inputValue(),'001234567890');
      await page.getByRole('button',{name:'Hủy',exact:true}).click();
      await page.getByText('Mua bán · Kỹ thuật · Dây',{exact:true}).waitFor();
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(process.env.VENDOR_TECHNICAL_SCREENSHOT_DIR) await page.screenshot({path:path.join(process.env.VENDOR_TECHNICAL_SCREENSHOT_DIR,`vendor-detail-${width}.png`),fullPage:true});
    }
    await page.goto(url+'?mode=ineligible');
    await page.getByRole('button',{name:'Tài khoản đăng nhập',exact:true}).click();
    await page.getByRole('dialog').getByText('Cần quyền đối chiếu công nợ để cấp tài khoản cho vendor mua bán.',{exact:true}).waitFor();
    assert.equal(await page.getByRole('textbox',{name:'Tên đăng nhập',exact:true}).count(),0);
    assert.equal(await page.getByRole('button',{name:'Tạo tài khoản',exact:true}).count(),0);
    await page.goto(url+'?mode=role-list');
    await page.getByRole('columnheader',{name:'Vai trò',exact:true}).waitFor();
    await page.getByText('Mua bán · Kỹ thuật · Dây',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Xem 3 giao dịch của Vendor nhiều vai trò',exact:true}).waitFor();
    assert((await page.getByRole('button',{name:'Xem 3 giao dịch của Vendor nhiều vai trò',exact:true}).boundingBox()).height<=44,'transaction action stays on one line');
    const transactionAction=page.getByRole('button',{name:'Xem 3 giao dịch của Vendor nhiều vai trò',exact:true});
    assert.equal(await transactionAction.textContent(),'3 giao dịch');
    const appearance=await transactionAction.evaluate(element=>{const style=getComputedStyle(element);return {border:style.borderWidth,color:style.color,background:style.backgroundColor}});
    assert.deepEqual(appearance,{border:'0px',color:'rgb(29, 78, 216)',background:'rgba(0, 0, 0, 0)'});
    await transactionAction.hover();
    assert.equal(await transactionAction.evaluate(element=>getComputedStyle(element).textDecorationLine),'underline');
    await transactionAction.focus();await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(()=>window.__preview),1,'shared text action preserves keyboard preview callback');
    await page.goto(url+'?mode=username-user');
    await page.getByLabel('Tên đăng nhập',{exact:true}).fill('staff.user');
    assert.equal(await page.getByLabel('Email người dùng',{exact:true}).evaluate(input=>input.required),true);
    await page.getByLabel('Email người dùng',{exact:true}).fill('  STAFF.FIXTURE@gmail.com  ');
    await page.getByLabel('Mật khẩu (bắt buộc)',{exact:true}).fill('Fixture-only-staff-password');
    await page.getByRole('button',{name:'Tạo tài khoản',exact:true}).click();
    await page.waitForFunction(()=>window.__requests.some(request=>request.url==='/api/admin/users'));
    assert.equal(await page.evaluate(()=>window.__requests[0].body.username),'staff.user');
    assert.equal(await page.evaluate(()=>window.__requests[0].body.email),'staff.fixture@gmail.com');
    await page.goto(url+'?mode=username-user');await page.getByLabel('Email người dùng',{exact:true}).fill('staff@system.local');await page.getByLabel('Mật khẩu (bắt buộc)',{exact:true}).fill('Fixture-only-password');await page.getByRole('button',{name:'Tạo tài khoản',exact:true}).click();await page.getByText('Dùng email thật của người dùng, không dùng địa chỉ @system.local.',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>window.__requests.length),0);
    for(const width of [390,1440]) {
      await page.setViewportSize({width,height:900});await page.goto(url+'?mode=storage-user');
      const storageRow=page.getByRole('listitem').filter({has:page.getByRole('heading',{name:'Long',exact:true})});await storageRow.getByText('0 MB',{exact:true}).waitFor();if(width===1440)await page.getByText('Kho riêng',{exact:true}).waitFor();await page.getByText('Chưa cập nhật email thật',{exact:true}).waitFor();assert(!await page.getByText('owner@system.local',{exact:true}).count());
      await page.getByRole('button',{name:'Cấp hoặc đổi dung lượng cho Long',exact:true}).click();
      const quota=page.getByLabel('Dung lượng Kho riêng (MB)',{exact:true});await quota.waitFor();
      assert.equal(await quota.evaluate(input=>input===document.activeElement),true,'quota action focuses the quota field');
      await quota.fill('1024');await page.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();
      await page.waitForFunction(()=>window.__requests.some(request=>request.url==='/api/admin/users/owner'));
      assert.equal(await page.evaluate(()=>window.__requests.find(request=>request.url==='/api/admin/users/owner').body.collaboration.quotaMb),1024);assert.equal(await page.evaluate(()=>Object.hasOwn(window.__requests.find(request=>request.url==='/api/admin/users/owner').body,'email')),false,'quota-only edit preserves legacy login');
      await page.getByRole('button',{name:'Sửa Long',exact:true}).click();await page.getByLabel('Email người dùng',{exact:true}).fill('Long.Fixture@gmail.com');await page.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();await page.waitForFunction(()=>window.__requests.filter(request=>request.url==='/api/admin/users/owner').length===2);assert.equal(await page.evaluate(()=>window.__requests.filter(request=>request.url==='/api/admin/users/owner')[1].body.email),'long.fixture@gmail.com');
    }
    let loginCommand;
    await page.exposeFunction('__captureLogin',body=>{loginCommand=body;});
    await page.goto(url+'?mode=login');
    await page.getByLabel('Tên đăng nhập',{exact:true}).fill('vendor.user');
    await page.getByLabel('Mật khẩu',{exact:true}).fill('Fixture-only-vendor-password');
    await page.getByRole('button',{name:/Đăng nhập/,exact:true}).click();
    await page.waitForURL('**/vendor/technical');
    assert.equal(loginCommand.identifier,'vendor.user'); assert.equal(loginCommand.email,undefined);
    for(const width of [390,1440]) {
      await page.setViewportSize({width,height:900});await page.goto(url+'?mode=vendor-login');
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.getByLabel('Tên đăng nhập',{exact:true}).fill('external.vendor');
      await page.getByLabel('Mật khẩu',{exact:true}).fill('Fixture-only-password');
      await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
      await page.waitForURL('**/vendor/technical');
      assert.equal(loginCommand.identifier,'external.vendor');
    }
    await page.goto(url + '?mode=account');
    await page.getByLabel('Tên đăng nhập', { exact: true }).fill('vendor');
    assert.equal(await page.getByLabel('Email đăng nhập',{exact:true}).count(),0);
    await page.getByLabel('Mật khẩu đăng nhập', { exact: true }).fill('Fixture-only-vendor-password-2026');
    await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
    await page.getByRole('button', { name: 'Khóa truy cập', exact: true }).waitFor();
    assert.equal(await page.getByLabel('Mật khẩu mới (để trống nếu giữ nguyên)', { exact: true }).inputValue(), '');
    await page.getByRole('button', { name: 'Khóa truy cập', exact: true }).click();
    await page.getByRole('button', { name: 'Mở truy cập', exact: true }).waitFor();
    assert.equal(await page.evaluate(() => window.__requests.at(-1).body.isActive), false);
    await page.goto(url+'?mode=unstarted');
    const unstartedRow=page.getByRole('table',{name:'Phiếu kỹ thuật được giao',exact:true}).getByRole('row').filter({hasText:'Thay pin'});assert(await unstartedRow.getByText('Chưa xử lý',{exact:true}).isVisible());await unstartedRow.getByRole('button',{name:/Thay pin.*Seiko/}).click();
    await page.getByRole('dialog').waitFor();
    await page.getByLabel('Hạng mục 1',{exact:true}).selectOption('oil');
    assert.equal(await page.getByRole('option',{name:'Spa vỏ',exact:true}).count(),1);
    await page.getByRole('button',{name:'Lưu cập nhật',exact:true}).click();
    await page.waitForFunction(()=>window.__requests.length===1);
    assert.equal(await page.evaluate(()=>window.__requests[0].body.items[0].technicalDetailCatalogId),'oil');
    assert.equal(await page.evaluate(()=>window.__requests[0].body.expectedWorkingDays),1);
    await page.goto(url + '?mode=review');
    assert.equal(await page.getByLabel('Chi phí shop chốt (VND)', { exact: true }).count(),0);
    await page.getByRole('button', { name: 'Xác nhận nghiệm thu', exact: true }).click();
    await page.getByText('Đã nghiệm thu: 150.000 ₫', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => window.__requests[0].body.actualCost), undefined);
    for(const width of [390,1440]){
      await page.setViewportSize({width,height:1000});await page.goto(url+'?mode=insights');
      await page.getByRole('table',{name:'Giá trung bình theo nghiệp vụ kỹ thuật',exact:true}).waitFor();
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      const insightSection=page.locator('section').filter({has:page.getByRole('heading',{name:'Chi phí kỹ thuật thực tế',exact:true})});
      assert.equal(await insightSection.getByRole('textbox').count(),0,'insight has no manual pricing editor');
      await page.getByRole('button',{name:'Xem 2 lượt Lau dầu (VND)',exact:true}).click();
      await page.getByRole('dialog',{name:'Hồ sơ tính giá · Lau dầu',exact:true}).waitFor();
      assert.equal(await page.getByRole('link',{name:'SR-1 · TI issue1',exact:true}).getAttribute('href'),'/admin/services/sr1/technical');
      await page.keyboard.press('Escape');await page.getByRole('dialog').waitFor({state:'hidden'});
      await page.getByLabel('Thời gian thống kê chi phí',{exact:true}).selectOption('3');
      await page.waitForFunction(()=>window.__insightRequests.at(-1).includes('period=3'));
      await page.evaluate(()=>window.__insightError=true);
      await page.getByLabel('Thời gian thống kê chi phí',{exact:true}).selectOption('6');await page.getByRole('alert').waitFor();
      await page.evaluate(()=>window.__insightError=false);await page.getByRole('button',{name:'Thử lại',exact:true}).click();
      await page.getByRole('table',{name:'Giá trung bình theo nghiệp vụ kỹ thuật',exact:true}).waitFor();
      await page.evaluate(()=>window.__insightEmpty=true);await page.getByLabel('Thời gian thống kê chi phí',{exact:true}).selectOption('all');
      await page.getByText('Chưa có dữ liệu chi phí thực tế theo nghiệp vụ trong thời gian này.',{exact:true}).waitFor();
    }
    assert.deepEqual(errors, []);
    for(const width of [390,1440]){await page.setViewportSize({width,height:1000});await page.goto(url+'/?mode=progress');const progress=page.getByRole('progressbar',{name:'Tiến độ Thay pin: 1/2 hạng mục hoàn thành',exact:true});await progress.waitFor();assert.equal(await progress.getAttribute('aria-valuenow'),'50');assert.equal(await page.getByRole('progressbar',{name:'Tiến độ Vệ sinh vỏ: 1/1 hạng mục hoàn thành',exact:true}).getAttribute('aria-valuenow'),'100');assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'progress column does not overflow');if(process.env.VENDOR_TECHNICAL_SCREENSHOT_DIR)await page.screenshot({path:path.join(process.env.VENDOR_TECHNICAL_SCREENSHOT_DIR,`vendor-progress-${width}.png`),fullPage:true});}
    console.log('Vendor multi-role editor/list/detail and account discovery, mobile/desktop report, read-only submitted state, separate account/lock and staff acceptance browser checks passed.');
  } finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
