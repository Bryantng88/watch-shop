/* eslint-disable @typescript-eslint/no-require-imports -- Real copy and NAS browse against isolated storage/DB ports. */
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{build}=require('esbuild');
const files=new Map(),operations=new Map();let moves=0;
const storage={
 delete:async key=>files.delete(key),
 stat:async key=>files.get(key)||null,
 move:async({sourceKey,destinationKey,deleteSource})=>{moves++;const metadata={...files.get(sourceKey),key:destinationKey};files.set(destinationKey,metadata);if(deleteSource)files.delete(sourceKey);return {metadata};},
 list:async({prefix})=>{const items=[],prefixes=new Set();for(const [key,metadata] of files){if(!key.startsWith(prefix))continue;const rest=key.slice(prefix.length);if(rest.includes('/'))prefixes.add(prefix+rest.split('/')[0]+'/');else items.push({...metadata,lastModified:new Date()});}return {items,prefixes:[...prefixes],truncated:false,nextCursor:null};},
};
const db={mediaOperation:{
 findUnique:async({where})=>operations.get(where.idempotencyKey)||null,
 upsert:async({where,create})=>{if(!operations.has(where.idempotencyKey))operations.set(where.idempotencyKey,{id:randomUUID(),...create});return operations.get(where.idempotencyKey);},
 update:async({where,data})=>{const row=[...operations.values()].find(op=>op.id===where.id);Object.assign(row,data);return row;},
},$transaction:async fn=>fn(db)};
const ports={
 'fixture-db':{prisma:db},'fixture-storage':{mediaStorage:storage},'fixture-s3':{S3_BUCKET:'fixture'},
 'fixture-register':{registerExistingMediaObject:async({storageKey})=>{assert.ok(await storage.stat(storageKey));return {storageKey};}},
 'fixture-app':{executeMediaMove:()=>{throw Error('Unexpected browse mutation');}},
 'fixture-reserved':{reservedAcquisitionImageKeys:async()=>new Set()},
 'fixture-thumbnail':{nasBrowserThumbnailUrl:({key})=>'/thumbnail?key='+encodeURIComponent(key)},
 'fixture-keys':{normalizeKey:key=>String(key||'').replace(/^\/+|\/+$/g,''),getProfileRoot:(profile,segment)=>`media/${segment.toLowerCase()}/${profile}`,sanitizeBrowsePrefix:prefix=>prefix||null},
};
(async()=>{
const code=(await build({stdin:{contents:`export {copyVaultToMediaSource,releaseTransferredVaultSource} from './src/domains/media/application/vault-source-transfer';export {browseMediaFolder} from './src/domains/media/server/nas-media.service';`,resolveDir:process.cwd(),loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false,packages:'external',alias:{'@/server/db/client':'fixture-db','@/server/s3':'fixture-s3','@/domains/media/storage':'fixture-storage','@/domains/media/application':'fixture-app','@/domains/acquisition/server/acquisition-image-reservation':'fixture-reserved','@/server/lib/product-image-storage':'fixture-keys'},external:Object.keys(ports),plugins:[{name:'relative-ports',setup(b){const relative={'../storage':'fixture-storage','./media-ingest.service':'fixture-register','./nas-media-thumbnail.service':'fixture-thumbnail'};b.onResolve({filter:/^\.\.?\//},a=>relative[a.path]?{path:relative[a.path],external:true}:undefined);}}]})).outputFiles[0].text;
const mod={exports:{}};new Function('require','module','exports',code)(name=>ports[name]||require(name),mod,mod.exports);
 const {copyVaultToMediaSource:copy,releaseTransferredVaultSource:release,browseMediaFolder:browse}=mod.exports;
 for(const segment of ['MEN','WOMEN','UNISEX'])for(const destination of ['INLINE','EDIT','COVER']){
  const input={id:randomUUID(),fileId:randomUUID(),userId:'owner',name:'watch.webp',segment,destination};
  const original=`media/work/personal-vault/owner/${input.fileId}`;files.set(original,{key:original,sizeBytes:8,etag:'fixture',contentType:'image/webp'});
  const saved=await copy(input),before=moves;await copy(input);assert.equal(moves,before,'retry does not create a second NAS copy');assert.ok(files.has(original),'private original remains');
  const page=await browse({profile:destination.toLowerCase(),segment});assert.ok(page.files.some(file=>file.key===saved.storageKey),'confirmed image is visible directly in the acquisition NAS picker root');
  await release({transferId:input.id,fileId:input.fileId,mediaObjectId:input.fileId,userId:input.userId,destinationKey:saved.storageKey});await release({transferId:input.id,fileId:input.fileId,mediaObjectId:input.fileId,userId:input.userId,destinationKey:saved.storageKey});assert.equal(files.has(original),false,'private source removed only after verified media copy');assert.ok(files.has(saved.storageKey));await copy(input);assert.equal(moves,before,'retry after release reuses verified Media');
 }
 const input={id:randomUUID(),fileId:randomUUID(),userId:'owner',name:'old.webp',segment:'MEN',destination:'INLINE'};
 const original=`media/work/personal-vault/owner/${input.fileId}`,legacy=`media/men/inline/${input.id}/${input.fileId}.webp`;
 files.set(original,{key:original,sizeBytes:8});files.set(legacy,{key:legacy,sizeBytes:8});operations.set(`vault-source:${input.id}:${input.fileId}`,{id:randomUUID(),status:'SUCCEEDED',sourceKey:original,destinationKey:legacy});
 assert.equal((await copy(input)).storageKey,legacy,'old transfer retries retain their original destination');
 const oldFolder=await browse({profile:'inline',segment:'MEN',prefix:`media/men/inline/${input.id}`});assert.ok(oldFolder.files.some(file=>file.key===legacy),'old image remains discoverable in its reported folder');
 operations.get(`vault-source:${input.id}:${input.fileId}`).destinationKey='media/women/inline/unrelated.webp';await assert.rejects(copy(input),/destination changed/);
 console.log('PASS confirmed vault images in real NAS browse: 3 segments × 3 destinations, verified source release, retry after release, legacy folder and changed-destination rejection');
})().catch(error=>{console.error(error);process.exitCode=1;});
