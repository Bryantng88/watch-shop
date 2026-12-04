/* eslint-disable @typescript-eslint/no-require-imports -- Isolated adapter/application tests with explicit process/media ports. */
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const Module = require('node:module');
const path = require('node:path');
const esbuild = require('esbuild');
const sharp = require('sharp');
const root = path.resolve(__dirname, '..');
async function load(file, stubs) {
 const result = await esbuild.build({ entryPoints: [path.join(root,file)], bundle:true, platform:'node', format:'cjs', write:false, packages:'external', plugins:[{name:'test-ports',setup(build){
  build.onResolve({filter:/.*/},args=>Object.hasOwn(stubs,args.path)?{path:args.path,namespace:'port'}:undefined);
  build.onLoad({filter:/.*/,namespace:'port'},args=>({contents:stubs[args.path],loader:'js'}));
 }}]});
 const m=new Module(path.join(root,file),module);m.filename=path.join(root,file);m.paths=module.paths;m._compile(result.outputFiles[0].text,m.filename);return m.exports;
}
(async()=>{
 const adapter=await load('src/domains/watch/server/rembg-trial.ts',{'node:child_process':'export const spawn=(...args)=>globalThis.__rembgSpawn(...args)'});
 const config={WATCH_REMBG_TRIAL_ENABLED:'1',WATCH_REMBG_MODEL_SHA256:'a'.repeat(64),DATABASE_URL:'postgresql://fixture:fixture@watch-shop-staging-db/watch_shop_storefront_staging'};
 assert.throws(()=>adapter.rembgTrialConfig({}),/staging/);
 assert.throws(()=>adapter.rembgTrialConfig({...config,DATABASE_URL:'postgresql://fixture:fixture@prod/watch_shop'}),/staging/);
 assert.throws(()=>adapter.rembgTrialConfig({...config,WATCH_REMBG_MODEL_SHA256:'bad'}),/model/);
 assert.equal(adapter.rembgTrialConfig(config).modelSha,config.WATCH_REMBG_MODEL_SHA256);
 const saved={};for(const key of Object.keys(config)){saved[key]=process.env[key];process.env[key]=config[key];}
 process.env.REMBG_SECRET_CANARY='never-forward';
 let mode='success',active,invocations=0;
 globalThis.__rembgSpawn=(command,args,options)=>{
  invocations++;assert.equal(command,'/opt/rembg/bin/python');assert.equal(args[0],'-I');assert.equal(options.shell,false);assert.equal(options.env.DATABASE_URL,undefined);assert.equal(options.env.REMBG_SECRET_CANARY,undefined);
  const child=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();child.stdin=new PassThrough();child.kill=()=>{setImmediate(()=>child.emit('close',null));return true;};active=child;
  child.stdin.on('finish',()=>{if(mode==='success'){child.stdout.write(Buffer.from('fixture'));child.emit('close',0);}else if(mode==='failure')child.emit('close',1);else if(mode==='spawn-error')child.emit('error',new Error('private runtime details'));});return child;
 };
 try{
  assert.equal(Buffer.from(await adapter.segmentWithRembg(Buffer.from('image'))).toString(),'fixture');
  mode='failure';await assert.rejects(adapter.segmentWithRembg(Buffer.from('image')),/không xử lý/);
  mode='spawn-error';await assert.rejects(adapter.segmentWithRembg(Buffer.from('image')),/chưa có rembg/);
  mode='hold';const pending=adapter.segmentWithRembg(Buffer.from('image'));await assert.rejects(adapter.segmentWithRembg(Buffer.from('image')),/ảnh khác/);active.stdout.write('ok');active.emit('close',0);await pending;
  assert.equal(invocations,4);
  const source=await sharp({create:{width:32,height:40,channels:4,background:{r:70,g:80,b:90,alpha:0.7}}}).png().toBuffer();
  const test={source,cache:[],stores:0,segments:0,compose:0,mode:'success'};globalThis.__rembgTest=test;
  const app=await load('src/domains/watch/application/process-watch-cover-with-rembg.application.ts',{
   '@/domains/media/application':`export const getWatchMediaOwner=async()=>({});export const prepareWatchMediaSource=async()=>({watch:{id:'watch'},mediaObject:{id:'source',storageKey:'canonical/source.jpg'}});export const reuseWatchMediaDerivatives=async(input)=>{globalThis.__rembgTest.recipe=input.outputs;return globalThis.__rembgTest.cache};export const storeWatchMediaDerivatives=async(input)=>{const t=globalThis.__rembgTest;t.stores++;t.stored=input;return input.outputs.map(output=>({...output,key:output.variant+'.png'}))}`,
   '@/domains/media/storage':`export const mediaStorage={read:async()=>({bytes:globalThis.__rembgTest.source})}`,
   '../server/rembg-trial':`export const rembgTrialConfig=()=>({modelSha:'${'a'.repeat(64)}'});export const segmentWithRembg=async()=>{const t=globalThis.__rembgTest;t.segments++;if(t.mode==='failure')throw new Error('segmentation failed');return t.source;}`,
   './process-watch-cover-with-photoroom.application':`export const composeBasicStorefrontCover=async(bytes)=>{globalThis.__rembgTest.compose++;return bytes}`,
  });
  const input={productId:'watch',storageKey:'original.jpg'};
  const result=await app.processWatchCoverWithRembgApplication(input);assert.equal(result.storageKey,'cover-edit.png');assert.equal(result.cutoutStorageKey,'cover-cutout.png');assert.equal(test.stores,1);assert.equal(test.compose,1);assert.equal(test.stored.outputs[0].recipe.modelSha256,'a'.repeat(64));assert.equal(test.stored.sourceMediaObjectId,'source');
  test.cache=test.stored.outputs.map(o=>({...o,key:o.variant+'.png'}));const cached=await app.processWatchCoverWithRembgApplication(input);assert.equal(cached.reused,true);assert.equal(test.segments,1);assert.equal(test.stores,1);
  test.cache=[];test.mode='failure';await assert.rejects(app.processWatchCoverWithRembgApplication(input),/segmentation failed/);assert.equal(test.stores,1,'failed segmentation cannot store or publish a cover');
  test.mode='success';test.source=await sharp({create:{width:32,height:40,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).png().toBuffer();await assert.rejects(app.processWatchCoverWithRembgApplication(input),/ảnh trống/);assert.equal(test.stores,1);
  console.log('PASS rembg trial: staging/digest guards, subprocess isolation, concurrency/error recovery, derivative recipes/cache, unchanged source and no output on failure. Real segmentation quality not tested.');
 }finally{for(const [key,value]of Object.entries(saved)){if(value===undefined)delete process.env[key];else process.env[key]=value;}delete process.env.REMBG_SECRET_CANARY;delete globalThis.__rembgSpawn;delete globalThis.__rembgTest;}
})().catch(error=>{console.error(error);process.exitCode=1;});
