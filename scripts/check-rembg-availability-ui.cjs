/* eslint-disable @typescript-eslint/no-require-imports -- Actual Cover client with synthetic capability/media ports. */
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path');
const esbuild=require('esbuild'),fs=require('node:fs');
const chromium=process.env.COVER_EDITOR_PREVIEW ? null : require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright').chromium;
const sharp=require('sharp');
const root=path.resolve(__dirname,'..'),shared=process.env.ADMIN_SHARED_UI_ROOT||root;
(async()=>{
 const stubs={
  '@prisma/client':`export const TaskKind={OPERATION:'OPERATION'}`,
  '@/domains/shared/ui/transitions/workspace-transition-outcome':`export const notifyParentOfWorkspaceRefresh=()=>{}`,
  '@/components/media/MediaPickerMulti':`export default ()=>null`,
  '@/components/media/MediaBrowserDialog':`import React from 'react';export default function Picker({open,onSubmit,title}){return open?<div role="dialog" aria-label={title}><button onClick={()=>onSubmit(['inbox-selected.jpg'])}>Chọn ảnh mô phỏng</button></div>:null}`,
  '@/lib/media-profile':`export const resolveMediaPreviewSrc=(key)=>key?'/image?key='+encodeURIComponent(key):null`,
  './shared':`import React from 'react';export const SectionCard=({children,title})=><section><h2>{title}</h2>{children}</section>`,
  '../review/SectionReviewActions':`export default ()=>null`,
  '@/domains/shared/feedback/AppDialogProvider':`export const useAppDialog=()=>({confirm:async()=>true})`,
  '@/domains/shared/feedback/AppToastProvider':`export const useNotify=()=>({success(){},error(){}})`,
  '@/domains/shared/feedback/GuardNotice':`export default ()=>null`,
  '@/domains/task/actions/task.actions':`export const getTaskQuickCreateDataAction=async()=>({})`,
  '@/domains/task/ui/quick-create/TaskQuickCreateModal':`export default ()=>null`,
  '@/domains/shared/ui/icons':`export const TaskSignalIcon=()=>null`,
  '@/domains/coordination/ui/operation-delivery.client':`export const waitForOperationProjectionDeliveries=async()=>{}`,
  '@/domains/media/client/SharpMediaDialog':`export default ()=>null`,
 };
 const entry=`import React from 'react';import{createRoot}from'react-dom/client';import{AdminButtonProvider}from'@/domains/shared/ui/admin-design-contract/AdminButton';import Cover from './src/domains/watch/ui/edit/WatchImageSection';createRoot(document.getElementById('root')).render(<AdminButtonProvider><Cover sectionMode="cover" poolImages={[]} galleryImages={[]} onPoolImagesChange={()=>{}} onGalleryImagesChange={()=>{}} productId="watch" watchId="watch" hideReviewActions coverImage={{key:'source.jpg',url:'/source.jpg'}} onCoverImageChange={()=>window.__coverChanges=(window.__coverChanges||0)+1}/></AdminButtonProvider>);`;
 const built=await esbuild.build({stdin:{contents:entry,resolveDir:root,loader:'tsx'},bundle:true,jsx:'automatic',format:'iife',write:false,outdir:'/tmp/rembg-capability-fixture',plugins:[{name:'ports',setup(b){
  b.onResolve({filter:/.*/},a=>Object.hasOwn(stubs,a.path)?{path:a.path,namespace:'port'}:undefined);
  b.onLoad({filter:/.*/,namespace:'port'},a=>({contents:stubs[a.path],loader:'tsx',resolveDir:root}));
  b.onResolve({filter:/^@\//},a=>({path:['.ts','.tsx','/index.ts'].map(ext=>path.join(a.path.includes('/admin-design-contract/')?shared:root,'src',a.path.slice(2))+ext).find(file=>fs.existsSync(file))}));
 }}]});
 const globalCss=process.env.COVER_EDITOR_GLOBAL_CSS?fs.readFileSync(process.env.COVER_EDITOR_GLOBAL_CSS,'utf8'):(await require('postcss')([require('tailwindcss')({...require('../tailwind.config.js'),content:[path.join(root,'src/**/*.{ts,tsx}')]})]).process(fs.readFileSync(path.join(root,'src/app/globals.css'),'utf8'),{from:undefined})).css;
 const code=built.outputFiles.find(f=>f.path.endsWith('.js')).text,css=globalCss+'\n'+built.outputFiles.filter(f=>f.path.endsWith('.css')).map(f=>f.text).join('\n');
 let available=true,capabilityStatus=200,recoverDraft=false,draftStatus=200,selectedDraftKey='cover-edit-restored.png';const writes=[];
 const image=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="600"><rect width="320" height="600" fill="white"/><rect x="139" y="58" width="42" height="480" rx="12" fill="#795749"/><ellipse cx="164" cy="304" rx="72" ry="83" fill="#c0c6cb"/><ellipse cx="160" cy="300" rx="67" ry="78" fill="#f4eee0" stroke="#929ca3" stroke-width="5"/><path d="M160 300L160 250M160 300L190 320" stroke="#273445" stroke-width="4"/></svg>')).png().toBuffer();
 const server=http.createServer(async(req,res)=>{
  if(req.url.startsWith('/image')){res.setHeader('content-type','image/png');return res.end(image);}
  if(req.url.includes('/storefront-image/rembg')){res.setHeader('content-type','application/json');if(req.method==='GET'){res.statusCode=capabilityStatus;return res.end(JSON.stringify({rembg:available}));}let body='';for await(const chunk of req)body+=chunk;writes.push({kind:'rembg',...JSON.parse(body)});await new Promise(resolve=>setTimeout(resolve,250));return res.end(JSON.stringify({data:{storageKey:'cover-edit-new.png',sourceStorageKey:'source.jpg',cutoutStorageKey:'cover-cutout-new.png'}}));}
  if(req.url.endsWith('/storefront-image')){if(req.method==='POST'){let raw='';for await(const chunk of req)raw+=chunk;writes.push({kind:'select',...JSON.parse(raw)});recoverDraft=true;selectedDraftKey='canonical-selected.jpg';res.setHeader('content-type','application/json');return res.end(JSON.stringify({data:{storageKey:selectedDraftKey}}));}res.statusCode=draftStatus;res.setHeader('content-type','application/json');return res.end(JSON.stringify({data:{draft:recoverDraft?{storageKey:selectedDraftKey,sourceStorageKey:'original-restored.jpg'}:null}}));}
  if(req.url.includes('/storefront-image/sharp/preview')){let body='';for await(const chunk of req)body+=chunk;writes.push({kind:'preview',...JSON.parse(body)});res.setHeader('content-type','image/png');return res.end(image);}
  if(req.url.endsWith('/storefront-image/sharp')){let body='';for await(const chunk of req)body+=chunk;writes.push({kind:'sharp',...JSON.parse(body)});res.setHeader('content-type','application/json');return res.end(JSON.stringify({data:{storageKey:'cover-sharp-new.png'}}));}
  res.setHeader('content-type','text/html;charset=utf-8');res.end('<!doctype html><html lang="vi"><meta name="viewport" content="width=device-width"><style>body{margin:0;font-family:Arial;padding:16px;box-sizing:border-box}*{box-sizing:border-box}'+css+'</style><div id="root"></div><script>'+code+'</script></html>');
 });
 await new Promise(resolve=>server.listen(Number(process.env.COVER_PREVIEW_PORT||0),'127.0.0.1',resolve));
 if(process.env.COVER_EDITOR_PREVIEW){console.log('COVER_EDITOR_PREVIEW http://127.0.0.1:'+server.address().port);return;}
 let browser;
 try{browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const width of [320,390,768,1440]){
   await page.setViewportSize({width,height:1000});available=true;capabilityStatus=200;await page.goto('http://127.0.0.1:'+server.address().port);
   assert.equal(await page.getByText('PhotoRoom',{exact:false}).count(),0);
   await page.getByRole('button',{name:'Xử lý ảnh Cover',exact:true}).click();
   const dialog=page.getByRole('dialog',{name:'Xử lý ảnh Cover',exact:true});await dialog.waitFor();
   await dialog.getByRole('button',{name:'Xóa phông',exact:true}).click();
   await dialog.getByText('Đang tách đồng hồ khỏi nền',{exact:true}).waitFor();
   await dialog.getByRole('button',{name:'Xóa phông lại',exact:true}).waitFor();
   assert.equal(writes.findLast(item=>item.kind==='rembg').storageKey,'source.jpg');
   const shadow=dialog.getByRole('combobox',{name:'Bóng',exact:true});assert.equal(await shadow.inputValue(),'soft');
   await shadow.selectOption('none');await shadow.selectOption('soft');
   const distance=dialog.getByRole('slider',{name:'Khoảng cách bóng',exact:true});
   assert.equal(await distance.inputValue(),'4');
   const shadowMode=dialog.getByRole('combobox',{name:/^Bóng/});
   await shadowMode.selectOption('none');assert.equal(await distance.isDisabled(),true);
   await shadowMode.selectOption('soft');assert.equal(await distance.isEnabled(),true);
   await distance.fill('5.5');await dialog.getByRole('slider',{name:'Độ mờ viền',exact:true}).fill('8');await dialog.getByRole('slider',{name:'Độ đậm',exact:true}).fill('28');
   await dialog.getByRole('slider',{name:'Thu phóng',exact:true}).press('ArrowRight');
   await dialog.getByRole('button',{name:'Áp dụng ảnh',exact:true}).click();await dialog.waitFor({state:'detached'});
   const saved=writes.findLast(item=>item.kind==='sharp');assert.equal(saved.storageKey,'cover-cutout-new.png');assert.equal(saved.adjustment.shadowMode,'soft');assert.equal(saved.adjustment.zoomPercent,81);
   assert.equal(saved.adjustment.shadowDistance,5.5);assert.equal(saved.adjustment.shadowBlur,8);assert.equal(saved.adjustment.shadowOpacity,28);
   const preview=writes.findLast(item=>item.kind==='preview');assert.equal(preview.adjustment.shadowDistance,5.5);assert.equal(preview.adjustment.shadowBlur,8);assert.equal(preview.adjustment.shadowOpacity,28);
   assert.equal(await page.evaluate(()=>window.__coverChanges||0),0,'applying a preview cannot publish/confirm Cover');
   await page.getByRole('button',{name:'Xử lý ảnh Cover',exact:true}).click();await page.getByRole('slider',{name:'Thu phóng',exact:true}).press('ArrowRight');await page.getByRole('button',{name:'Đóng',exact:true}).click();await page.getByRole('button',{name:'Xử lý ảnh Cover',exact:true}).click();assert.equal(await page.getByRole('slider',{name:'Thu phóng',exact:true}).inputValue(),'82');await page.getByRole('button',{name:'Đóng',exact:true}).click();
   await page.getByText('Ảnh mới đang chờ xác nhận',{exact:true}).waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no page overflow '+width);
  }
  for(const state of [{available:false,status:200},{available:true,status:403}]){
   available=state.available;capabilityStatus=state.status;await page.reload();await page.getByRole('button',{name:'Xử lý ảnh Cover',exact:true}).click();
   const dialog=page.getByRole('dialog',{name:'Xử lý ảnh Cover',exact:true});await dialog.waitFor();assert.equal(await dialog.getByRole('button',{name:'Xóa phông',exact:true}).isEnabled(),false);
   assert.equal(await dialog.getByRole('slider',{name:'Thu phóng',exact:true}).isEnabled(),true);await dialog.getByRole('button',{name:'Đóng',exact:true}).click();
  }
  available=true;capabilityStatus=200;await page.reload();await page.getByRole('button',{name:'Xử lý ảnh Cover',exact:true}).click();await page.getByRole('button',{name:'Xoay trái',exact:true}).click();await page.getByRole('slider',{name:'Thu phóng',exact:true}).fill('145');await page.getByRole('button',{name:'Lật ngang',exact:true}).click();await page.getByRole('button',{name:'Xóa phông',exact:true}).click();await page.getByRole('button',{name:'Xóa phông lại',exact:true}).waitFor();const rotatedRemoval=writes.findLast(item=>item.kind==='rembg');assert.equal(rotatedRemoval.adjustment.orientationDegrees,-90);assert.equal(rotatedRemoval.adjustment.zoomPercent,145);assert.equal(rotatedRemoval.adjustment.flipHorizontal,true);await page.getByRole('button',{name:'Áp dụng ảnh',exact:true}).click();await page.getByRole('dialog',{name:'Xử lý ảnh Cover',exact:true}).waitFor({state:'detached'});assert.equal(writes.findLast(item=>item.kind==='sharp').adjustment.orientationDegrees,-90);await page.getByRole('button',{name:'Xử lý ảnh Cover',exact:true}).click();await page.getByRole('button',{name:'Xóa phông lại',exact:true}).click();await page.getByText('Đang tách đồng hồ khỏi nền',{exact:true}).waitFor();await page.getByRole('button',{name:'Xóa phông lại',exact:true}).waitFor();assert.equal(writes.findLast(item=>item.kind==='rembg').adjustment.orientationDegrees,-90);await page.getByRole('button',{name:'Đóng',exact:true}).click();
  await page.reload();await page.getByRole('button',{name:'Xử lý ảnh Cover',exact:true}).click();await page.getByRole('button',{name:'Xoay phải',exact:true}).click();await page.getByRole('button',{name:'Áp dụng ảnh',exact:true}).click();await page.getByRole('dialog',{name:'Xử lý ảnh Cover',exact:true}).waitFor({state:'detached'});await page.getByRole('button',{name:'Xử lý ảnh Cover',exact:true}).click();await page.getByRole('button',{name:'Xóa phông',exact:true}).click();await page.getByRole('button',{name:'Xóa phông lại',exact:true}).waitFor();assert.equal(writes.findLast(item=>item.kind==='rembg').adjustment.orientationDegrees,90,'opaque Apply must not discard rotation before later removal');await page.getByRole('button',{name:'Đóng',exact:true}).click();
  recoverDraft=true;available=true;capabilityStatus=200;await page.reload();await page.getByText('Ảnh mới đang chờ xác nhận',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>window.__coverChanges||0),0);await page.getByRole('button',{name:'Xử lý ảnh Cover',exact:true}).click();await page.getByRole('button',{name:'Áp dụng ảnh',exact:true}).click();await page.getByRole('dialog',{name:'Xử lý ảnh Cover',exact:true}).waitFor({state:'detached'});assert.equal(writes.findLast(item=>item.kind==='sharp').storageKey,'cover-edit-restored.png');assert.equal(writes.findLast(item=>item.kind==='sharp').adjustment.shadowMode,'none');
  await page.reload();await page.getByText('Ảnh mới đang chờ xác nhận',{exact:true}).waitFor();await page.getByRole('button',{name:'Xử lý ảnh Cover',exact:true}).click();await page.getByRole('button',{name:'Xóa phông',exact:true}).click();await page.getByRole('button',{name:'Xóa phông lại',exact:true}).waitFor();assert.equal(writes.findLast(item=>item.kind==='rembg').storageKey,'cover-edit-restored.png','restored opaque canvas must not revert to its unrotated ancestor');await page.getByRole('button',{name:'Đóng',exact:true}).click();
  draftStatus=503;await page.reload();await page.getByRole('button',{name:'Thử tải lại Cover',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Đổi ảnh Cover',exact:true}).isEnabled(),false);draftStatus=200;await page.getByRole('button',{name:'Thử tải lại Cover',exact:true}).click();await page.getByText('Ảnh mới đang chờ xác nhận',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Đổi ảnh Cover',exact:true}).click();await page.getByRole('button',{name:'Chọn ảnh mô phỏng',exact:true}).click();await page.getByRole('dialog',{name:'Chọn ảnh Cover storefront',exact:true}).waitFor({state:'detached'});assert.equal(writes.findLast(item=>item.kind==='select').storageKey,'inbox-selected.jpg');await page.reload();await page.getByText('Ảnh mới đang chờ xác nhận',{exact:true}).waitFor();await page.getByRole('button',{name:'Xử lý ảnh Cover',exact:true}).click();await page.getByRole('button',{name:'Áp dụng ảnh',exact:true}).click();await page.getByRole('dialog',{name:'Xử lý ảnh Cover',exact:true}).waitFor({state:'detached'});assert.equal(writes.findLast(item=>item.kind==='sharp').storageKey,'canonical-selected.jpg');assert.equal(await page.evaluate(()=>window.__coverChanges||0),0);
  await page.reload();await page.getByRole('button',{name:'Dùng ảnh trước xử lý',exact:true}).click();
  await page.getByRole('button',{name:'Dùng ảnh trước xử lý',exact:true}).waitFor({state:'detached'});
  assert.equal(writes.findLast(item=>item.kind==='select').storageKey,'original-restored.jpg');
  assert.equal(await page.evaluate(()=>window.__coverChanges||0),0,'recovery must not confirm public Cover');
  assert.deepEqual(errors,[]);console.log('PASS unified Cover editor 320/390/768/1440: no external provider UI, capability-gated rembg, busy guard, cutout source and shadow preserved through Sharp, no implicit Cover confirmation, usable fallback, no overflow.');
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
