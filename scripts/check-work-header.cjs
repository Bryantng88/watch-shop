/* eslint-disable @typescript-eslint/no-require-imports -- Render the real workspace components and exercise responsive controls. */
const fs=require('node:fs/promises'),fss=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const ts=require('typescript'),{build}=require('esbuild'),{chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const root=process.cwd(),support=process.env.WORK_HEADER_SUPPORT_ROOT||root;
const out=path.join(root,'.generated/work-header');
function resolve(base){return [base,base+'.tsx',base+'.ts',base+'.css',base+'/index.ts',base+'/index.tsx'].find(f=>fss.existsSync(f)&&fss.statSync(f).isFile());}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const source=await fs.readFile(path.join(root,'src/domains/personal-work/ui/PersonalWorkWorkspace.tsx'),'utf8');
 const ast=ts.createSourceFile('PersonalWorkWorkspace.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let inner;
 const visit=node=>{if(ts.isJsxElement(node)&&node.openingElement.tagName.getText(ast)==='AdminWorkspaceIconProvider')inner=node.getText(ast);ts.forEachChild(node,visit);};visit(ast);assert(inner);
 const entry=`
 import React,{useState}from'react';import{createRoot}from'react-dom/client';
 import{MobileBusinessChrome,MobileBusinessHeader,MobileBusinessToolbar}from'@/domains/shared/ui/navigation/MobileBusinessWorkspace';
 import{AdminWorkspaceChromeProvider,AdminWorkspaceCreate}from'@/domains/shared/ui/admin-design-contract/AdminWorkspaceChrome';
 import{AdminWorkspaceIconProvider}from'@/domains/shared/ui/admin-design-contract/AdminWorkspaceIcon';
 import{AdminButton,AdminButtonProvider}from'@/domains/shared/ui/admin-design-contract/AdminButton';
 import{PersonalWorkListToolbar,PERSONAL_WORK_VIEWS}from'@/domains/personal-work/ui/PersonalWorkListToolbar';
 import{PersonalWorkViewMenu}from'@/domains/personal-work/ui/PersonalWorkViewMenu';
 import{PersonalMediaMerge}from'@/domains/personal-work/ui/PersonalMediaMerge';
 import styles from'@/domains/personal-work/ui/PersonalWorkList.module.css';
 function App(){
  const[view,onView]=useState('TODAY'),[scope,onScope]=useState('ALL'),[domain,onDomain]=useState('ALL'),[query,setQuery]=useState(''),[created,setCreated]=useState(false);
  const counts={TODAY:3,OPEN:8,OVERDUE:1,UPCOMING:4,ALL:12,EVENTS:0,DONE:4,CANCELLED:0};
  const search=<form role="search" className={styles.mobileWorkSearch} onSubmit={e=>e.preventDefault()}><input aria-label="Tìm tên công việc" placeholder="Tìm tên công việc…" value={query} onChange={e=>setQuery(e.target.value)}/><AdminButton variant="quiet" type="submit">Tìm</AdminButton></form>;
  const tools=<><PersonalWorkListToolbar inline hideViews view={view} onView={onView} counts={counts} scope={scope} onScope={onScope} domain={domain} onDomain={onDomain} categories={[{key:'WATCHSHOP',label:'WatchShop'}]} onManage={()=>{}}/><PersonalMediaMerge items={[]} onMerged={()=>{}}/></>;
  const primaryAction=<AdminWorkspaceCreate><AdminButton variant="primary" onClick={()=>setCreated(true)}>Tạo việc</AdminButton></AdminWorkspaceCreate>;
  const mobilePrimaryAction=null;
  const children=<div data-fixture-content><p>{created?'Đã mở tạo việc':view==='TODAY'?'Setup trưng bày Vintic nam':PERSONAL_WORK_VIEWS.find(([key])=>key===view)?.[1]}</p><small>WatchShop · 15:04 · Có cập nhật</small><p>Lên kế hoạch bán tất GVU</p><small>Bóng rổ · 09:00</small></div>;
  return <AdminButtonProvider><main id="preview" className="admin-ui"><AdminWorkspaceChromeProvider>${inner}</AdminWorkspaceChromeProvider></main></AdminButtonProvider>;
 }
 createRoot(document.getElementById('root')).render(<App/>);`;
 await fs.writeFile(path.join(out,'entry.tsx'),entry);
 await build({entryPoints:[path.join(out,'entry.tsx')],bundle:true,format:'iife',platform:'browser',jsx:'automatic',outfile:path.join(out,'bundle.js'),define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},plugins:[{name:'preview-source-overlay',setup(b){
  b.onResolve({filter:/personal-work\.actions$/},()=>({path:'merge-transport',namespace:'preview'}));
  b.onLoad({filter:/.*/,namespace:'preview'},()=>({contents:'export async function previewPersonalMediaMergeAction(){return {ok:false,error:"Dữ liệu xem trước"}};export async function mergePersonalMediaWorkAction(){return {ok:false,error:"Dữ liệu xem trước"}}',loader:'js'}));
  b.onResolve({filter:/^@\//},a=>{const rel=a.path.slice(2);const file=resolve(path.join(root,'src',rel))||resolve(path.join(support,'src',rel));return file?{path:file}:undefined;});
  b.onResolve({filter:/^\./},a=>{if(!a.resolveDir.includes('/src/'))return;const base=path.resolve(a.resolveDir,a.path);let rel;if(base.startsWith(root+'/src/'))rel=base.slice(root.length);else if(base.startsWith(support+'/src/'))rel=base.slice(support.length);if(!rel)return;const file=resolve(root+rel)||resolve(support+rel);return file?{path:file}:undefined;});
 }}]});
 const[script,css,globals,appearance,interactions]=await Promise.all([fs.readFile(path.join(out,'bundle.js'),'utf8'),fs.readFile(path.join(out,'bundle.css'),'utf8'),fs.readFile(path.join(root,'src/app/globals.css'),'utf8'),fs.readFile(path.join(root,'src/domains/shared/ui/admin-design-contract/AdminAppearance.css'),'utf8'),fs.readFile(path.join(root,'src/domains/shared/ui/admin-design-contract/AdminSimpleInteractions.css'),'utf8')]);
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});const results=[];
 try{
  for(const [pane,viewport]of [[604,1440],[360,1440],[260,1280],[390,390]]){
   const mobile=viewport===390,page=await browser.newPage({viewport:{width:viewport,height:840},isMobile:mobile,hasTouch:mobile});const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('http://localhost/preview',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="vi" data-admin-appearance="simple" data-admin-palette="gray"><head><meta name="viewport" content="width=device-width,initial-scale=1"/></head><body><div id="root"></div></body></html>'}));
   await page.goto('http://localhost/preview');
   await page.addStyleTag({content:css+'\n'+globals+'\n'+appearance+'\n'+interactions+'\n:root{--admin-color-canvas:#fff;--admin-color-text:#18283c;--admin-color-body:#334155;--admin-color-muted:#64748b;--admin-color-divider:#dce4ee;--admin-color-controlBorder:#cbd5e1;--admin-color-link:#475569;--admin-color-focusRing:#475569;--admin-color-focusSurface:#e2e8f0;--admin-color-softSurface:#f6f8fb;--admin-color-rowHover:#f1f5f9}*,*::before,*::after{box-sizing:border-box}html,body{margin:0;background:#fff;font-family:Arial,Helvetica,sans-serif}button,input,select{font:inherit}#preview{width:'+pane+'px;margin:24px auto;padding:0 20px 16px}#preview>header{margin:0 -20px} [data-fixture-content]{font-size:14px;line-height:22px;padding-top:12px}[data-fixture-content] p{font-weight:600;margin:12px 0 2px}[data-fixture-content] small{font-size:12px;color:#64748b}@media(max-width:760px){#preview{padding:0 16px 16px;margin-top:0}}'});
   await page.addScriptTag({content:script});await page.getByRole('heading',{name:'Công việc',exact:true}).waitFor();await page.waitForTimeout(200);assert.equal(errors.length,0,errors.join('\n'));
   const head=page.locator('header[data-mobile-business-header]');
   if(!mobile){
    assert.equal(await page.locator('header [data-work-toolbar]').count(),1,'tools must live in the desktop header');
    assert.equal(await page.locator('#preview > [data-mode]').count(),0,'desktop must not leave a second toolbar row');
    assert.equal(await head.evaluate(e=>e.offsetHeight),64,'desktop header stays aligned at 64 px');
    assert.equal((await page.getByRole('button',{name:'Hiển thị công việc',exact:true}).textContent()).trim(),'','view selector is icon only');
    for(const label of await head.locator('[data-workspace-control-label]').all())assert.equal(await label.isVisible(),false,'desktop tool labels stay hidden at every pane width');
    const headerBox=await head.boundingBox();
    for(const name of ['Hiển thị công việc',/^Bộ lọc công việc:/,'Gộp công việc','Thao tác khu vực']){const button=page.getByRole('button',{name,exact:typeof name==='string'});await button.waitFor();const box=await button.boundingBox();assert(box.x>=headerBox.x-1&&box.x+box.width<=headerBox.x+headerBox.width+1,'button must fit the pane: '+name);}
    await page.getByRole('button',{name:'Hiển thị công việc',exact:true}).click();await page.getByRole('menuitem',{name:'Đang mở · 8'}).click();await page.locator('[data-mobile-header-secondary]').filter({hasText:'Đang mở'}).waitFor();
    await page.getByRole('button',{name:/^Bộ lọc công việc:/}).click();const filters=page.getByRole('group',{name:'Bộ lọc công việc',exact:true});await filters.waitFor();await filters.locator('select').first().selectOption('MINE');await page.keyboard.press('Escape');
    const filtered=page.getByRole('button',{name:/^Bộ lọc công việc:/});await filtered.locator('[aria-label="Đang lọc công việc"]').waitFor();const filteredBox=await filtered.boundingBox();assert(filteredBox.x+filteredBox.width<=headerBox.x+headerBox.width,'active filter count must fit the header');
    await filtered.click();await filters.locator('select').first().selectOption('ALL');await page.keyboard.press('Escape');
    await page.getByRole('button',{name:'Gộp công việc',exact:true}).click();await page.getByRole('dialog',{name:'Gộp công việc',exact:true}).waitFor();await page.keyboard.press('Escape');
    await page.getByRole('button',{name:'Thao tác khu vực',exact:true}).click();await page.getByRole('button',{name:'Tạo việc',exact:true}).waitFor();await page.keyboard.press('Escape');
    await page.getByRole('button',{name:'Hiển thị công việc',exact:true}).click();await page.getByRole('menuitem',{name:'Hôm nay · 3'}).click();await page.mouse.move(0,0);
    if(pane===604)await head.screenshot({path:path.join(out,'desktop-header.png'),animations:'disabled'});
    if(pane===360)await head.screenshot({path:path.join(out,'desktop-narrow-header.png'),animations:'disabled'});
   }else{
    assert.equal(await page.locator('header [data-work-toolbar]').count(),0,'mobile tools stay in the existing panel');
    await page.getByRole('button',{name:'Bộ lọc và thao tác',exact:true}).click();await page.getByLabel('Trạng thái công việc',{exact:true}).waitFor();await page.getByLabel('Trạng thái công việc',{exact:true}).selectOption('OPEN');
    assert.equal(await page.getByLabel('Trạng thái công việc',{exact:true}).inputValue(),'OPEN');
    await page.getByRole('button',{name:'Đóng tìm kiếm và bộ lọc',exact:true}).click();
    await page.setViewportSize({width:1440,height:840});await page.locator('header [data-work-toolbar]').waitFor();
    await page.locator('[data-mobile-header-secondary]').filter({hasText:'Đang mở'}).waitFor();
    await page.setViewportSize({width:390,height:840});await page.locator('header [data-work-toolbar]').waitFor({state:'detached'});
   }
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow');
   assert.equal(errors.length,0,errors.join('\n'));
   results.push({pane,viewport,mobile,errors});await page.close();
  }
 }finally{await browser.close();}
 await fs.writeFile(path.join(out,'verification.json'),JSON.stringify(results,null,2));console.log('PASS '+JSON.stringify(results));
})().catch(e=>{console.error(e);process.exitCode=1});
