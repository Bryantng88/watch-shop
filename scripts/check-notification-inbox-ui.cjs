/* eslint-disable @typescript-eslint/no-require-imports -- Real UI with isolated HTTP/router ports. */
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const esbuild=require('./lib/admin-fixture-esbuild.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
(async()=>{
 const root=path.resolve(__dirname,'..');
 const build=await esbuild.build({stdin:{contents:`import React from 'react';import{createRoot}from'react-dom/client';import Header from './src/app/(admin)/admin/_client/AdminTopBar';import Center from './src/domains/notification/ui/NotificationCenter';import{AdminShellHeadingProvider}from'./src/domains/shared/ui/admin-design-contract/AdminShellHeading';createRoot(document.getElementById('root')).render(<AdminShellHeadingProvider><Header title="Thông báo" user={{id:'fixture',name:'Long'}}/><Center userId="fixture"/></AdminShellHeadingProvider>);`,loader:'tsx',resolveDir:root},bundle:true,platform:'browser',jsx:'automatic',write:false,define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'ports',setup(b){
  b.onResolve({filter:/^next\/navigation$/},()=>({path:'router',namespace:'fixture'}));
  b.onResolve({filter:/\/AdminNavigationHistory$/},()=>({path:'history',namespace:'fixture'}));
  b.onResolve({filter:/\/AdminNavigationProfile$/},()=>({path:'profile',namespace:'fixture'}));
  b.onLoad({filter:/.*/,namespace:'fixture'},({path:port})=>({loader:'tsx',contents:port==='router'?`export const useRouter=()=>({push:path=>{window.routed=path}});`:port==='profile'?`export const useAdminNavigationProfile=()=>({profile:'simple'});`:`export const useAdminNavigationHistory=()=>({canGoBack:false,goBack(){}});`}));
 }}]});
 const css=await fs.readFile(process.env.NOTIFICATION_UI_CSS||'/tmp/notification-inbox.css','utf8');
 const server=http.createServer((_req,res)=>{res.setHeader('Content-Type','text/html; charset=utf-8');res.end(`<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body style="margin:0"><div id="root"></div><script>${build.outputFiles.find(f=>f.path.endsWith('.js')).text}</script></body></html>`);});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',error=>errors.push(error.message));
  const rows=Array.from({length:35},(_,i)=>({id:`n${i}`,type:'WORK_UPDATED',title:i===0?'CV-50 · Setup quán cà phê CàLab':`Công việc ${i}`,message:'Vi cập nhật “Lắp 3 Camera”: Đã lắp xong 2 camera.',priority:'NORMAL',isRead:false,createdAt:new Date(1700000000000-i).toISOString(),updatedAt:new Date(1700000000000-i).toISOString(),group:'Công việc',destination:'/admin/personal-work?item=w1&entry=e1',unavailableReason:null}));
  let failRead=false,failAll=false,failList=false,readCalls=0;
  await page.route('**/api/admin/notifications**',async route=>{
   const req=route.request(),url=new URL(req.url()),json=data=>route.fulfill({json:data}),unread=()=>rows.filter(row=>!row.isRead).length;
   if(url.pathname.endsWith('/read-all')){if(failAll)return route.fulfill({status:500,json:{message:'Chưa đánh dấu được.'}});rows.forEach(row=>row.isRead=true);return json({ok:true,userId:"fixture",unreadCount:unread()});}
   if(url.pathname.endsWith('/read')){readCalls++;if(failRead)return route.fulfill({status:500,json:{message:'Chưa lưu trạng thái đọc.'}});const body=req.postDataJSON();rows.find(row=>row.id===body.id).isRead=body.isRead;return json({ok:true,userId:"fixture",unreadCount:unread()});}
   if(url.searchParams.get('summary')==='1')return json({userId:'fixture',unreadCount:unread()});
   if(/\/n\d+$/.test(url.pathname)){const row=rows.find(row=>url.pathname.endsWith('/'+row.id));return json({...row,detailBody:'Nội dung đầy đủ của cập nhật · '+ 'Chi tiết '.repeat(80),actor:'Vi'});}
   if(failList)return route.fulfill({status:500,json:{message:'Chưa tải được danh sách.'}});
   let result=rows.filter(row=>url.searchParams.get('view')==='unread'?!row.isRead:url.searchParams.get('view')==='read'?row.isRead:true);
   if(url.searchParams.get('q'))result=result.filter(row=>row.title.includes(url.searchParams.get('q')));
   const cursor=url.searchParams.get('cursor'),start=cursor?result.findIndex(row=>row.id===cursor)+1:0;
   return json({items:result.slice(start,start+20),nextCursor:result.length>start+20?result[start+19].id:null,unreadCount:unread()});
  });
  const origin='http://127.0.0.1:'+server.address().port;await page.goto(origin);
  await page.locator('button[aria-label="Thông báo · 35 chưa đọc"]').waitFor();assert.equal(readCalls,0);
  await page.locator('button[aria-label="Thông báo · 35 chưa đọc"]').click();assert.equal(await page.evaluate(()=>window.routed),'/admin/notifications');assert.equal(readCalls,0,'opening the center does not mark notifications read');
  rows[34].isRead=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await page.locator('button[aria-label="Thông báo · 34 chưa đọc"]').waitFor();rows[34].isRead=false;await page.evaluate(()=>window.dispatchEvent(new StorageEvent('storage',{key:'admin-notifications-changed'})));await page.locator('button[aria-label="Thông báo · 35 chưa đọc"]').waitFor();
  const primary=page.getByRole('navigation',{name:'Phân loại thông báo'});
  for(const [label,kind,group] of [['Công việc & hoạt động','activity','all'],['Đơn hàng','all','orders'],['Thanh toán','all','payments'],['Kho hàng','all','stock'],['Kỹ thuật','all','technical'],['Media','all','media'],['Hệ thống','system','all'],['Nghiệp vụ khác','business','other'],['Chưa phân loại','other','all'],['Tất cả','all','all']]){
   await Promise.all([page.waitForResponse(r=>{const url=new URL(r.url());return url.pathname==='/api/admin/notifications'&&url.searchParams.get('kind')===kind&&url.searchParams.get('group')===group&&url.searchParams.get('view')==='all';}),primary.getByRole('button',{name:label,exact:true}).first().click()]);
   const button=primary.getByRole('button',{name:label,exact:true}).first();assert.equal(await button.getAttribute('aria-pressed'),'true');assert.equal(await button.evaluate(node=>node.parentElement.querySelectorAll('nav[aria-label="Tình trạng thông báo"]').length),1,'status submenu belongs to selected category');
  }
  await Promise.all([page.waitForResponse(r=>new URL(r.url()).searchParams.get('group')==='payments'),primary.getByRole('button',{name:'Thanh toán',exact:true}).click()]);
  await Promise.all([page.waitForResponse(r=>{const url=new URL(r.url());return url.searchParams.get('group')==='payments'&&url.searchParams.get('view')==='unread';}),page.getByRole('navigation',{name:'Tình trạng thông báo'}).getByRole('button',{name:'Chưa đọc',exact:true}).click()]);
  await Promise.all([page.waitForResponse(r=>{const url=new URL(r.url());return url.searchParams.get('group')==='all'&&url.searchParams.get('view')==='all';}),primary.getByRole('button',{name:'Tất cả',exact:true}).first().click()]);
  for(const [label,key,value] of [['Mức độ thông báo','severity','attention'],['Thời gian thông báo','period','7']]){
   for(const selection of [value,'all'])await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/admin/notifications'&&new URL(r.url()).searchParams.get(key)===selection),page.getByRole('combobox',{name:label,exact:true}).selectOption(selection)]);
  }
  assert.equal(await page.getByRole('combobox',{name:'Loại thông báo',exact:true}).count(),0);assert.equal(await page.getByRole('combobox',{name:'Nhóm thông báo',exact:true}).count(),0);
  const list=page.locator('[data-notification-list]');await list.locator('li').first().waitFor();assert.equal(await list.locator('li').count(),20);
  await list.evaluate(node=>node.scrollTop=node.scrollHeight);await page.waitForFunction(()=>document.querySelectorAll('[data-notification-list] li').length===35);
  failRead=true;await list.getByText('CV-50 · Setup quán cà phê CàLab',{exact:true}).click();await page.getByRole('dialog').waitFor();await page.getByText(/Đã mở nội dung nhưng chưa lưu/).waitFor();assert.match(await page.getByRole('dialog').innerText(),/Nội dung đầy đủ/);assert.equal(rows[0].isRead,false);
  failRead=false;await page.getByRole('dialog').getByRole('button',{name:'Đánh dấu đã đọc',exact:true}).click();await page.locator('button[aria-label="Thông báo · 34 chưa đọc"]').waitFor();assert.equal(rows[0].isRead,true);
  await page.getByRole('dialog').getByRole('button',{name:'Đánh dấu chưa đọc',exact:true}).click();await page.locator('button[aria-label="Thông báo · 35 chưa đọc"]').waitFor();assert.equal(rows[0].isRead,false);
  if(process.env.NOTIFICATION_SCREENSHOT_DIR){await fs.mkdir(process.env.NOTIFICATION_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.NOTIFICATION_SCREENSHOT_DIR,'notification-detail.png')});}
  await page.getByRole('dialog').getByRole('button',{name:'Mở xử lý',exact:true}).click();assert.equal(await page.evaluate(()=>window.routed),rows[0].destination);
  await page.getByRole('button',{name:'Đóng xem nhanh'}).click();
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});const nav=page.getByRole('navigation',{name:'Phân loại thông báo'});if(width===1440){await nav.getByRole('button',{name:'Tất cả',exact:true}).first().waitFor({state:'visible'});assert.ok(await page.locator('[data-admin-pane=sidebar]').evaluate(node=>node.getBoundingClientRect().right<document.querySelector('[data-admin-pane=content]').getBoundingClientRect().left),'shared sidebar stays left of content');}else if(width===320){await nav.getByRole('combobox',{name:'Phân loại thông báo',exact:true}).waitFor({state:'visible'});await page.getByRole('combobox',{name:'Tình trạng thông báo',exact:true}).waitFor({state:'visible'});}assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`no horizontal overflow at ${width}`);}
  if(process.env.NOTIFICATION_SCREENSHOT_DIR){await list.evaluate(node=>node.scrollTop=0);await page.screenshot({path:path.join(process.env.NOTIFICATION_SCREENSHOT_DIR,'notification-center.png')});}
  failAll=true;await page.getByRole('button',{name:'Đọc tất cả',exact:true}).click();await page.getByText('Chưa đánh dấu được.',{exact:true}).waitFor();assert.equal(rows.filter(row=>!row.isRead).length,35);
  failAll=false;await page.getByRole('button',{name:'Đọc tất cả',exact:true}).click();await page.locator('button[aria-label="Thông báo · 0 chưa đọc"]').waitFor();await page.getByRole('navigation',{name:'Tình trạng thông báo'}).getByRole('button',{name:/Chưa đọc/}).click();await page.getByText('Bạn đã đọc hết thông báo trong bộ lọc này.').waitFor();
  failList=true;await page.getByRole('button',{name:'Tải lại thông báo'}).click();await page.getByRole('alert').waitFor();assert.equal(await page.getByText('Không có thông báo trong bộ lọc này.').count(),0,'error is not shown as empty');
  failList=false;await page.getByRole('button',{name:'Thử lại',exact:true}).click();await page.getByText('Bạn đã đọc hết thông báo trong bộ lọc này.').waitFor();assert.deepEqual(errors,[]);
  console.log('PASS actual notification header/center: initial unread badge, bell navigation, no implicit read on listing, cursor scroll loading, full detail, failed-read preservation/retry, unread restore, exact business link, read-all failure/retry, error vs empty, 320–1440px. Synthetic HTTP only.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
