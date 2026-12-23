/* eslint-disable @typescript-eslint/no-require-imports -- Real page clients; server actions and closed record editors are isolated fixture ports. */
const fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {build}=require('./lib/admin-fixture-esbuild.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
(async()=>{
 const root=path.resolve(__dirname,'..');
 const entry=`import React from'react';import{createRoot}from'react-dom/client';
 import Acquisition from'./src/domains/acquisition/client/AcquisitionListClient';import{AdminPageCanvas}from'./src/domains/shared/ui/admin-design-contract/AdminPage';
 import Orders from'./src/domains/order/client/OrderListClient';
 import DirectoryWorkspace from'./src/domains/contacts/client/DirectoryWorkspace';
 import ContactDirectory from'./src/domains/contacts/client/ContactDirectory';
 import{AdminShellHeadingProvider}from'./src/domains/shared/ui/admin-design-contract/AdminShellHeading';
 import{AdminNavigationProfileProvider}from'./src/domains/shared/ui/admin-design-contract/AdminNavigationProfile';
 import{ADMIN_WORKSPACE_FRAME,ADMIN_WORKSPACE_FRAME_STYLE}from'./src/domains/shared/ui/admin-design-contract/AdminWorkspaceFrame';
 import{ADMIN_DARK_COLORS}from'./src/domains/shared/ui/admin-design-contract/admin-ui.foundation';
 const dark=location.search.includes('dark');localStorage.setItem('admin:navigation-profile:v1:owner',dark?'dark':'simple');
 if(dark)for(const[k,v]of Object.entries(ADMIN_DARK_COLORS))document.documentElement.style.setProperty('--admin-color-'+k,v);
 const entries=[{href:'/admin/acquisitions',label:'Phiếu nhập'},{href:'/admin/orders',label:'Đơn hàng'},{href:'/admin/consignments',label:'Ký gửi'}];
 const mode=location.pathname.includes('customers')?'contacts':location.pathname.includes('orders')?'orders':'acquisitions';
 const page=location.pathname==='/admin/plain'?<AdminPageCanvas><p data-plain-content>Trang thường</p></AdminPageCanvas>:mode==='orders'?<Orders tradingEntries={entries} items={[]} total={0} page={1} pageSize={30} totalPages={1} rawSearchParams={{}}/>:mode==='contacts'?<DirectoryWorkspace entries={[{href:'/admin/customers',label:'Khách hàng'}]} selected='/admin/customers'><ContactDirectory kind='customers' canCreate canUpdate/></DirectoryWorkspace>:<Acquisition tradingEntries={entries} vendors={[]} items={[]} total={0} page={1} pageSize={30} totalPages={1} canManage canViewFinancials/>;
 createRoot(document.getElementById('root')).render(<AdminNavigationProfileProvider userId='owner'><AdminShellHeadingProvider pathname={location.pathname}><div style={{height:49,borderBottom:'1px solid var(--admin-color-divider)'}}>Quản trị</div><main className={ADMIN_WORKSPACE_FRAME} style={ADMIN_WORKSPACE_FRAME_STYLE}>{page}</main></AdminShellHeadingProvider></AdminNavigationProfileProvider>);`;
 const compiled=await build({stdin:{contents:entry,loader:'tsx',resolveDir:root},bundle:true,write:false,format:'iife',jsx:'automatic',plugins:[{name:'spacing-fixture',setup(b){
  b.onResolve({filter:/^next\/(navigation|image)$/},a=>({path:a.path,namespace:'fixture'}));
  b.onResolve({filter:/\/feedback\/(AppToastProvider|AppProgressProvider|AppDialogProvider)$/},()=>({path:'feedback',namespace:'fixture'}));
  b.onResolve({filter:/(AcquisitionEditModal|PaymentManageModal|RaiseWorkCaseModal)$/},()=>({path:'closed-editor',namespace:'fixture'}));
  b.onResolve({filter:/^@\/domains\/shipment\/ui$/},()=>({path:'shipment',namespace:'fixture'}));
  b.onLoad({filter:/.*/,namespace:'fixture'},({path:p})=>({loader:'tsx',resolveDir:root,contents:p==='feedback'?`export const useNotify=()=>()=>{};export const useAppProgress=()=>({start:()=>()=>{}});export const useAppDialog=()=>({confirm:async()=>false});`:p==='closed-editor'?`export default function ClosedEditor(){return null}`:p==='shipment'?`export function ShipmentManageModal(){return null}`:p.endsWith('navigation')?`const params=new URLSearchParams(location.search);export const usePathname=()=>location.pathname;export const useSearchParams=()=>params;export const useRouter=()=>({push:()=>{},replace:()=>{},refresh:()=>{}});`:`import React from'react';export default function Image({unoptimized,...props}){return <img {...props}/>}`}));
  b.onLoad({filter:/\.actions\.ts$/},async a=>{const source=await fs.readFile(a.path,'utf8');return {loader:'js',contents:[...source.matchAll(/export async function (\w+)/g)].map(m=>`export async function ${m[1]}(){return []}`).join('\n')};});
 }}]});
 const css=(await require('postcss')([require('tailwindcss')({content:[path.join(root,'src/**/*.{ts,tsx}')],corePlugins:{preflight:true}})]).process(await fs.readFile(path.join(root,'src/app/globals.css'),'utf8'),{from:path.join(root,'src/app/globals.css')})).css;
 const server=http.createServer((req,res)=>{
  if(req.url==='/app.js'){res.setHeader('content-type','text/javascript');return res.end(compiled.outputFiles.find(f=>f.path.endsWith('.js')).text)}
  if(req.url.startsWith('/api/')){res.setHeader('content-type','application/json');return res.end(JSON.stringify({items:[],total:0,page:1,pageSize:30,totalPages:1,viewCounts:{all:0}}))}
  res.setHeader('content-type','text/html;charset=utf-8');res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'body{margin:0}</style><div id="root"></div><script src="/app.js"></script>');
 });
 await new Promise(r=>server.listen(Number(process.env.SPACING_PREVIEW_PORT||0),'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 if(process.env.SPACING_PREVIEW_PORT){console.log(origin);return;}
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const width of [320,390,768,1024,1440])for(const theme of ['simple','dark'])for(const route of ['acquisitions','orders','customers']){
   await page.setViewportSize({width,height:900});await page.goto(origin+'/admin/'+route+'?theme='+theme);
   const workspace=page.locator('[data-admin-management-flow] > [data-admin-workspace]').first();await workspace.waitFor();
   const content=workspace.locator(':scope > [data-admin-pane=content]');
   const heading=content.locator('[data-admin-workspace-heading]').first();await heading.waitFor();
   const input=content.locator('input:not([type=hidden]):not([type=checkbox])').first();await input.waitFor({state:'attached'});if(!await input.isVisible()){await heading.getByRole('button',{name:'Tìm kiếm và lọc',exact:true}).click();await input.waitFor();}
   if(await workspace.getAttribute('data-wide')==='true'){
    const frame=await workspace.boundingBox(),h=await heading.boundingBox(),field=await input.locator('..').boundingBox();
    assert.equal(frame.x,0,route+' outer gutter');assert.equal(Math.round(frame.width),await page.locator('main').evaluate(e=>e.clientWidth),route+' outer width excludes only the browser scrollbar');assert.equal(frame.y,49,route+' shell join');assert.equal(Math.round(h.height),64,route+' primary height');
    assert(field.y>=h.y&&field.y+field.height<=900,route+' inline/disclosed header query stays inside viewport');
    const sidebar=workspace.locator(':scope > [data-admin-pane=sidebar]');const navTitle=sidebar.locator('[data-admin-heading=area]').first();
    assert.equal(Math.round((await navTitle.boundingBox()).x-frame.x),28,route+' navigation title aligns with row identity inset');
    const contentBox=await content.boundingBox();assert(field.x>=contentBox.x&&field.x+field.width<=contentBox.x+contentBox.width+1,route+' query stays within content bounds');assert.equal(Math.round((await heading.locator('[data-admin-heading=workspace]').boundingBox()).x-contentBox.x),20,route+' heading content inset');
   }
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,route+' overflow '+width);
  }
  await page.setViewportSize({width:1440,height:900});await page.goto(origin+'/admin/plain');assert.equal(Math.round((await page.locator('[data-plain-content]').boundingBox()).x),24,'standalone page has one 24px gutter, not shell24 + page24');
  assert.deepEqual(errors,[]);console.log('PASS actual AcquisitionListClient, OrderListClient and ContactDirectory: flush shell, 64px headers, header query disclosure, sidebar16/content20, both themes at 320/390/768/1024/1440; no overflow or render errors');
 }finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1});
