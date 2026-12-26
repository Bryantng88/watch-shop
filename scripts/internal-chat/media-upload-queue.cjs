/* eslint-disable @typescript-eslint/no-require-imports -- Real composer with controlled upload promises; no storage writes. */
const {build}=require('../lib/admin-fixture-esbuild.cjs'),{chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright'),assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path');
(async()=>{
 const root=path.resolve(__dirname,'../..');
 const built=await build({stdin:{resolveDir:root,loader:'tsx',contents:`import React,{useRef,useState}from'react';import{createRoot}from'react-dom/client';import{ChatMediaComposer}from'./src/domains/internal-chat/ui/ChatMediaComposer';import{createChatStore}from'./src/domains/internal-chat/ui/chat-store';window.orderStore=createChatStore('owner');window.realUpload=new URLSearchParams(location.search).has('real');
 const scope={};window.jobs=[];window.completed=[];window.errors=[];window.active=0;window.maxActive=0;
 function Fixture(){const ref=useRef(null),[count,setCount]=useState(0),[shown,setShown]=useState(true);window.add=names=>ref.current.add(names.map(name=>new File(['fixture'],name,{type:'application/pdf'})));window.toggle=()=>setShown(value=>!value);return <>{shown&&<ChatMediaComposer ref={ref} scope={scope} conversationId="room" count={count} disabled={false} onBusy={value=>window.busy=value} onError={error=>window.errors.push(error)} upload={(file,id)=>window.realUpload?window.orderStore.upload('room',file,id).then(value=>{setCount(count=>count+1);return value}):new Promise((resolve,reject)=>{window.active++;window.maxActive=Math.max(window.maxActive,window.active);window.jobs.push({name:file.name,id,finish:(fail=false)=>{window.active--;if(fail)reject(Error('Fixture upload failed'));else{window.completed.push(id);setCount(value=>value+1);resolve({id});}}});})}/>}</>};createRoot(document.getElementById('root')).render(<Fixture/>);`},bundle:true,write:false,format:'iife',jsx:'automatic',plugins:[{name:'image-port',setup(b){b.onResolve({filter:/^next\/image$/},()=>({path:'image',namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},()=>({loader:'tsx',resolveDir:root,contents:`import React from'react';export default function Image({unoptimized,...props}){return <img {...props}/>}`}));}}]});
 const server=http.createServer((_req,res)=>{res.setHeader('content-type','text/html');res.end('<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script>'+built.outputFiles.find(f=>f.path.endsWith('.js')).text+'</script>');});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});
 try{const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>Boolean(window.add));
  await page.evaluate(()=>window.add(['one.pdf','two.pdf','three.pdf']));await page.waitForFunction(()=>window.jobs.length===2);assert.equal(await page.evaluate(()=>window.active),2);
  await page.evaluate(()=>window.add(['blocked.pdf']));assert.equal(await page.evaluate(()=>window.errors.length),1);
  await page.evaluate(()=>window.jobs[0].finish());await page.waitForFunction(()=>window.jobs.length===3);assert.equal(await page.evaluate(()=>window.active),2);
  await page.evaluate(()=>{window.jobs[1].finish(true);window.jobs[2].finish();});await page.getByRole('button',{name:'Thử tải lại two.pdf'}).waitFor();
  assert.equal(await page.evaluate(()=>window.busy),true,'failed pending attachment still blocks send');
  await page.getByRole('button',{name:'Thử tải lại two.pdf'}).click();await page.waitForFunction(()=>window.jobs.length===4);assert.equal(await page.evaluate(()=>window.jobs[1].id===window.jobs[3].id),true,'retry retains stable upload identity');
  await page.evaluate(()=>window.toggle());await page.waitForFunction(()=>document.querySelector('input')===null);await page.evaluate(()=>window.toggle());await page.getByRole('status').waitFor();assert.equal(await page.evaluate(()=>window.jobs.length),4,'remount does not duplicate running uploads');
  await page.evaluate(()=>window.jobs[3].finish());await page.waitForFunction(()=>window.busy===false);assert.equal(await page.evaluate(()=>window.maxActive),2);assert.equal(await page.evaluate(()=>new Set(window.completed).size),3);assert.equal(await page.getByRole('status').count(),0);
  await page.evaluate(()=>{window.fetches=[];window.fetch=(_url,init)=>new Promise(resolve=>window.fetches.push({file:init.body.get('file').name,id:init.body.get('uploadId'),finish:(fail=false)=>resolve(new Response(JSON.stringify(fail?{error:'fixture failure'}:{id:init.body.get('uploadId'),name:init.body.get('file').name,url:'/file',mimeType:'application/pdf',size:7}),{status:fail?503:200}))}));window.uploadResults=Promise.allSettled(['first.pdf','second.pdf'].map((name,i)=>window.orderStore.upload('room',new File(['fixture'],name,{type:'application/pdf'}),'order-'+i)));});
  await page.waitForFunction(()=>window.fetches.length===2);await page.evaluate(()=>window.fetches[1].finish());assert.equal(await page.evaluate(()=>window.orderStore.draft('room').attachments.length),0,'fast second response waits for first draft commit');await page.evaluate(()=>window.fetches[0].finish());await page.evaluate(()=>window.uploadResults);assert.deepEqual(await page.evaluate(()=>window.orderStore.draft('room').attachments.map(file=>file.name)),['first.pdf','second.pdf']);
  await page.evaluate(()=>{window.uploadResults=Promise.allSettled(['failed.pdf','last.pdf'].map((name,i)=>window.orderStore.upload('room',new File(['fixture'],name,{type:'application/pdf'}),'failure-'+i)));});await page.waitForFunction(()=>window.fetches.length===4);await page.evaluate(()=>{window.fetches[3].finish();window.fetches[2].finish(true);});const outcomes=await page.evaluate(async()=>(await window.uploadResults).map(row=>row.status));assert.deepEqual(outcomes,['rejected','fulfilled']);assert.equal(await page.evaluate(()=>window.orderStore.draft('room').attachments.at(-1).name),'last.pdf');
  // Use the real composer, preparation helper and store with a virtual clock.
  // Network/storage responses are controlled; no real account or storage writes.
  for(const failure of ['slow-success','deadline','native-abort','network','body-deadline','native-body-abort','body-network','invalid-ack','forbidden','expired']){
    const uploadPage=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await uploadPage.clock.install();
    await uploadPage.goto('http://127.0.0.1:'+server.address().port+'/?real=1');
    await uploadPage.waitForFunction(()=>Boolean(window.add));
    const image=await uploadPage.evaluate(async()=>{const canvas=document.createElement('canvas');canvas.width=canvas.height=16;canvas.getContext('2d').fillRect(0,0,16,16);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg'));return Array.from(new Uint8Array(await blob.arrayBuffer()));});
    await uploadPage.evaluate(()=>{
      window.fileRequests=[];window.fetch=(_url,init)=>new Promise((resolve,reject)=>{
        const file=init.body.get('file'),id=init.body.get('uploadId'),signal=init.signal;
        const request={id,file,signal,finish:(status=200,body)=>resolve(new Response(JSON.stringify(body||{id,name:file.name,url:'/api/admin/internal-chat/files/'+id,mimeType:file.type,size:file.size}),{status})),fail:error=>reject(error),bodyFailure:error=>resolve(new Response(new ReadableStream({start(controller){controller.error(error);}}))),headersOnly:()=>resolve(new Response(new ReadableStream({start(controller){signal.addEventListener('abort',()=>controller.error(signal.reason),{once:true});}})))};
        signal.addEventListener('abort',()=>reject(signal.reason),{once:true});window.fileRequests.push(request);
      });
    });
    await uploadPage.getByLabel('Chụp ảnh bằng camera',{exact:true}).setInputFiles({name:'camera.jpg',mimeType:'image/jpeg',buffer:Buffer.from(image)});
    await uploadPage.waitForFunction(()=>window.fileRequests.length===1);
    if(failure==='slow-success'){
      await uploadPage.clock.fastForward(21000);
      assert.equal(await uploadPage.evaluate(()=>window.fileRequests[0].signal.aborted),false,'upload survives the old 20-second cutoff');
      assert.equal(await uploadPage.evaluate(()=>window.busy),true,'send stays blocked until storage confirms the file');
      await uploadPage.evaluate(()=>window.fileRequests[0].finish());
      await uploadPage.waitForFunction(()=>window.busy===false);
      assert.equal(await uploadPage.evaluate(()=>window.orderStore.draft('room').attachments.length),1);
    }else{
      if(failure==='deadline'||failure==='body-deadline'){
        if(failure==='body-deadline')await uploadPage.evaluate(()=>window.fileRequests[0].headersOnly());
        await uploadPage.clock.fastForward(60001);
      }else if(failure==='native-abort')await uploadPage.evaluate(()=>window.fileRequests[0].fail(new DOMException('Fetch is aborted','AbortError')));
      else if(failure==='native-body-abort')await uploadPage.evaluate(()=>window.fileRequests[0].bodyFailure(new DOMException('Fetch is aborted','AbortError')));
      else if(failure==='body-network')await uploadPage.evaluate(()=>window.fileRequests[0].bodyFailure(new TypeError('Load failed')));
      else if(failure==='invalid-ack')await uploadPage.evaluate(()=>window.fileRequests[0].finish(200,{}));
      else if(failure==='network')await uploadPage.evaluate(()=>window.fileRequests[0].fail(new TypeError('Load failed')));
      else if(failure==='forbidden')await uploadPage.evaluate(()=>window.fileRequests[0].finish(403,{error:'Bạn không có quyền tải ảnh.'}));
      else await uploadPage.evaluate(()=>window.orderStore.dispose());
      const retry=uploadPage.getByRole('button',{name:'Thử tải lại camera.jpg',exact:true});await retry.waitFor();
      const message=await uploadPage.getByRole('status').innerText();
      if(failure==='forbidden')assert.equal(message,'Bạn không có quyền tải ảnh.','preserve the server authorization error');
      else if(failure==='invalid-ack')assert.equal(message,'Chưa xác nhận tải xong. Thử lại.');
      else if(failure==='expired')assert.match(message,/Phiên chat đã kết thúc/,'session cancellation stays distinct from an upload outage');
      else assert.equal(message,'Tải ảnh/tệp bị gián đoạn. Thử lại.');
      assert.equal(await uploadPage.evaluate(()=>window.busy),true);
      assert.equal(await uploadPage.locator('img').count(),1,'failed camera image remains available');
      assert.equal(await uploadPage.evaluate(()=>window.orderStore.draft('room').attachments.length),0,'a failed/incomplete response never attaches an empty file');
      assert.equal(await uploadPage.evaluate(()=>window.fileRequests.length),1,'no automatic write retry');
      if(failure!=='expired'&&failure!=='forbidden'){
        await retry.click();await uploadPage.waitForFunction(()=>window.fileRequests.length===2);
        assert(await uploadPage.evaluate(async()=>{const[a,b]=window.fileRequests;return a.id===b.id&&a.file.type===b.file.type&&a.file.size===b.file.size&&String(new Uint8Array(await a.file.arrayBuffer()))===String(new Uint8Array(await b.file.arrayBuffer()));}),'manual retry reuses the exact prepared image and upload ID');
        await uploadPage.evaluate(()=>window.fileRequests[1].finish());await uploadPage.waitForFunction(()=>window.busy===false);
        assert.equal(await uploadPage.evaluate(()=>window.orderStore.draft('room').attachments.length),1);
        assert.equal(await uploadPage.getByRole('status').count(),0);
      }
    }
    await uploadPage.close();
  }
  const readPage=await browser.newPage();await readPage.clock.install();await readPage.goto('http://127.0.0.1:'+server.address().port);await readPage.waitForFunction(()=>Boolean(window.add));
  await readPage.evaluate(()=>{window.fetch=(_url,init)=>new Promise((_resolve,reject)=>init.signal.addEventListener('abort',()=>reject(init.signal.reason),{once:true}));window.readOutcome=null;window.orderStore.storageSummary().then(()=>window.readOutcome='success',error=>window.readOutcome=error.name);});
  await readPage.clock.fastForward(20001);assert.equal(await readPage.evaluate(()=>window.readOutcome),'AbortError','ordinary chat reads retain their existing 20-second budget');
  await readPage.evaluate(()=>{window.cancel=new AbortController();window.readOutcome=null;window.orderStore.receiptBatch('room',['message'],window.cancel.signal).then(()=>window.readOutcome='success',error=>window.readOutcome=error.name);window.cancel.abort();});
  await readPage.waitForFunction(()=>window.readOutcome!==null);assert.equal(await readPage.evaluate(()=>window.readOutcome),'AbortError','external cancellation remains observable to receipt reads');await readPage.close();
  console.log('PASS actual camera-image preparation/composer/store: slow upload beyond 20s, 60s deadline including response body, native abort/network/session/auth errors, retained image, no automatic writes, same-ID/bytes manual retry and unchanged read cancellation. Controlled storage responses; no production latency claim.');
  console.log('PASS picker order despite reversed upload responses and failed predecessor without deadlock.');
  console.log('PASS bounded two-upload concurrency, queue progress, failed-send blocking, stable retry ID and in-flight remount without duplication. Controlled uploads; no throughput claim.');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(error=>{console.error(error);process.exitCode=1;});
