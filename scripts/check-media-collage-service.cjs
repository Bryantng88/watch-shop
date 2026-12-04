/* eslint-disable @typescript-eslint/no-require-imports -- Isolated service ports; no NAS or real DB. */
const assert = require('node:assert/strict');
const path = require('node:path');
const sharp = require('sharp');
const esbuild = require('esbuild');
(async()=>{
  const writes=[],registrations=[],reads=[],stored=new Set();let exists=true,sourceSize=200,contentJson={theme:{label:"Seiko vintage"}},watches=[{watchId:"w1"},{watchId:"w2"}];
  const source=await sharp({create:{width:80,height:100,channels:3,background:'#85745b'}}).png().toBuffer();
  global.__collagePorts={
    findCollagePost:async()=>exists?{id:'post-fixture',contentJson,watches}:null,
    registerExistingMediaObject:async input=>{registrations.push(input);return {storageKey:input.storageKey}},
    mediaStorage:{
      stat:async key=>key.includes('/derivatives/')?(stored.has(key)?{sizeBytes:100}:null):{sizeBytes:sourceSize},
      read:async key=>{reads.push(key);return {bytes:source}},
      write:async input=>{writes.push(input);stored.add(input.key)},
    },
  };
  const bundle=await esbuild.build({entryPoints:[path.resolve('src/domains/media-post/server/media-collage.service.ts')],bundle:true,platform:'node',format:'cjs',packages:'external',write:false,plugins:[{name:'ports',setup(build){
    build.onResolve({filter:/media-collage\.repo$|media-ingest\.service$|^@\/domains\/media\/storage$/},args=>({path:args.path,namespace:'ports'}));
    build.onLoad({filter:/.*/,namespace:'ports'},()=>({contents:'module.exports=global.__collagePorts;',loader:'js'}));
  }}]});
  const compiled={exports:{}};new Function('require','module','exports',bundle.outputFiles[0].text)(require,compiled,compiled.exports);
  const create=compiled.exports.createMediaPostCollage;
  const recipe={format:'portrait',background:'light',cells:Array.from({length:9},(_,i)=>({key:`media/objects/${i}/original/a.jpg`,zoom:1,x:50,y:50}))};
  const preview=await create('post-fixture',recipe,'preview');assert.equal((await sharp(preview.bytes).metadata()).width,540);
  const downloaded=await create('post-fixture',recipe,'download');assert.equal((await sharp(downloaded.bytes).metadata()).width,1080);
  assert.equal(writes.length,0);assert.equal(registrations.length,0,'preview and download never register, ingest, bind or move sources');
  const saved=await create('post-fixture',recipe,'save'),again=await create('post-fixture',recipe,'save');
  assert.equal(saved.storageKey,again.storageKey);assert.equal(writes.length,1);assert.match(saved.storageKey,/^media\/posts\/post-fixture\/objects\/[^/]+\/derivatives\/collage-v1-/);
  assert.equal(registrations[0].sourceMediaObjectId,undefined,'collage does not claim a single source parent');
  const before=reads.length;exists=false;await assert.rejects(create('missing',recipe,'preview'));assert.equal(reads.length,before);
  exists=true;sourceSize=21*1024*1024;await assert.rejects(create('post-fixture',recipe,'preview'));assert.equal(reads.length,before);
  sourceSize=200;await assert.rejects(create('post-fixture',{...recipe,cells:recipe.cells.map(c=>({...c,key:'media/work/objects/private/image.webp'}))},'save'));assert.equal(writes.length,1);
  const scopedReads=reads.length,scopedWrites=writes.length;
  for(const mode of ['preview','download','save']) {
    contentJson={};await assert.rejects(create('post-fixture',recipe,mode),{name:'Error',message:'Ghép ảnh chỉ dành cho bài theo chủ đề có nhiều đồng hồ.'});
    contentJson={theme:{label:'Seiko vintage'}};watches=[{watchId:'w1'}];await assert.rejects(create('post-fixture',recipe,mode));
    watches=[{watchId:'w1'},{watchId:'w2'}];
  }
  assert.equal(reads.length,scopedReads);assert.equal(writes.length,scopedWrites);
  const concurrent=await Promise.allSettled(Array.from({length:3},()=>create('post-fixture',recipe,'preview')));
  assert.equal(concurrent.filter(result=>result.status==='fulfilled').length,2);
  assert.equal(concurrent.find(result=>result.status==='rejected').reason.constructor.name,'MediaCollageBusyError');
  await create('post-fixture',recipe,'preview');
  for(const count of [4,6]) {
    const smaller={...recipe,cells:recipe.cells.slice(0,count)};
    const result=await create('post-fixture',smaller,'preview');assert.equal((await sharp(result.bytes).metadata()).width,540);
    const original=await create('post-fixture',smaller,'download');assert.equal((await sharp(original.bytes).metadata()).width,1080);
    const savedSmaller=await create('post-fixture',smaller,'save');assert.ok(savedSmaller.storageKey);assert.notEqual(savedSmaller.storageKey,saved.storageKey);
  }
  delete global.__collagePorts;
  console.log('PASS collage service: preview/download read-only, content-addressed save/retry, missing post/source limits/private-media rejection.');
})().catch(error=>{console.error(error);process.exitCode=1;});
