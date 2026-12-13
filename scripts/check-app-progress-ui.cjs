/* eslint-disable @typescript-eslint/no-require-imports -- Synthetic shared-provider browser check. */
const path=require('path'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const req=p=>require(path.join(root,'node_modules',p));
(async()=>{
 const entry=`import React from 'react';import{createRoot}from'react-dom/client';import{AppProgressProvider,useAppProgress}from'./src/domains/shared/feedback/AppProgressProvider';function Demo(){const p=useAppProgress();React.useEffect(()=>{window.p=p;p.show({title:'Đang duyệt media',message:'Đang duyệt nội dung, hình ảnh và chuyển sang Đăng bài…',steps:[{id:'a',label:'Hidden step',status:'running'}]})},[p]);return null}createRoot(document.getElementById('root')).render(<AppProgressProvider><Demo/></AppProgressProvider>);`;
 const b=await require(path.join(root,'scripts/lib/admin-fixture-esbuild.cjs')).build({stdin:{contents:entry,resolveDir:root,loader:'tsx'},bundle:true,format:'iife',write:false,jsx:'automatic'});
 const css=(await req('postcss')([req('tailwindcss')({...require(path.join(root,'tailwind.config.js')),content:[path.join(root,'src/domains/shared/feedback/AppProgressProvider.tsx')]})]).process('@tailwind base;@tailwind components;@tailwind utilities;',{from:undefined})).css;
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
 const browser=await chromium.launch({...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),headless:true});
 const page=await browser.newPage();
 await page.setContent('<style>'+css+'</style><div id="root"></div>');await page.addScriptTag({content:b.outputFiles.find(f=>f.path.endsWith('.js')).text});
 for(const width of[320,768]){await page.setViewportSize({width,height:600});await page.getByRole('progressbar').waitFor();assert.equal(await page.getByRole('progressbar').count(),1);assert.equal(await page.locator('details').evaluate(e=>e.open),false);assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'),'0');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:(process.env.APP_PROGRESS_SCREENSHOTS||root+'/outputs')+'/media-approval-'+width+'.png'});}
 await page.evaluate(()=>window.p.update({steps:[{id:'a',label:'Duyệt',status:'done'},{id:'b',label:'Đồng bộ',status:'running'}]}));
 assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'),'50');
 await page.evaluate(()=>window.p.update({steps:[{id:'a',label:'Duyệt',status:'done'},{id:'b',label:'Đồng bộ',status:'done'}]}));
 assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'),'100');
 await page.evaluate(()=>window.p.show({title:'Đang lưu',message:'Chờ server'}));
 assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'),null);
 await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.getByRole('progressbar').locator('div div').evaluate(e=>getComputedStyle(e).animationName),'none');
 await page.evaluate(()=>window.p.update({percent:100,message:'Đã duyệt media.'}));assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'),'100');
 await page.evaluate(()=>{window.p.hide();window.p.show({title:'Không thể duyệt media',steps:[{id:'a',label:'Error',status:'error'}]})});assert.equal(await page.locator('[data-error]').evaluate(e=>getComputedStyle(e).animationName),'none');
 await page.getByText('Chi tiết xử lý (1)').click();assert.equal(await page.locator('details').evaluate(e=>e.open),true);
 await page.evaluate(()=>window.p.show({title:'Tải ảnh',percent:250,cancellable:true,onCancel:()=>{window.cancelled=true}}));
 assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'),'100');
 await page.getByRole('button',{name:'Hủy'}).click();assert.equal(await page.getByRole('dialog').count(),0);assert.equal(await page.evaluate(()=>window.cancelled),true);
 await page.evaluate(()=>window.p.show({title:'Thao tác tiếp theo'}));assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'),null);
 await browser.close();console.log('PASS compact line: mobile/desktop, no fake percentage, complete/error, reduced motion.');
})().catch(e=>{console.error(e);process.exitCode=1});



