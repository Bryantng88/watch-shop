/* eslint-disable @typescript-eslint/no-require-imports -- Real service with deterministic DB/storage boundary ports. */
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
const esbuild = require('esbuild');
const root = path.resolve(__dirname, '..');
async function loadService() {
  const ports = {
    '@/server/db/client': 'export const prisma=new Proxy({},{get(_,key){return global.__postTest.db[key]}});',
    '@/domains/event/server/business-event-transaction': 'export const runBusinessEventTransaction=(work,options)=>global.__postTest.transaction(work,options);',
    '@/domains/event/server/business-event.service': 'export const recordBusinessEvent=()=>{};',
    '@/domains/media/storage': 'export const mediaStorage=new Proxy({},{get(_,key){return global.__postTest.storage[key]}});',
    '@/domains/media/application/media-binding.service': 'export const bindMedia=(input,db)=>global.__postTest.bind(input,db);',
    '@/domains/media/application/media-ingest.service': 'export const ingestSelectedMedia=()=>{};export const registerVerifiedMediaObject=(input,metadata,db)=>global.__postTest.register(input,metadata,db);export const registerExistingMediaObject=async(input,db)=>{const metadata=await global.__postTest.storage.stat(input.storageKey);return global.__postTest.register(input,metadata,db)};',
    '@/domains/task/server/business-binding.repo': 'export const updateBusinessBindingMetadata=()=>{};',
    '@/domains/task/server/business-binding-workflow.service': 'export const getQueueItemWorkflowState=()=>{};',
  };
  const bundle = await esbuild.build({entryPoints:[path.join(root,'src/domains/media-post/server/media-post.service.ts')],bundle:true,write:false,platform:'node',format:'cjs',packages:'external',plugins:[{name:'ports',setup(b){b.onResolve({filter:/^@\//},a=>ports[a.path]?{path:a.path,namespace:'port'}:undefined);b.onLoad({filter:/.*/,namespace:'port'},a=>({contents:ports[a.path],loader:'js'}));}}]});
  const mod = new Module(path.join(root,'scripts/.media-post-check.cjs'),module);
  mod.filename=mod.id;mod.paths = module.paths;mod._compile(bundle.outputFiles[0].text,mod.filename);
  return mod.exports;
}
function scenario(options={}) {
  const s={time:0,active:false,opened:0,copies:[],deleted:[],files:new Set(),posts:[],bindings:[],registered:[],events:[],transactions:0};
  const selections=Array.from({length:7},(_,i)=>({watchId:`watch-${i}`,sourceGalleryKey:`gallery/${i}.jpg`}));
  const metadata=key=>({key,sizeBytes:100,etag:'verified',contentType:'image/jpeg'});
  const checkpoint=()=>{assert.ok(s.active);if(s.time-s.opened>5000)throw Error('Simulated Prisma transaction expiry');};
  s.db={watch:{findMany:async()=>s.active&&options.stale?[]:selections.map(v=>({id:v.watchId,product:{productImage:[{fileKey:v.sourceGalleryKey}]}}))},$queryRaw:async()=>{checkpoint();return []},mediaPost:{count:async()=>{checkpoint();return 0},create:async({data})=>{checkpoint();const post={...data,targets:[],watches:[]};s.posts.push(post);return post}}};
  s.storage={stat:async key=>{assert.equal(s.active,false,'NAS stat cannot run inside a DB transaction');return metadata(key)},copy:async(source,key)=>{assert.equal(s.active,false,'NAS copy cannot hold a DB transaction open');s.time+=1000;s.copies.push({source,key});s.files.add(key);if(s.copies.length===options.failCopy)throw Error('Storage verification failure after write');return metadata(key)},delete:async key=>{s.deleted.push(key);s.files.delete(key)}};
  s.register=async(input,verified,db)=>{checkpoint();assert.equal(db,s.db);assert.equal(verified.key,input.storageKey);s.registered.push(input);return {id:input.storageKey,storageKey:input.storageKey}};
  s.bind=async(input,db)=>{checkpoint();assert.equal(db,s.db);if(options.failDb)throw Error('DB failed');s.bindings.push(input)};
  s.transaction=async(work,config)=>{s.transactions++;assert.equal(s.time,7000,'all seven slow copies finish before DB transaction starts');s.active=true;s.opened=s.time;try{const result=await work(s.db,{emit:async event=>{checkpoint();s.events.push(event);return {projectionDeliveryKey:event.eventKey}}});s.active=false;config.deferConsumers?.(async()=>{if(options.failDelivery)throw Error('Durable delivery pending')});return result}catch(error){s.active=false;s.posts=[];s.bindings=[];s.registered=[];s.events=[];throw error}};
  global.__postTest=s;return {s,input:{selections,createdByUserId:'synthetic-user'}};
}
(async()=>{
  const {createMediaPostWithGallerySelections:create}=await loadService();
  let fixture=scenario();const result=await create(fixture.input);
  assert.equal(result.media.copied.length,7);assert.equal(fixture.s.posts.length,1);assert.equal(fixture.s.bindings.length,7);assert.equal(fixture.s.deleted.length,0);assert.equal(fixture.s.events.length,2);
  assert.ok(result.media.copied.every(v=>v.mediaPostKey.startsWith(`media/posts/${result.post.id}/`)));
  for(const options of [{failCopy:4},{failDb:true},{stale:true}]){
    fixture=scenario(options);await assert.rejects(create(fixture.input));
    assert.equal(fixture.s.posts.length,0);assert.equal(fixture.s.files.size,0,'rollback cleans every unique destination, including failed verification');assert.equal(fixture.s.bindings.length,0);
    assert.ok(fixture.s.deleted.every(key=>key.startsWith('media/posts/')),'Gallery originals are never deleted');
  }
  fixture=scenario({failDelivery:true});const pending=[];const committed=await create(fixture.input,{deferConsumers:work=>pending.push(work)});
  assert.equal(pending.length,1,'post response schedules exactly one durable consumer drain');
  await assert.rejects(pending[0](),/Durable delivery pending/);
  assert.ok(committed.post.id);assert.equal(fixture.s.posts.length,1);assert.equal(fixture.s.files.size,7);assert.equal(fixture.s.deleted.length,0,'post-commit delivery errors must not delete committed media or invite a duplicate retry');
  delete global.__postTest;
  console.log('PASS Media Post: seven simulated slow NAS copies outside DB transaction, atomic records/events, stale Gallery recheck, rollback and partial-copy cleanup, committed delivery failure remains success. No real DB/NAS writes.');
})().catch(error=>{console.error(error);process.exitCode=1});
