/* eslint-disable @typescript-eslint/no-require-imports -- Production Next routing with real navigation/loading components and synthetic delayed data. */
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
  // The fixture's pages/data are JavaScript; the repository CI separately checks production TypeScript.
  await write('next.config.js','module.exports={experimental:{externalDir:true,cpus:1},devIndicators:false,webpack(config){config.resolve.alias["@"]='+JSON.stringify(path.join(root,'src'))+';return config;}};');
  await write('app/layout.jsx','export default function Root({children}){return <html><body style={{margin:0,fontFamily:"Arial"}}>{children}</body></html>;}');
  await write('app/admin/layout.jsx',`import{AdminTopNavigation}from'@/app/(admin)/admin/_client/AdmidSideBar';import{OperationsNavigationProvider}from'@/domains/shared/ui/navigation/OperationsNavigationProvider';import{AdminButtonProvider}from'@/domains/shared/ui/admin-design-contract/AdminButton';export default function Layout({children}){return <AdminButtonProvider><OperationsNavigationProvider actor={{roles:['ADMIN'],permissions:[]}}><header data-fixture-shell><AdminTopNavigation user={{roles:['ADMIN'],permissions:[]}}/></header>{children}</OperationsNavigationProvider></AdminButtonProvider>;}`);
  await write('app/admin/loading.jsx',`export {default}from'@/app/(admin)/admin/loading';`);
  for(const area of ['orders','acquisitions','consignments']){
   await write('app/admin/'+area+'/page.jsx',`import TradingWorkspace from'@/domains/trading/client/TradingWorkspace';export const dynamic='force-dynamic';export default async function Page(){await new Promise(resolve=>setTimeout(resolve,2200));return <TradingWorkspace selected="/admin/${area}" entries={[]}><h2 data-fixture-page="${area}">${area}</h2></TradingWorkspace>;}`);
   const loading='src/app/(admin)/admin/'+area+'/loading.tsx';
   try{await fs.access(path.join(root,loading));await write('app/admin/'+area+'/loading.jsx',`export {default}from'@/app/(admin)/admin/${area}/loading';`);}catch{}
  }
  await write('app/api/admin/payments/unpaid-cases/route.js','export async function GET(){return Response.json({allCount:2},{headers:{"Cache-Control":"no-store"}});}');
  const env={...process.env,NEXT_TELEMETRY_DISABLED:'1'},log=await fs.open(path.join(fixture,'build.log'),'w');
  try{await run(process.execPath,[require.resolve('next/dist/bin/next'),'build'],{cwd:fixture,env,stdio:['ignore',log.fd,log.fd]});}catch(error){console.error((await fs.readFile(path.join(fixture,'build.log'),'utf8')).slice(-10000));throw error;}finally{await log.close();}
  const port=await new Promise(resolve=>{const listener=http.createServer();listener.listen(0,'127.0.0.1',()=>{const p=listener.address().port;listener.close(()=>resolve(p));});});
  server=spawn(process.execPath,[require.resolve('next/dist/bin/next'),'start','-H','127.0.0.1','-p',String(port)],{cwd:fixture,env,stdio:'ignore'});
  const origin='http://127.0.0.1:'+port;let ready=false;for(let i=0;i<100;i++){try{if((await fetch(origin+'/admin/acquisitions')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}assert(ready);
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[],documents=[],counts=[];
  page.on('pageerror',error=>errors.push(error.message));page.on('request',req=>{if(req.isNavigationRequest()&&req.frame()===page.mainFrame())documents.push(req.url());if(req.url().includes('/api/admin/payments/unpaid-cases'))counts.push(new URL(req.url()).searchParams.get('area'));});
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
  await sidebar().getByRole('link',{name:'Ký gửi',exact:true}).click();await page.getByRole('status',{name:'Đang tải nội dung',exact:true}).waitFor();assert(await sidebar().isVisible(),'Consignment shares the same pending frame');await page.locator('[data-fixture-page=consignments]').waitFor();
  await page.setViewportSize({width:390,height:844});
  await sidebar().getByRole('combobox',{name:'Vận hành',exact:true}).selectOption('/admin/orders');await page.getByRole('status',{name:'Đang tải nội dung',exact:true}).waitFor();assert(await sidebar().getByRole('combobox',{name:'Vận hành',exact:true}).isVisible());await page.locator('[data-fixture-page=orders]').waitFor();assert.equal(documents.length,beforeDocuments);
  assert.deepEqual(errors,[]);console.log('PASS production Next Operations navigation: no document reload; sidebar, stages and saved width remain visible through slow Order/Consignment loads; mobile selects persist; no financial reads from loading frames');
 }finally{if(browser)await browser.close();if(server)await new Promise(resolve=>{const timer=setTimeout(()=>server.kill('SIGKILL'),3000);server.once('exit',()=>{clearTimeout(timer);resolve();});server.kill('SIGTERM');});await fs.rm(fixture,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
