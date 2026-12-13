/* eslint-disable @typescript-eslint/no-require-imports -- Actual Cover client with synthetic capability/media ports. */
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path');
const esbuild=require('esbuild'),fs=require('node:fs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const root=path.resolve(__dirname,'..'),shared=process.env.ADMIN_SHARED_UI_ROOT||root;
(async()=>{
 const stubs={
  '@prisma/client':`export const TaskKind={OPERATION:'OPERATION'}`,
  '@/domains/shared/ui/transitions/workspace-transition-outcome':`export const notifyParentOfWorkspaceRefresh=()=>{}`,
  '@/components/media/MediaPickerMulti':`export default ()=>null`,
  '@/components/media/MediaBrowserDialog':`export default ()=>null`,
  '@/lib/media-profile':`export const resolveMediaPreviewSrc=()=>null`,
  './shared':`import React from 'react';export const SectionCard=({children,title})=><section><h2>{title}</h2>{children}</section>`,
  '../review/SectionReviewActions':`export default ()=>null`,
  '@/domains/shared/feedback/AppDialogProvider':`export const useAppDialog=()=>({confirm:async()=>true})`,
  '@/domains/shared/feedback/AppToastProvider':`export const useNotify=()=>({success(){},error(){}})`,
  '@/domains/shared/feedback/GuardNotice':`export default ()=>null`,
  '@/domains/task/actions/task.actions':`export const getTaskQuickCreateDataAction=async()=>({})`,
  '@/domains/task/ui/quick-create/TaskQuickCreateModal':`export default ()=>null`,
  '@/domains/shared/ui/icons':`export const TaskSignalIcon=()=>null`,
  '@/domains/coordination/ui/operation-delivery.client':`export const waitForOperationProjectionDeliveries=async()=>{}`,
  './PhotoRoomAdjustmentDialog':`export default ()=>null`,
  '@/domains/media/client/SharpMediaDialog':`export default ()=>null`,
 };
 const entry=`import React from 'react';import{createRoot}from'react-dom/client';import{AdminButtonProvider}from'@/domains/shared/ui/admin-design-contract/AdminButton';import Cover from './src/domains/watch/ui/edit/WatchImageSection';createRoot(document.getElementById('root')).render(<AdminButtonProvider><Cover sectionMode="cover" poolImages={[]} galleryImages={[]} onPoolImagesChange={()=>{}} onGalleryImagesChange={()=>{}} productId="watch" watchId="watch" hideReviewActions coverImage={{key:'source.jpg',url:'/source.jpg'}} onCoverImageChange={()=>window.__coverChanges=(window.__coverChanges||0)+1}/></AdminButtonProvider>);`;
 const built=await esbuild.build({stdin:{contents:entry,resolveDir:root,loader:'tsx'},bundle:true,jsx:'automatic',format:'iife',write:false,outdir:'/tmp/rembg-capability-fixture',plugins:[{name:'ports',setup(b){
  b.onResolve({filter:/.*/},a=>Object.hasOwn(stubs,a.path)?{path:a.path,namespace:'port'}:undefined);
  b.onLoad({filter:/.*/,namespace:'port'},a=>({contents:stubs[a.path],loader:'tsx',resolveDir:root}));
  b.onResolve({filter:/^@\//},a=>({path:['.ts','.tsx','/index.ts'].map(ext=>path.join(a.path.includes('/admin-design-contract/')?shared:root,'src',a.path.slice(2))+ext).find(file=>fs.existsSync(file))}));
 }}]});
 const code=built.outputFiles.find(f=>f.path.endsWith('.js')).text,css=built.outputFiles.filter(f=>f.path.endsWith('.css')).map(f=>f.text).join('\n');
 let available=true,capabilityStatus=200;const writes=[];
 const server=http.createServer(async(req,res)=>{
  if(req.url.includes('/storefront-image/photoroom')){res.setHeader('content-type','application/json');if(req.method==='GET'){res.statusCode=capabilityStatus;return res.end(JSON.stringify({rembg:available}));}let body='';for await(const chunk of req)body+=chunk;writes.push(JSON.parse(body));return res.end(JSON.stringify({data:{storageKey:'cover-edit.png',sourceStorageKey:'source.jpg',cutoutStorageKey:'cover-cutout.png'}}));}
  res.setHeader('content-type','text/html;charset=utf-8');res.end('<meta name="viewport" content="width=device-width"><style>'+css+'</style><div id="root"></div><script>'+code+'</script>');
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let browser;
 try{browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const width of [390,1440]){await page.setViewportSize({width,height:1000});available=true;capabilityStatus=200;await page.goto('http://127.0.0.1:'+server.address().port);const action=page.getByRole('button',{name:'Xóa phông rembg',exact:true});await action.waitFor();await action.click();await page.getByText('Ảnh mới đang chờ xác nhận',{exact:true}).waitFor();assert.equal(writes.at(-1).provider,'rembg');assert.equal(writes.at(-1).storageKey,'source.jpg');assert.equal(await page.evaluate(()=>window.__coverChanges||0),0,'processing must not confirm/select the Cover');
   available=false;await page.reload();await page.getByRole('button',{name:'Xử lý PhotoRoom',exact:true}).waitFor();assert.equal(await action.count(),0);
   available=true;capabilityStatus=403;await page.reload();await page.getByRole('button',{name:'Xử lý PhotoRoom',exact:true}).waitFor();assert.equal(await action.count(),0);
  }assert.deepEqual(errors,[]);console.log('PASS Cover client 390/1440: runtime capability shows rembg without a public build flag; processing only sets a pending preview; disabled/unauthorized metadata leaves existing tools available.');
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
