/* eslint-disable @typescript-eslint/no-require-imports -- Preview metadata regression without a live database. */
const {build}=require('esbuild'),vm=require('node:vm'),assert=require('node:assert/strict');
(async()=>{
 const queries=[];
 globalThis.inlineFixtureAuth={id:'reader',permissions:['TASK_VIEW','PRODUCT_UPDATE'],roles:[]};
 globalThis.inlineFixtureDb={watch:{findFirst:async query=>{queries.push(query);return globalThis.inlineFixtureRow;}},serviceRequest:{findMany:async()=>[]},productImage:{findMany:async()=>[]}};
 const ports={
  '@/server/db/client':'export const prisma=globalThis.inlineFixtureDb',
  '@/server/auth/requirePermission':'export async function requirePermission(code){if(code!=="TASK_VIEW")throw Error("Unexpected permission");return globalThis.inlineFixtureAuth}',
  '@/server/auth/auth-user-id':'export const getAuthUserId=user=>user.id',
  '@/domains/service/server':'export async function updateServiceMovementMeasurement(){};export async function updateTechnicalIssue(){}',
  '@/lib/server-perf':'export const perfStep=async(label,run)=>run()',
  '@/domains/payment/server/service-issue-payment.service':'export async function ensureTechnicalIssuePaymentTx(){}',
  '@/domains/watch/server/detail/watch-operational-overview.service':'export async function getWatchRelatedWork(){return{active:[]}}',
  '@/domains/watch/server/decision':'export async function getWatchDecisionSnapshot(){return undefined}',
  '@/domains/media/application/media-command.service':'export async function listWatchMediaPool(){return[]}',
  '@/domains/media/server/nas-media-thumbnail.service':'export const nasBrowserThumbnailUrl=({key})=>"/thumb?key="+encodeURIComponent(key)',
  '@/domains/shared/media/server/display-image':'export const resolveProductDisplayImage=()=>null;export const mediaDisplayUrl=key=>key?"/api/media/sign?key="+encodeURIComponent(key):null'
 };
 const result=await build({entryPoints:['src/domains/shared/business/business-entity-preview.actions.ts'],bundle:true,format:'cjs',platform:'node',packages:'external',write:false,plugins:[{name:'fixture-ports',setup(b){b.onResolve({filter:/.*/},a=>ports[a.path]?{path:a.path,namespace:'port'}:undefined);b.onLoad({filter:/.*/,namespace:'port'},a=>({contents:ports[a.path],loader:'js'}));}}]});
 const loaded={exports:{}};vm.runInNewContext(result.outputFiles[0].text,{module:loaded,exports:loaded.exports,require,console,Date,URL,URLSearchParams,globalThis});
 for(const segment of ['MEN','WOMEN','UNISEX']){
  const key='media/'+segment.toLowerCase()+'/inline/watch.jpg';
  globalThis.inlineFixtureRow={id:'watch-db-id',productId:'product-db-id',audienceSegment:segment,saleStage:'DRAFT',stockStage:'IN_STOCK',product:{id:'product-db-id',title:'Watch',brand:null,primaryImageUrl:'fallback.jpg',storefrontImageKey:null,productImage:[{id:'inline',fileKey:key}]}};
  const preview=await loaded.exports.getBusinessEntityPreviewAction({type:'WATCH',id:'watch-db-id'});
  assert.equal(preview.mediaReview.productId,'product-db-id');assert.equal(preview.mediaReview.audienceSegment,segment);assert.equal(preview.mediaReview.inlineImage.key,key);assert.equal(preview.mediaReview.inlineImage.url,'/api/media/sign?key='+encodeURIComponent(key));assert.equal(preview.imageUrl,preview.mediaReview.inlineImage.url);assert.equal(preview.mediaReview.canSelect,true);assert.equal(preview.images.length,0,'INLINE is not counted as gallery');
 }
 const query=queries.at(-1);assert.equal(query.include.product.select.productImage.where.role,'INLINE');assert.equal(query.include.product.select.productImage.take,1);
 globalThis.inlineFixtureRow.product.productImage=[];
 let preview=await loaded.exports.getBusinessEntityPreviewAction({type:'WATCH',id:'watch-db-id'});assert.equal(preview.mediaReview.inlineImage,null,'a fallback/cover URL does not imply an INLINE binding');
 globalThis.inlineFixtureAuth.permissions=['TASK_VIEW'];preview=await loaded.exports.getBusinessEntityPreviewAction({type:'WATCH',id:'watch-db-id'});assert.equal(preview.mediaReview.canSelect,false);
 delete globalThis.inlineFixtureRow;delete globalThis.inlineFixtureDb;delete globalThis.inlineFixtureAuth;
 console.log('PASS real quick-preview metadata: product/Watch identity, 3 audience segments, canonical INLINE key, missing-inline fallback and permission gate');
})().catch(error=>{console.error(error);process.exitCode=1});
