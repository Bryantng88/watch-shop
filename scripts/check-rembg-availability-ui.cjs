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
 const entry=`import React from 'react';import{createRoot}from'react-dom/client';import{AdminButtonProvider}from'@/domains/shared/ui/admin-design-contract/AdminButton';import{ADMIN_DARK_COLORS}from'@/domains/shared/ui/admin-design-contract/admin-ui.foundation';import Cover from './src/domains/watch/ui/edit/WatchImageSection';if(new URLSearchParams(location.search).has('dark')){document.documentElement.dataset.adminAppearance='dark';for(const[k,v]of Object.entries(ADMIN_DARK_COLORS))document.documentElement.style.setProperty('--admin-color-'+k,v);}createRoot(document.getElementById('root')).render(<AdminButtonProvider><Cover sectionMode="cover" poolImages={[]} galleryImages={[]} onPoolImagesChange={()=>{}} onGalleryImagesChange={()=>{}} productId="watch" watchId="watch" hideReviewActions coverImage={{key:'source.jpg',url:'/source.jpg'}} onCoverImageChange={()=>window.__coverChanges=(window.__coverChanges||0)+1}/></AdminButtonProvider>);`;
 const built=await esbuild.build({stdin:{contents:entry,resolveDir:root,loader:'tsx'},bundle:true,jsx:'automatic',format:'iife',write:false,outdir:'/tmp/rembg-capability-fixture',plugins:[{name:'ports',setup(b){
  b.onResolve({filter:/.*/},a=>Object.hasOwn(stubs,a.path)?{path:a.path,namespace:'port'}:undefined);
  b.onLoad({filter:/.*/,namespace:'port'},a=>({contents:stubs[a.path],loader:'tsx',resolveDir:root}));
  b.onResolve({filter:/^@\//},a=>({path:['.ts','.tsx','/index.ts'].map(ext=>path.join(a.path.includes('/admin-design-contract/')?shared:root,'src',a.path.slice(2))+ext).find(file=>fs.existsSync(file))}));
 }}]});
 const globalCss=process.env.COVER_EDITOR_GLOBAL_CSS?fs.readFileSync(process.env.COVER_EDITOR_GLOBAL_CSS,'utf8'):(await require('postcss')([require('tailwindcss')({...require('../tailwind.config.js'),content:[path.join(root,'src/**/*.{ts,tsx}')]})]).process(fs.readFileSync(path.join(root,'src/app/globals.css'),'utf8'),{from:undefined})).css;
 const code=built.outputFiles.find(f=>f.path.endsWith('.js')).text,css=globalCss+'\n'+built.outputFiles.filter(f=>f.path.endsWith('.css')).map(f=>f.text).join('\n');
 let available=true,capabilityStatus=200,recoverDraft=false,draftStatus=200,selectedDraftKey='cover-edit-restored.png';const writes=[];let maskLoads=0,maskSourceFail=false,maskSourceHang=false,maskApplyStatus=200,maskInvalidResponse=false;
 const image=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="600"><rect width="320" height="600" fill="white"/><rect x="139" y="58" width="42" height="480" rx="12" fill="#795749"/><ellipse cx="164" cy="304" rx="72" ry="83" fill="#c0c6cb"/><ellipse cx="160" cy="300" rx="67" ry="78" fill="#f4eee0" stroke="#929ca3" stroke-width="5"/><path d="M160 300L160 250M160 300L190 320" stroke="#273445" stroke-width="4"/></svg>')).png().toBuffer();
 const maskCutout=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="600"><defs><clipPath id="retained"><rect y="210" width="320" height="390"/></clipPath></defs><g clip-path="url(#retained)"><rect x="139" y="58" width="42" height="480" rx="12" fill="#795749"/><ellipse cx="164" cy="304" rx="72" ry="83" fill="#c0c6cb"/><ellipse cx="160" cy="300" rx="67" ry="78" fill="#f4eee0" stroke="#929ca3" stroke-width="5"/><path d="M160 300L160 250M160 300L190 320" stroke="#273445" stroke-width="4"/></g></svg>')).png().toBuffer();
 const server=http.createServer(async(req,res)=>{
  if(req.url.includes('/storefront-image/mask')){
   const url=new URL(req.url,'http://fixture');
   if(req.method==='GET'){maskLoads++;if(maskSourceHang)return;if(maskSourceFail){res.statusCode=503;res.setHeader('content-type','application/json');return res.end(JSON.stringify({error:'Chưa tải được ảnh mô phỏng.'}));}res.setHeader('content-type','image/png');return res.end(url.searchParams.get('image')==='source'?image:maskCutout);}
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);writes.push({kind:body.action==='preview'?'mask-preview':'mask-apply',...body});
   if(body.action==='preview'){res.setHeader('content-type','image/png');return res.end(image);}
   res.setHeader('content-type','application/json');res.statusCode=maskApplyStatus;
   return res.end(JSON.stringify(maskApplyStatus!==200?{error:'Chưa lưu được ảnh mô phỏng. Thử lại.'}:{data:{storageKey:maskInvalidResponse?'cover-edit-invalid.png':'cover-edit-mask.png',sourceStorageKey:'source.jpg',...(maskInvalidResponse?{}:{cutoutStorageKey:'cover-cutout-mask.png'})}}));
  }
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
  // New tools use the real parent/dialog/brush. Processing responses remain synthetic.
  for(const width of [390,1440])for(const dark of [false,true]){
   recoverDraft=false;draftStatus=200;available=true;capabilityStatus=200;maskSourceFail=false;maskApplyStatus=200;maskInvalidResponse=false;
   const brushPage=await browser.newPage({viewport:{width,height:1000},hasTouch:width===390,isMobile:width===390,deviceScaleFactor:width===390?2:1});
   const brushErrors=[];brushPage.on('pageerror',error=>brushErrors.push(error.message));
   await brushPage.goto('http://127.0.0.1:'+server.address().port+(dark?'/?dark=1':'/'));
   await brushPage.getByRole('button',{name:'Xử lý ảnh Cover',exact:true}).click();
   const editor=brushPage.getByRole('dialog',{name:'Xử lý ảnh Cover',exact:true});
   assert.equal(await editor.getByRole('button',{name:'Giữ lại',exact:true}).count(),0,'opaque source first follows the existing removal flow');
   await editor.getByRole('button',{name:'Xóa phông',exact:true}).click();await editor.getByRole('button',{name:'Xóa phông lại',exact:true}).waitFor();
   if(width===1440&&dark){maskSourceHang=true;await brushPage.clock.install();const pending=brushPage.waitForRequest(request=>request.method()==='GET'&&request.url().includes('/storefront-image/mask'));await editor.getByRole('button',{name:'Giữ lại',exact:true}).click();await pending;await brushPage.clock.fastForward(60001);await editor.getByText('Tải ảnh quá lâu. Hãy thử lại.',{exact:true}).waitFor();maskSourceHang=false;}
   else{maskSourceFail=true;await editor.getByRole('button',{name:'Giữ lại',exact:true}).click();}
   await editor.getByRole('button',{name:'Thử tải lại ảnh',exact:true}).waitFor();
   maskSourceFail=false;await editor.getByRole('button',{name:'Thử tải lại ảnh',exact:true}).click();await editor.getByRole('button',{name:'Phóng to ảnh',exact:true}).waitFor({state:'visible'});
   await brushPage.waitForFunction(()=>{const b=document.querySelector('button[aria-label="Phóng to ảnh"]');return b&&!b.disabled;});
   const target=editor.getByLabel('Vùng chỉnh ảnh bằng cọ',{exact:true});
   const sourcePoint=async(x,y,zoom=1,panY=0)=>{const b=await target.boundingBox(),scale=Math.min((b.width-24)/320,(b.height-24)/600)*zoom;return{x:b.x+(b.width-320*scale)/2+x*scale,y:b.y+(b.height-600*scale)/2+panY+y*scale};};
   const pixel=async p=>target.evaluate((el,p)=>{const r=el.getBoundingClientRect();return Array.from(el.getContext('2d').getImageData(Math.round((p.x-r.left)*el.width/r.width),Math.round((p.y-r.top)*el.height/r.height),1,1).data);},p);
   const stamp=async p=>{if(width===390){const touch=await brushPage.context().newCDPSession(brushPage);await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y}]});await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:p.x,y:p.y+3}]});await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await touch.detach();}else{await brushPage.mouse.move(p.x,p.y);await brushPage.mouse.down();await brushPage.mouse.up();}};
   await editor.getByRole('button',{name:'Hiện ảnh gốc mờ',exact:true}).click();
   await editor.getByRole('slider',{name:'Cỡ cọ',exact:true}).fill('12');
   let p=await sourcePoint(160,110);assert.equal((await pixel(p))[3],0,'missing upper strap starts transparent');
   await stamp(p);await brushPage.waitForFunction(()=>!document.querySelector('button[aria-label="Hoàn tác nét cọ"]').disabled);
   assert.deepEqual(await pixel(p),[121,87,73,255],'keep restores the exact source strap color');
   await editor.getByRole('button',{name:'Xóa',exact:true}).click();const face=await sourcePoint(160,300);await stamp(face);assert.equal((await pixel(face))[3],0);
   await editor.getByRole('button',{name:'Hoàn tác nét cọ',exact:true}).click();assert.equal((await pixel(face))[3],255,'undo restores the previous mask');
   if(width===1440){await target.focus();await brushPage.keyboard.press('Control+z');}else await editor.getByRole('button',{name:'Hoàn tác nét cọ',exact:true}).click();
   assert.equal((await pixel(p))[3],0);assert.equal(await editor.getByRole('button',{name:'Hoàn tác nét cọ',exact:true}).isDisabled(),true);
   if(width===1440){
    await editor.getByRole('button',{name:'Giữ lại',exact:true}).click();await brushPage.mouse.move(p.x,p.y);await brushPage.mouse.down();
    await target.dispatchEvent('pointercancel',{pointerId:1,pointerType:'mouse',isPrimary:true});await brushPage.mouse.up();assert.equal((await pixel(p))[3],0,'cancelled drag does not leave a partial stroke');
   }
   await editor.getByRole('button',{name:'Phóng to ảnh',exact:true}).click();
   await editor.getByRole('button',{name:'Di chuyển ảnh',exact:true}).click();const bounds=await target.boundingBox();await brushPage.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);await brushPage.mouse.down();await brushPage.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2+30,{steps:3});await brushPage.mouse.up();
   await editor.getByRole('button',{name:'Giữ lại',exact:true}).click();p=await sourcePoint(160,110,1.25,30);await stamp(p);assert.deepEqual(await pixel(p),[121,87,73,255],'zoomed/panned pointer mapping restores the same source pixel');
   const loaded=maskLoads;await editor.getByRole('button',{name:'Kết quả',exact:true}).click();await editor.getByRole('button',{name:'Giữ lại',exact:true}).click();await editor.getByRole('button',{name:'Kết quả',exact:true}).click();assert.equal(maskLoads,loaded,'mode switches retain decoded originals rather than downloading again');
   await editor.getByRole('button',{name:'Giữ lại',exact:true}).click();
   await fs.promises.mkdir(path.join(root,'.generated/cover-mask'),{recursive:true});await brushPage.screenshot({path:path.join(root,'.generated/cover-mask',(width===390?'mobile':'desktop')+(dark?'-dark':'')+'.png')});
   await editor.getByRole('button',{name:'Kết quả',exact:true}).click();
   maskApplyStatus=503;await editor.getByRole('button',{name:'Áp dụng ảnh',exact:true}).click();await editor.getByText('Chưa lưu được ảnh mô phỏng. Thử lại.',{exact:true}).waitFor();
   await brushPage.waitForFunction(()=>{const b=[...document.querySelectorAll('button')].find(el=>el.textContent==='Áp dụng ảnh');return b&&!b.disabled;});
   assert.equal(await editor.getByRole('button',{name:'Áp dụng ảnh',exact:true}).isEnabled(),true,'apply failure keeps draft available for an explicit retry');
   const failed=writes.findLast(item=>item.kind==='mask-apply');assert.equal(failed.storageKey,'cover-cutout-new.png');assert.equal(failed.sourceStorageKey,'source.jpg');assert.equal(failed.strokes.length,1);assert(Math.abs(failed.strokes[0].points[0].x-.5)<.005);assert(Math.abs(failed.strokes[0].points[0].y-110/600)<.005);
   maskApplyStatus=200;
   if(width===1440&&!dark){maskInvalidResponse=true;await editor.getByRole('button',{name:'Áp dụng ảnh',exact:true}).click();await editor.getByText('Chưa nhận được vùng ảnh đã chỉnh.',{exact:true}).waitFor();assert.equal(await brushPage.locator('img[src*="cover-edit-invalid"]').count(),0,'incomplete Apply response cannot change pending Cover');await brushPage.waitForFunction(()=>{const b=[...document.querySelectorAll('button')].find(el=>el.textContent==='Áp dụng ảnh');return b&&!b.disabled;});maskInvalidResponse=false;}
   await editor.getByRole('button',{name:'Áp dụng ảnh',exact:true}).click();await editor.waitFor({state:'detached'});const applied=writes.findLast(item=>item.kind==='mask-apply');assert.deepEqual(applied,failed,'retry preserves original/cutout, layout and normalized stroke coordinates');
   assert.equal(await brushPage.evaluate(()=>window.__coverChanges||0),0,'brush Apply remains pending, never publishes Cover');
   await brushPage.getByRole('button',{name:'Xử lý ảnh Cover',exact:true}).click();await brushPage.getByRole('button',{name:'Áp dụng ảnh',exact:true}).click();await editor.waitFor({state:'detached'});assert.equal(writes.findLast(item=>item.kind==='sharp').storageKey,'cover-cutout-mask.png','subsequent Sharp edit keeps corrected alpha source');
   assert(await brushPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(brushErrors,[]);await brushPage.close();
  }
  console.log('PASS actual Cover parent/dialog/brush at desktop/phone DPR2 and light/dark: source-load retry, exact restore/erase/undo pixels, keyboard undo, pointer cancellation, zoom/pan mapping, no repeated source loads, apply failure/retry, corrected alpha retained for later Sharp edits and no publication.');
  assert.deepEqual(errors,[]);console.log('PASS unified Cover editor 320/390/768/1440: no external provider UI, capability-gated rembg, busy guard, cutout source and shadow preserved through Sharp, no implicit Cover confirmation, usable fallback, no overflow.');
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
