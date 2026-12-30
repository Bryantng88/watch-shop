/* eslint-disable @typescript-eslint/no-require-imports -- Production Next routing, Acquisition client/filters/table and Consignment list/filters; delayed data and row/edit/feedback ports are synthetic. */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{spawn}=require('node:child_process');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const root=path.resolve(__dirname,'..');
const run=(command,args,options)=>new Promise((resolve,reject)=>{const child=spawn(command,args,options);child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(Error(command+' exited '+code)));});
(async()=>{
 const fixture=await fs.mkdtemp(path.join(os.tmpdir(),'operations-route-loading-'));let server,browser;
 const write=async(file,source)=>{const target=path.join(fixture,file);await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target,source);};
 try{
  await fs.symlink(path.join(root,'node_modules'),path.join(fixture,'node_modules'),'dir');
  await write('package.json',JSON.stringify({private:true,name:'operations-route-loading-fixture'}));
  await write('ports/feedback.jsx',`"use client";export const useNotify=()=>({success(){},error(){},warning(){}});export const useAppDialog=()=>({confirm:async()=>false});export const useAppProgress=()=>({show(){},hide(){},update(){},setSteps(){}});`);
  await write('ports/edit.jsx',`"use client";export default function EditPort(){return null;}`);
  await write('ports/row.jsx',`"use client";export default function RowPort({item}){return <tr><td colSpan={7}>{item.refNo}</td></tr>;}`);
  const ports={
   '@/domains/shared/feedback/AppDialogProvider$':path.join(fixture,'ports/feedback.jsx'),
   '@/domains/shared/feedback/AppToastProvider$':path.join(fixture,'ports/feedback.jsx'),
   '@/domains/shared/feedback/AppProgressProvider$':path.join(fixture,'ports/feedback.jsx'),
   '@/domains/acquisition/ui/edit/AcquisitionEditModal$':path.join(fixture,'ports/edit.jsx'),
   './AcquisitionListRow$':path.join(fixture,'ports/row.jsx'),
  };
  // The fixture's pages/data are JavaScript; the repository CI separately checks production TypeScript.
  await write('next.config.js','module.exports={experimental:{externalDir:true,cpus:1},devIndicators:false,webpack(config){config.resolve.alias={...'+JSON.stringify(ports)+',...config.resolve.alias,"@":'+JSON.stringify(path.join(root,'src'))+'};return config;}};');
  const css=(await require('postcss')([require('tailwindcss')({...require(path.join(root,'tailwind.config.js')),content:[path.join(root,'src/**/*.{ts,tsx}')]})]).process(await fs.readFile(path.join(root,'src/app/globals.css'),'utf8'),{from:path.join(root,'src/app/globals.css')})).css;
  await write('app/globals.css',css);
  await write('app/layout.jsx','import "./globals.css";export default function Root({children}){return <html><body style={{margin:0,fontFamily:"Arial"}}>{children}</body></html>;}');
  await write('app/admin/layout.jsx',`import{AdminTopNavigation}from'@/app/(admin)/admin/_client/AdmidSideBar';import{OperationsNavigationProvider}from'@/domains/shared/ui/navigation/OperationsNavigationProvider';import{AdminButtonProvider}from'@/domains/shared/ui/admin-design-contract/AdminButton';export default function Layout({children}){return <AdminButtonProvider><OperationsNavigationProvider actor={{roles:['ADMIN'],permissions:[]}}><header data-fixture-shell><AdminTopNavigation user={{roles:['ADMIN'],permissions:[]}}/></header>{children}</OperationsNavigationProvider></AdminButtonProvider>;}`);
  await write('app/admin/loading.jsx',`export {default}from'@/app/(admin)/admin/loading';`);
  for(const area of ['orders','acquisitions','consignments']){
   await write('app/admin/'+area+'/page.jsx',`import TradingWorkspace from'@/domains/trading/client/TradingWorkspace';export const dynamic='force-dynamic';export default async function Page(){await new Promise(resolve=>setTimeout(resolve,2200));return <TradingWorkspace selected="/admin/${area}" entries={[]}><h2 data-fixture-page="${area}">${area}</h2></TradingWorkspace>;}`);
   const loading='src/app/(admin)/admin/'+area+'/loading.tsx';
   try{await fs.access(path.join(root,loading));await write('app/admin/'+area+'/loading.jsx',`export {default}from'@/app/(admin)/admin/${area}/loading';`);}catch{}
  }
  await write('app/admin/acquisitions/page.jsx',`import AcquisitionListClient from'@/domains/acquisition/client/AcquisitionListClient';export const dynamic='force-dynamic';export default async function Page({searchParams}){const query=await searchParams;await new Promise(resolve=>setTimeout(resolve,2200));const items=[{id:'fixture-1',refNo:'PN-FIXTURE-1',approvalStatus:'DRAFT',vendorName:'Vendor fixture',detailItems:[]},{id:'fixture-2',refNo:'PN-FIXTURE-2',approvalStatus:'DRAFT',vendorName:'Vendor fixture',detailItems:[]}];return <div data-fixture-page="acquisitions" data-fixture-query={JSON.stringify(query)}><AcquisitionListClient tradingEntries={[]} items={items} total={60} page={Number(query.page||1)} pageSize={20} totalPages={3} counts={{all:60,DRAFT:20,POSTED:40,CANCELLED:0}} vendors={[{id:'vendor-fixture',name:'Vendor fixture'}]} canManage={false} canViewFinancials={false}/></div>;}`);
  await write('app/admin/consignments/page.jsx',`import TradingWorkspace from'@/domains/trading/client/TradingWorkspace';import ConsignmentClient from'@/domains/consignment/ui/ConsignmentClient';export const dynamic='force-dynamic';export default async function Page({searchParams}){const query=await searchParams;await new Promise(resolve=>setTimeout(resolve,1200));const items=[{id:'consignment-fixture',refNo:'KG-FIXTURE',title:'Seiko — Hồ sơ ký gửi minh họa',watchId:'fixture-watch',vendorName:'Đối tác minh họa',direction:query.direction||'IN',status:query.status||'ACTIVE'}];const capabilities={create:false,edit:false,approve:false,cancel:false,paymentView:false,paymentCreate:false,paymentUpdate:false};return <div data-fixture-page="consignments" data-fixture-query={JSON.stringify(query)}><TradingWorkspace entries={[]} selected="/admin/consignments"><ConsignmentClient data={{items,total:60,page:Number(query.page||1),pageSize:20,canReadMoney:false,capabilities}}/></TradingWorkspace></div>;}`);
  await write('app/api/admin/payments/unpaid-cases/route.js','export async function GET(){return Response.json({allCount:2},{headers:{"Cache-Control":"no-store"}});}');
  const env={...process.env,NEXT_TELEMETRY_DISABLED:'1'},log=await fs.open(path.join(fixture,'build.log'),'w');
  try{await run(process.execPath,[require.resolve('next/dist/bin/next'),'build'],{cwd:fixture,env,stdio:['ignore',log.fd,log.fd]});}catch(error){console.error((await fs.readFile(path.join(fixture,'build.log'),'utf8')).slice(-10000));throw error;}finally{await log.close();}
  const port=await new Promise(resolve=>{const listener=http.createServer();listener.listen(0,'127.0.0.1',()=>{const p=listener.address().port;listener.close(()=>resolve(p));});});
  server=spawn(process.execPath,[require.resolve('next/dist/bin/next'),'start','-H','127.0.0.1','-p',String(port)],{cwd:fixture,env,stdio:'ignore'});
  const origin='http://127.0.0.1:'+port;let ready=false;for(let i=0;i<100;i++){try{if((await fetch(origin+'/admin/acquisitions')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}assert(ready);
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[],documents=[],counts=[],writes=[];
  const output=path.join(root,'.generated/unified-operations/route-loading');await fs.mkdir(output,{recursive:true});
  const capture=name=>page.screenshot({path:path.join(output,name+'.png')});
  const acquisitionQuery=patch=>page.waitForFunction(expected=>{const node=document.querySelector('[data-fixture-page="acquisitions"]');if(!node)return false;const query=JSON.parse(node.getAttribute('data-fixture-query'));return Object.entries(expected).every(([key,value])=>query[key]===value);},patch);
  const consignmentQuery=patch=>page.waitForFunction(expected=>{const node=document.querySelector('[data-fixture-page="consignments"]');if(!node)return false;const query=JSON.parse(node.getAttribute('data-fixture-query'));return Object.entries(expected).every(([key,value])=>value===null?!(key in query):query[key]===value);},patch);
  page.on('pageerror',error=>errors.push(error.message));page.on('request',req=>{if(!['GET','HEAD'].includes(req.method()))writes.push(req.url());if(req.isNavigationRequest()&&req.frame()===page.mainFrame())documents.push(req.url());if(req.url().includes('/api/admin/payments/unpaid-cases'))counts.push(new URL(req.url()).searchParams.get('area'));});
  await page.goto(origin+'/admin/acquisitions');await page.locator('[data-fixture-page=acquisitions]').waitFor();
  await page.evaluate(()=>{window.__documentToken='original-document';window.__shellNode=document.querySelector('[data-fixture-shell]');});
  const sidebar=()=>page.locator('[data-admin-pane=sidebar]');
  const separator=page.getByRole('separator',{name:'Điều chỉnh độ rộng menu vận hành',exact:true});await separator.press('ArrowRight');const width=await separator.getAttribute('aria-valuenow');
  const beforeDocuments=documents.length,beforeCount=counts.filter(area=>area==='order').length;
  await sidebar().getByRole('link',{name:'Đơn hàng',exact:true}).click();await page.getByRole('status',{name:'Đang tải nội dung',exact:true}).waitFor();
  assert(await sidebar().isVisible(),'loading an Order must retain the Operations sidebar');
  assert(await sidebar().getByRole('link',{name:'Đơn hàng',exact:true}).isVisible());assert(await sidebar().getByRole('link',{name:'Chờ xác minh',exact:true}).isVisible());
  assert.equal(await sidebar().getByRole('link',{name:'Chưa thu đủ',exact:true}).innerText(),'Chưa thu đủ','pending financial count remains unknown');
  assert.equal(await separator.getAttribute('aria-valuenow'),width,'pending route restores the same sidebar width');
  assert.equal(counts.filter(area=>area==='order').length,beforeCount,'loading frame never starts financial count reads');
  await page.locator('[data-fixture-page=orders]').waitFor();assert.equal(await page.evaluate(()=>window.__documentToken),'original-document');assert(await page.evaluate(()=>window.__shellNode===document.querySelector('[data-fixture-shell]')));assert.equal(documents.length,beforeDocuments,'Next route links do not request a new document');
  const beforeAcquisitionCount=counts.filter(area=>area==='acquisition').length;
  await sidebar().getByRole('link',{name:'Phiếu nhập',exact:true}).click();await page.getByRole('status',{name:'Đang tải nội dung',exact:true}).waitFor();
  assert(await sidebar().isVisible(),'incoming Acquisition keeps its sidebar while streaming');assert(await sidebar().getByRole('link',{name:'Đã nhập kho',exact:true}).isVisible());assert.equal(await separator.getAttribute('aria-valuenow'),width);assert.equal(counts.filter(area=>area==='acquisition').length,beforeAcquisitionCount,'Acquisition loading has no financial count request');await capture('acquisitions-pending-desktop');
  await page.locator('[data-fixture-page=acquisitions]').waitFor();await capture('acquisitions-ready-desktop');
  await sidebar().getByRole('link',{name:/^Nháp/}).click();await acquisitionQuery({status:'DRAFT'});assert(await sidebar().isVisible());assert.equal(await separator.getAttribute('aria-valuenow'),width);
  await page.getByRole('button',{name:/^Bộ lọc/}).click();await page.getByRole('combobox',{name:'Vendor',exact:true}).selectOption('vendor-fixture');await page.getByRole('combobox',{name:'Loại phiếu',exact:true}).selectOption('PURCHASE');await page.getByRole('button',{name:'Áp dụng',exact:true}).click();await acquisitionQuery({status:'DRAFT',vendorId:'vendor-fixture',type:'PURCHASE',page:'1'});
  const search=page.getByPlaceholder('Tìm mã phiếu, vendor hoặc item...', {exact:true});await search.fill('Seiko');await search.press('Enter');await acquisitionQuery({q:'Seiko',status:'DRAFT',vendorId:'vendor-fixture',type:'PURCHASE',page:'1'});
  await page.getByRole('link',{name:'Trang sau',exact:true}).click();await acquisitionQuery({q:'Seiko',status:'DRAFT',vendorId:'vendor-fixture',type:'PURCHASE',page:'2'});
  await page.goBack();await acquisitionQuery({q:'Seiko',status:'DRAFT',page:'1'});await page.goForward();await acquisitionQuery({q:'Seiko',status:'DRAFT',page:'2'});
  assert.equal(await page.evaluate(()=>window.__documentToken),'original-document');assert(await page.evaluate(()=>window.__shellNode===document.querySelector('[data-fixture-shell]')));assert.equal(documents.length,beforeDocuments,'Acquisition entry, real filters, search, pagination and history are same-document');await capture('acquisitions-filtered-desktop');
  await sidebar().getByRole('link',{name:'Ký gửi',exact:true}).click();await page.getByRole('status',{name:'Đang tải nội dung',exact:true}).waitFor();assert(await sidebar().isVisible(),'Consignment shares the same pending frame');await page.locator('[data-fixture-page=consignments]').waitFor();
  assert.equal(await sidebar().getByRole('navigation',{name:'Trạng thái ký gửi',exact:true}).count(),0);
  assert.equal(await sidebar().getByRole('navigation',{name:'Loại ký gửi',exact:true}).getByRole('link').count(),3);
  const consignmentStatus=page.getByRole('combobox',{name:'Trạng thái ký gửi',exact:true}),consignmentSearch=page.getByRole('textbox',{name:'Tìm hồ sơ ký gửi',exact:true});
  assert(await consignmentStatus.isVisible());assert((await consignmentStatus.locator('..').innerText()).includes('Tất cả trạng thái'),'visible selected caption');
  const outgoing=sidebar().getByRole('link',{name:'Gửi đối tác',exact:true});await outgoing.click();await consignmentQuery({direction:'OUT'});
  await consignmentSearch.fill('  Seiko  ');await consignmentSearch.press('Enter');await consignmentQuery({direction:'OUT',q:'Seiko'});
  await page.getByRole('button',{name:'Sau',exact:true}).click();await consignmentQuery({direction:'OUT',q:'Seiko',page:'2'});
  await consignmentStatus.selectOption('SOLD');await consignmentQuery({direction:'OUT',q:'Seiko',status:'SOLD',page:null});
  assert((await consignmentStatus.locator('..').innerText()).includes('Chờ quyết toán'));
  await consignmentSearch.fill('Omega');await consignmentSearch.press('Enter');await consignmentQuery({direction:'OUT',q:'Omega',status:'SOLD'});
  await page.goBack();await consignmentQuery({direction:'OUT',q:'Seiko',status:'SOLD'});await page.waitForFunction(()=>document.querySelector('[aria-label="Tìm hồ sơ ký gửi"]').value==='Seiko');
  await page.goForward();await consignmentQuery({direction:'OUT',q:'Omega',status:'SOLD'});assert.equal(await consignmentSearch.inputValue(),'Omega');
  await sidebar().getByRole('link',{name:'Nhận ký gửi',exact:true}).click();await consignmentQuery({direction:'IN',q:'Omega',status:'SOLD'});
  await consignmentStatus.selectOption('SETTLED');await consignmentQuery({direction:'IN',q:'Omega',status:'SETTLED'});
  await consignmentStatus.selectOption('');await consignmentQuery({direction:'IN',q:'Omega',status:null,page:null});assert.equal(new URL(page.url()).searchParams.has('status'),false);
  assert.equal(new URL(page.url()).searchParams.has('page'),false);await capture('consignments-compact-desktop');
  await page.setViewportSize({width:390,height:844});
  await sidebar().getByRole('combobox',{name:'Vận hành',exact:true}).selectOption('/admin/orders');await page.getByRole('status',{name:'Đang tải nội dung',exact:true}).waitFor();await sidebar().getByRole('combobox',{name:'Vận hành',exact:true}).waitFor({state:'visible',timeout:1000});assert(await page.getByRole('status',{name:'Đang tải nội dung',exact:true}).isVisible(),'native navigation must be visible before the pending route finishes');await page.locator('[data-fixture-page=orders]').waitFor();assert.equal(documents.length,beforeDocuments);
  await sidebar().getByRole('combobox',{name:'Vận hành',exact:true}).selectOption('/admin/acquisitions');await page.getByRole('status',{name:'Đang tải nội dung',exact:true}).waitFor();await sidebar().getByRole('combobox',{name:'Vận hành',exact:true}).waitFor({state:'visible',timeout:1000});assert(await page.getByRole('status',{name:'Đang tải nội dung',exact:true}).isVisible(),'native navigation must be visible before the pending route finishes');await capture('acquisitions-pending-mobile');await page.locator('[data-fixture-page=acquisitions]').waitFor();
  const status=sidebar().getByRole('combobox',{name:'Trạng thái phiếu nhập',exact:true}),posted=await status.getByRole('option',{name:/Đã nhập kho/}).getAttribute('value');await status.selectOption(posted);await acquisitionQuery({status:'POSTED'});assert.equal(await page.evaluate(()=>window.__documentToken),'original-document');assert.equal(documents.length,beforeDocuments);await capture('acquisitions-ready-mobile');
  await sidebar().getByRole('combobox',{name:'Vận hành',exact:true}).selectOption('/admin/consignments');await page.locator('[data-fixture-page=consignments]').waitFor();
  await page.getByRole('button',{name:'Tìm kiếm và lọc',exact:true}).click();await consignmentStatus.selectOption('SOLD');await consignmentQuery({status:'SOLD'});
  const direction=sidebar().getByRole('combobox',{name:'Loại ký gửi',exact:true}),incoming=await direction.getByRole('option',{name:'Nhận ký gửi',exact:true}).getAttribute('value');await direction.selectOption(incoming);await consignmentQuery({direction:'IN',status:'SOLD'});
  assert(await consignmentStatus.isVisible());assert((await consignmentSearch.boundingBox()).width>=180,'mobile search stays readable beside the status filter');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await capture('consignments-compact-mobile');
  assert.equal(await page.evaluate(()=>window.__documentToken),'original-document');assert(await page.evaluate(()=>window.__shellNode===document.querySelector('[data-fixture-shell]')));assert.equal(documents.length,beforeDocuments,'Consignment direction/status/search/history keep the document and main menu mounted');assert.deepEqual(writes,[],'list filtering is read-only');
  assert.deepEqual(errors,[]);console.log('PASS production Next Operations navigation: no document reload; Order/Acquisition/Consignment loading menus, saved width and mobile selects; real Acquisition client/filter/table search, vendor/type/status, pagination and Back/Forward retain query; real Consignment compact direction/status/search/history on desktop/mobile; no financial reads from loading frames or writes from filters');
 }finally{if(browser)await browser.close();if(server)await new Promise(resolve=>{const timer=setTimeout(()=>server.kill('SIGKILL'),3000);server.once('exit',()=>{clearTimeout(timer);resolve();});server.kill('SIGTERM');});await fs.rm(fixture,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
