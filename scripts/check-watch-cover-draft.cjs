/* eslint-disable @typescript-eslint/no-require-imports -- API/application fixture with synthetic DB and storage ports. */
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),esbuild=require('esbuild');
(async()=>{
  const root=path.resolve(__dirname,'..');
  const calls=[];let denied=false;
  const tx={
    $executeRaw:async()=>calls.push('lock'),
    product:{findUniqueOrThrow:async()=>({storefrontImageKey:'confirmed.png'})},
    mediaBinding:{updateMany:async input=>{calls.push(['removeDrafts',input]);return{count:1}}},
  };
  const db={watch:{findUnique:async()=>({id:'watch',audienceSegment:'MEN',mediaPipelineKey:null,product:{storefrontImageKey:'confirmed.png'}})},mediaBinding:{findFirst:async()=>({mediaObject:{storageKey:'draft.png',sourceMediaObject:{storageKey:'source.jpg',availability:'AVAILABLE'}}})},$transaction:async fn=>fn(tx)};
  globalThis.__coverDraftPorts={db,calls,auth:async()=>denied?new Response(null,{status:403}):{id:'staff'},ingest:async input=>{calls.push(['ingest',input]);return{id:'object',storageKey:'canonical.png'}},bind:async(input,client)=>{assert.equal(client,tx);calls.push(['bind',input]);}};
  const stubs={
    '@/server/db/client':`export const prisma=globalThis.__coverDraftPorts.db;export const dbOrTx=db=>db`,
    '@/domains/media/application/media-ingest.service':`export const ingestSelectedMedia=globalThis.__coverDraftPorts.ingest`,
    '@/domains/media/application/media-binding.service':`export const bindMedia=globalThis.__coverDraftPorts.bind`,
    '@/server/auth/requirePermissionApi':`export const requirePermissionApi=globalThis.__coverDraftPorts.auth`,
    '@/domains/watch/application':`export const returnWatchCoverApplication=()=>{};export const setWatchCoverApplication=()=>{throw Error('Draft must not confirm')}`,
    'next/server':`export const after=()=>{};export const NextResponse={json:(body,init)=>new Response(JSON.stringify(body),{...init,headers:{'content-type':'application/json',...init?.headers}})}`,
  };
  const build=await esbuild.build({entryPoints:[path.join(root,'src/app/api/admin/watches/[id]/storefront-image/route.ts')],bundle:true,write:false,platform:'node',format:'cjs',external:['@prisma/client'],plugins:[{name:'ports',setup(b){b.onResolve({filter:/.*/},a=>Object.hasOwn(stubs,a.path)?{path:a.path,namespace:'port'}:undefined);b.onLoad({filter:/.*/,namespace:'port'},a=>({contents:stubs[a.path],loader:'js'}));b.onResolve({filter:/^@\//},a=>({path:['.ts','.tsx','/index.ts'].map(ext=>path.join(root,'src',a.path.slice(2))+ext).find(file=>fs.existsSync(file))}));}}]});
  const mod={exports:{}};new Function('require','module','exports',build.outputFiles[0].text)(require,mod,mod.exports);const{GET,POST}=mod.exports;
  const ctx={params:Promise.resolve({id:'product'})};
  denied=true;assert.equal((await GET(new Request('http://fixture'),ctx)).status,403);assert.equal((await POST(new Request('http://fixture',{method:'POST',body:'{}'}),ctx)).status,403);assert.equal(calls.length,0);
  denied=false;assert.equal((await POST(new Request('http://fixture',{method:'POST',body:'{}'}),ctx)).status,400);assert.equal(calls.length,0);
  const r=await GET(new Request('http://fixture'),ctx);assert.equal(r.headers.get('cache-control'),'no-store');assert.deepEqual((await r.json()).data.draft,{storageKey:'draft.png',sourceStorageKey:'source.jpg'});
  const saved=await POST(new Request('http://fixture',{method:'POST',body:JSON.stringify({storageKey:'inbox.jpg'})}),ctx);assert.equal(saved.status,200);assert.equal((await saved.json()).data.storageKey,'canonical.png');
  assert.equal(calls[1],'lock');assert.equal(calls[2][0],'removeDrafts');assert.equal(calls[2][1].where.lifecycle,'DRAFT');assert.equal(calls[3][0],'bind');assert.equal(calls[3][1].lifecycle,'DRAFT');assert.equal(calls[3][1].ownerId,'watch');
  console.log('PASS Cover draft API: permission-gated read/write, no-store recovery, canonical selection, locked draft-only binding; no confirmed Cover update.');
  delete globalThis.__coverDraftPorts;
})().catch(error=>{console.error(error);process.exitCode=1});
