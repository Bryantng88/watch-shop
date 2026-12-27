/* eslint-disable @typescript-eslint/no-require-imports -- Actual alpha rasterizer, Sharp renderer, media guard and HTTP route with isolated storage/auth ports. */
const assert=require('node:assert/strict'),path=require('node:path'),Module=require('node:module'),esbuild=require('esbuild'),sharp=require('sharp');
const root=process.cwd();
async function load(file,ports={}){
 const built=await esbuild.build({entryPoints:[path.join(root,file)],bundle:true,platform:'node',format:'cjs',write:false,packages:'external',plugins:[{name:'mask-ports',setup(b){b.onResolve({filter:/.*/},a=>Object.hasOwn(ports,a.path)?{path:a.path,namespace:'port'}:undefined);b.onLoad({filter:/.*/,namespace:'port'},a=>({contents:ports[a.path],loader:'js'}));}}]});
 const instance=new Module(path.join(root,file),module);instance.filename=path.join(root,file);instance.paths=module.paths;instance._compile(built.outputFiles[0].text,instance.filename);return instance.exports;
}
(async()=>{
 const shared=await load('src/domains/watch/shared/cover-mask.ts'),{parseCoverMaskStrokes,paintCoverMaskStroke,replayCoverMask,COVER_MASK_LIMITS:L}=shared;
 const point={x:.5,y:.2},keep={mode:'keep',radius:.12,points:[point]},erase={mode:'erase',radius:.1,points:[{x:.5,y:.65}]},strokes=[keep,erase];
 for(const invalid of [null,[{...keep,mode:'other'}],[{...keep,radius:NaN}],[{...keep,radius:0}],[{...keep,points:[{x:2,y:0}]}],Array.from({length:101},()=>keep),[{...keep,points:Array.from({length:513},()=>point)}],Array.from({length:10},()=>({...keep,points:Array.from({length:501},()=>point)}))])assert.throws(()=>parseCoverMaskStrokes(invalid));
 assert.equal(parseCoverMaskStrokes(strokes).length,2);
 assert.throws(()=>paintCoverMaskStroke({data:new Uint8Array(1),width:4096,height:4096},keep),/Kích thước/);
 const capped=new Uint8Array(100);assert.throws(()=>paintCoverMaskStroke({data:capped,width:10,height:10},keep,{used:L.raster}),/Nét cọ/);assert(capped.every(v=>v===0));
 const width=64,height=96,sourceRaw=Buffer.alloc(width*height*3),baseRaw=Buffer.alloc(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=y*width+x;const rgb=[(x*3)%255,(y*2)%255,91];sourceRaw.set(rgb,i*3);baseRaw.set([...rgb,y>=32&&x>=16&&x<48?255:0],i*4);}
 const source=await sharp(sourceRaw,{raw:{width,height,channels:3}}).png().toBuffer(),cutout=await sharp(baseRaw,{raw:{width,height,channels:4}}).png().toBuffer();
 const untouchedSource=Buffer.from(source),untouchedCutout=Buffer.from(cutout);
 const live=Uint8Array.from({length:width*height},()=>0),replayed=new Uint8Array(live.length),line={mode:'keep',radius:.06,points:[{x:.2,y:.2},{x:.4,y:.4},{x:.6,y:.6}]};
 paintCoverMaskStroke({data:live,width,height},{...line,points:[line.points[0]]});for(let i=1;i<line.points.length;i++)paintCoverMaskStroke({data:live,width,height},{...line,points:[line.points[i-1],line.points[i]]});replayCoverMask({data:replayed,width,height},[line]);assert.deepEqual(live,replayed,'incremental pointer stamps match complete server replay');

 const state={source,cutout,writes:0,reuses:0,reads:0,cache:[],auth:true,requests:[],binding:true,objects:[{id:'original',storageKey:'source',sourceMediaObjectId:null,derivativeVariant:null},{id:'cutout',storageKey:'cutout',sourceMediaObjectId:'original',derivativeVariant:'cover-cutout'}]};
 globalThis.__coverMask=state;
 state.db={watch:{findUnique:async()=>({id:'watch',audienceSegment:'MEN'})},mediaObject:{findMany:async args=>{assert.equal(args.where.availability.not,'DELETED');return state.objects;}},
  mediaBinding:{findFirst:async args=>{assert.equal(args.where.ownerId,'watch');assert.equal(args.where.mediaObjectId,'cutout');assert.equal(args.where.lifecycle.not,'REMOVED');return state.binding?{id:'binding'}:null;}}};
 const enums="export const MediaRole={COVER:'COVER',THUMBNAIL:'THUMBNAIL'};export const MediaOwnerType={WATCH:'WATCH'};export const MediaBindingLifecycle={DRAFT:'DRAFT',REMOVED:'REMOVED'};export const MediaObjectAvailability={DELETED:'DELETED'};";
 const media=await load('src/domains/media/application/watch-media-processing.service.ts',{'@prisma/client':enums,'@/server/db/client':"export const prisma=globalThis.__coverMask.db",'../storage':"export const mediaStorage=globalThis.__coverMask.storage||{}",'../core/media-path.policy':"export const mediaPathPolicy={}",'./media-binding.service':"export const bindMedia=()=>{throw Error('unexpected binding')}",'./media-ingest.service':"export const ingestSelectedMedia=()=>{throw Error('unexpected ingest')};export const registerExistingMediaObject=()=>{}",'./media-operation.service':"export const executeMediaDelete=()=>{throw Error('unexpected deletion')}"});
 const pair={productId:'watch',sourceStorageKey:'source',cutoutStorageKey:'cutout'};
 assert.equal((await media.getWatchCoverMaskInputs(pair)).sourceObject.id,'original');
 state.binding=false;await assert.rejects(media.getWatchCoverMaskInputs(pair),/không còn thuộc/);state.binding=true;
 state.objects[1].sourceMediaObjectId='other';await assert.rejects(media.getWatchCoverMaskInputs(pair),/không khớp/);state.objects[1].sourceMediaObjectId='original';
 state.objects[0].derivativeVariant='cover-cutout';await assert.rejects(media.getWatchCoverMaskInputs(pair),/không khớp/);state.objects[0].derivativeVariant=null;
 await assert.rejects(media.getWatchCoverMaskInputs({...pair,cutoutStorageKey:'source'}),/không khớp/);
 state.storeObjects=new Map();state.storeWrites=[];state.binds=[];
 state.storage={stat:async key=>state.storeObjects.has(key)?{sizeBytes:state.storeObjects.get(key).length}:null,write:async input=>{state.storeWrites.push(input.key);state.storeObjects.set(input.key,input.bytes)}};
 state.db.mediaObject.findUnique=async args=>({id:args.where.id,sourceMediaObjectId:null});
 state.db.mediaObject.findFirst=async args=>{const key=state.storeWrites.find(key=>key.startsWith('derived/'+args.where.derivativeVariant+'-')&&key.includes(args.where.derivativeRecipeHash));return key?{id:key,storageKey:key}:null;};
 state.db.mediaBinding.findMany=async args=>{assert(args.where.mediaObjectId.notIn.includes('cutout'),'actual derivative cleanup must retain the retry base');return [];};
 const retained=await load('src/domains/media/application/watch-media-processing.service.ts',{'@prisma/client':enums,'@/server/db/client':"export const prisma=globalThis.__coverMask.db",'../storage':"export const mediaStorage=globalThis.__coverMask.storage",'../core/media-path.policy':"export const mediaPathPolicy={derivative:input=>'derived/'+input.variant+'.png'}",'./media-binding.service':"export const bindMedia=async input=>{globalThis.__coverMask.binds.push(input)}",'./media-ingest.service':"export const ingestSelectedMedia=()=>{throw Error('unexpected ingest')};export const registerExistingMediaObject=async input=>({id:input.storageKey,storageKey:input.storageKey})",'./media-operation.service':"export const executeMediaDelete=()=>{throw Error('unexpected source deletion')}"});
 const retainedInput={watch:{id:'watch',audienceSegment:'MEN'},sourceMediaObjectId:'original',retainedMediaObjectIds:['cutout'],outputs:[{variant:'cover-cutout-mask',bytes:cutout,contentType:'image/png',role:'THUMBNAIL',recipe:{processor:'test',mask:1}},{variant:'cover-edit',bytes:source,contentType:'image/png',role:'COVER',recipe:{processor:'test',mask:1}}]};
 await retained.storeWatchMediaDerivatives(retainedInput);await retained.storeWatchMediaDerivatives(retainedInput);assert.equal(state.storeWrites.length,2,'retry reuses existing bytes and never rewrites original/cutout keys');assert(state.binds.every(binding=>binding.lifecycle==='DRAFT'));
 state.inputs={watch:{id:'watch',audienceSegment:'MEN'},sourceObject:state.objects[0],cutoutObject:state.objects[1]};
 const processingPorts={
  '@prisma/client':enums,'@/server/db/client':"export const prisma={}",
  '@/domains/media/storage':"export const mediaStorage={read:async key=>{globalThis.__coverMask.reads++;return {bytes:key==='source'?globalThis.__coverMask.source:globalThis.__coverMask.cutout}}}",
  '@/domains/media/application':"export const getWatchCoverMaskInputs=async input=>{globalThis.__coverMask.requests.push(input);return globalThis.__coverMask.inputs};export const reuseWatchMediaDerivatives=async()=>{globalThis.__coverMask.reuses++;return globalThis.__coverMask.cache};export const storeWatchMediaDerivatives=async input=>{globalThis.__coverMask.writes++;globalThis.__coverMask.stored=input;const outputs=input.outputs.map(item=>({...item,key:item.role==='COVER'?'cover-edit-mask':'cover-cutout-mask'}));globalThis.__coverMask.cache=outputs;return outputs};export const prepareWatchMediaSource=async()=>{throw Error('unexpected ingest')};export const getWatchMediaOwner=async()=>({id:'watch'})"
 };
 const app=await load('src/domains/watch/application/process-watch-cover-mask.application.ts',processingPorts);
 const renderer=await load('src/domains/watch/application/process-watch-cover-with-sharp.application.ts',processingPorts);
 const edited=await app.paintWatchCoverMaskBytes(source,cutout,strokes),pixels=await sharp(edited).raw().toBuffer();
 const kept=(Math.round(height*.2)*width+32)*4,erased=(Math.round(height*.65)*width+32)*4;
 assert.equal(pixels[kept+3],255);assert.deepEqual([...pixels.subarray(kept,kept+3)],[...sourceRaw.subarray(kept/4*3,kept/4*3+3)],'restore keeps exact original RGB');
 assert.equal(pixels[erased+3],0);assert.equal(pixels[0+3],0);
 for(let i=0;i<width*height;i++)assert.deepEqual([...pixels.subarray(i*4,i*4+3)],[...sourceRaw.subarray(i*3,i*3+3)],'only alpha is edited');
 assert.deepEqual(source,untouchedSource);assert.deepEqual(cutout,untouchedCutout);
 await assert.rejects(app.paintWatchCoverMaskBytes(source,cutout,[{mode:'erase',radius:1,points:[{x:.5,y:.5}]}]),/xóa hết/);
 const adjustment={horizontalAlignment:'center',verticalAlignment:'center',subjectSize:'large',zoomPercent:80,horizontalOffsetPercent:0,verticalOffsetPercent:0,shadowMode:'none',backgroundMode:'transparent',enhanceMetal:false,flipHorizontal:true,orientationDegrees:90,rotationDegrees:3};
 const input={...pair,strokes,adjustment};
 const preview=await app.processWatchCoverMask({...input,action:'preview'});assert.equal((await sharp(preview).metadata()).width,320);assert.equal(state.writes,0);assert.equal(state.reuses,0,'preview never binds/ingests/caches derivatives');
 const first=await app.processWatchCoverMask({...input,action:'apply'});assert.equal(first.cutoutStorageKey,'cover-cutout-mask');assert.equal(state.writes,1);assert.deepEqual(state.stored.retainedMediaObjectIds,['cutout'],'retain exact base for retry after uncertain response');
 assert.deepEqual(state.stored.outputs[0].bytes,edited);
 const expected=await renderer.composeBasicStorefrontCover(edited,adjustment);assert.deepEqual(state.stored.outputs[1].bytes,expected,'Apply uses the same mask, layout, flip, rotation and renderer');
 const again=await app.processWatchCoverMask({...input,action:'apply'});assert.equal(again.reused,true);assert.equal(state.writes,1,'same retry reuses deterministic derivatives');
 assert.equal((await app.readWatchCoverMaskImage({...pair,image:'source'})).length>0,true);assert.equal((await app.readWatchCoverMaskImage({...pair,image:'cutout'})).length>0,true);

 const {NextRequest}=require('next/server');
 const route=await load('src/app/api/admin/watches/[id]/storefront-image/mask/route.ts',{
  '@/domains/media/application':"export class WatchCoverMaskSourceError extends Error {}",
  '@/constants/permissions':"export const PERMISSIONS={PRODUCT_UPDATE:'PRODUCT_UPDATE'}",
  '@/server/auth/requirePermissionApi':"export const requirePermissionApi=async code=>{if(code!=='PRODUCT_UPDATE')throw Error('permission');return globalThis.__coverMask.auth?{id:'fixture'}:new Response('denied',{status:403})}",
  '@/domains/watch/application/process-watch-cover-mask.application':"export const readWatchCoverMaskImage=async input=>{if(globalThis.__coverMask.routeFail)throw Error('fixture-private-path');globalThis.__coverMask.routeInput=input;return new Uint8Array([1,2,3])};export const processWatchCoverMask=async input=>{if(globalThis.__coverMask.routeFail)throw Error('fixture-private-path');globalThis.__coverMask.routeInput=input;return input.action==='preview'?Buffer.from([1,2,3]):{storageKey:'pending',cutoutStorageKey:'mask',sourceStorageKey:'source'}}"
 });
 const context={params:Promise.resolve({id:'watch'})},url='http://app.test/api/admin/watches/watch/storefront-image/mask';
 const request=body=>new NextRequest(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
 const body={sourceStorageKey:'source',storageKey:'cutout',action:'preview',strokes,adjustment};
 let response=await route.POST(request(body),context);assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'image/png');assert.equal(response.headers.get('cache-control'),'private, no-store');
 response=await route.POST(request({...body,action:'apply'}),context);assert.equal((await response.json()).data.storageKey,'pending');
 response=await route.GET(new NextRequest(url+'?sourceStorageKey=source&storageKey=cutout&image=source'),context);assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');
 for(const invalid of [{...body,strokes:[{...keep,radius:Infinity}]},{...body,action:'publish'},{...body,strokes:Array.from({length:101},()=>keep)}])assert.equal((await route.POST(request(invalid),context)).status,400);
 response=await route.POST(new NextRequest(url,{method:'POST',headers:{'content-type':'application/json'},body:' '.repeat(L.bodyBytes+1)}),context);assert.equal(response.status,400);
 assert.equal((await route.POST(new NextRequest(url,{method:'POST',headers:{'content-type':'text/plain'},body:JSON.stringify(body)}),context)).status,415);
 assert.equal((await route.POST(new NextRequest(url,{method:'POST',headers:{'content-type':'application/json','sec-fetch-site':'cross-site'},body:JSON.stringify(body)}),context)).status,403);
 state.routeFail=true;response=await route.POST(request(body),context);assert.equal(response.status,502);assert(!(await response.text()).includes('fixture-private-path'));response=await route.GET(new NextRequest(url+'?sourceStorageKey=source&storageKey=cutout&image=source'),context);assert.equal(response.status,502);assert(!(await response.text()).includes('fixture-private-path'));state.routeFail=false;
 state.auth=false;state.routeInput=null;assert.equal((await route.POST(request(body),context)).status,403);assert.equal((await route.GET(new NextRequest(url+'?sourceStorageKey=source&storageKey=cutout&image=cutout'),context)).status,403);assert.equal(state.routeInput,null);
 delete globalThis.__coverMask;
 console.log('PASS actual alpha rasterizer/Sharp/application/media guard/route: original RGB retained, keep/erase/undo parity, input and CPU bounds, empty-mask protection, same-root/live-Watch binding, read-only source/preview, identical Apply composition, retained base and idempotent retry, PRODUCT_UPDATE and no-store HTTP. Synthetic pixels and isolated storage/database ports; no production writes.');
})().catch(error=>{console.error(error);process.exitCode=1});
