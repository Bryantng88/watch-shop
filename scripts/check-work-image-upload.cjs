/* eslint-disable @typescript-eslint/no-require-imports -- Browser image preparation regression with real canvas encoding. */
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const esbuild=require('esbuild');
(async()=>{
 const built=await esbuild.build({stdin:{contents:"export * from './src/domains/work-media/ui/prepare-work-image-upload'",resolveDir:path.resolve(__dirname,'..'),loader:'ts'},bundle:true,format:'iife',globalName:'imageUpload',write:false});
 const server=http.createServer((_req,res)=>{res.setHeader('content-type','text/html');res.end('<script>'+built.outputFiles[0].text+'</script>');});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
 try{
  const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port);
  const result=await page.evaluate(async()=>{
   const {prepareWorkImageUpload,WORK_IMAGE_UPLOAD_BYTES}=window.imageUpload;
   const canvas=document.createElement('canvas');canvas.width=1400;canvas.height=1400;const context=canvas.getContext('2d');const pixels=context.createImageData(1400,1400);let seed=123;
   for(let i=0;i<pixels.data.length;i+=4){for(let c=0;c<3;c++){seed=(Math.imul(seed,1664525)+1013904223)|0;pixels.data[i+c]=seed>>>24;}pixels.data[i+3]=i%12===0?0:255;}context.putImageData(pixels,0,0);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));const original=new File([blob],'ảnh thử.png',{type:'image/png',lastModified:1000});
   const prepared=await prepareWorkImageUpload(original);const decoded=await createImageBitmap(prepared);const dimensions=[decoded.width,decoded.height];const check=document.createElement("canvas");check.width=decoded.width;check.height=decoded.height;const checkContext=check.getContext("2d");checkContext.drawImage(decoded,0,0);const alpha=checkContext.getImageData(0,0,1,1).data[3];decoded.close();
   const small=new File(['fixture'],'small.webp',{type:'image/webp'});
   const animation=new Uint8Array(1000000);animation.set([86,80,56,88],12);animation[20]=2;let animatedRejected=false;try{await prepareWorkImageUpload(new File([animation],'animated.webp',{type:'image/webp'}))}catch(error){animatedRejected=error.message.includes('ảnh tĩnh')}
   const errors=[];for(const file of [new File(['bad'],'bad.pdf',{type:'application/pdf'}),new File([new Uint8Array(11*1024*1024)],'large.png',{type:'image/png'}),new File([new Uint8Array(1000000)],'broken.jpg',{type:'image/jpeg'})]){try{await prepareWorkImageUpload(file)}catch{errors.push(true)}}
   return {original:original.size,prepared:prepared.size,limit:WORK_IMAGE_UPLOAD_BYTES,name:prepared.name,mime:prepared.type,modified:prepared.lastModified,dimensions,alpha,animatedRejected,smallUnchanged:await prepareWorkImageUpload(small)===small,retryUnchanged:await prepareWorkImageUpload(prepared)===prepared,errors:errors.length};
  });
  assert(result.original>1024*1024);assert(result.prepared<=result.limit);assert.equal(result.name,'ảnh thử.png');assert.equal(result.mime,'image/webp');assert.equal(result.modified,1000);assert(result.alpha<255);assert(result.dimensions.every(n=>n>0&&n<=2048));assert(result.animatedRejected);assert(result.smallUnchanged);assert(result.retryUnchanged);assert.equal(result.errors,3);
  console.log('PASS browser upload: large PNG reduced below ingress budget, readable dimensions, name/mtime, small-file and retry identity, invalid/oversize/corrupt rejection.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
