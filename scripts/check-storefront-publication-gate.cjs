/* eslint-disable @typescript-eslint/no-require-imports -- Actual route/profile guard with isolated DB and authentication ports. */
const {build}=require('esbuild'),assert=require('node:assert/strict');
let profile=true,changed=false,reads=0,locks=0,writes=0,denied=false;
let product={title:'Seiko',slug:'seiko',status:'AVAILABLE',storefrontImageKey:'cover.webp',productImage:[],priceVisibility:'HIDE',publishedAt:null};
const db={
 $queryRaw:async()=>{locks++;},
 watch:{findUnique:async()=>({audienceSegment:'MEN',watchSpecV2:{model:'Seiko'},watchPrice:{salePrice:0},product})},
 product:{update:async({data})=>{writes++;product={...product,...data};return product;}},
 $transaction:async fn=>{const saved={...product};try{return await fn(db);}catch(error){product=saved;throw error;}},
};
const ports={
 'fixture-db':{prisma:db},
 'fixture-auth':{requirePermissionApi:async()=>denied?new Response('Unauthorized',{status:401}):{id:'owner'}},
 'fixture-next':{NextResponse:{json:(body,init)=>new Response(JSON.stringify(body),init)}},
 'fixture-projection':{rebuildWatchListProjectionRows:async()=>{}},
 'fixture-catalog':{findStorefrontEligibleProductIds:async()=>['watch']},
 'fixture-cache':{invalidatePublicCatalogFacets:()=>{}},
 'fixture-context':{getWatchMediaWorkspaceContext:async()=>{reads++;return profile===null?null:{bindingId:'binding',parts:{profile:changed&&reads>1?false:profile}};}},
};
(async()=>{
const built=(await build({entryPoints:['src/app/api/admin/watches/[id]/storefront-publish/route.ts'],bundle:true,platform:'node',format:'cjs',write:false,packages:'external',alias:{'@/server/db/client':'fixture-db','@/server/auth/requirePermissionApi':'fixture-auth','next/server':'fixture-next','@/domains/projection/server/watch-list':'fixture-projection','@/domains/storefront/server/public-catalog.repo':'fixture-catalog','@/domains/storefront/server/public-catalog-facet-cache':'fixture-cache'},external:Object.keys(ports),plugins:[{name:'context',setup(b){b.onResolve({filter:/^\.\.\/server\/media-work$/},()=>({path:'fixture-context',external:true}));}}]})).outputFiles[0].text;
const mod={exports:{}};new Function('require','module','exports',built)(name=>ports[name]||require(name),mod,mod.exports);
const post=body=>mod.exports.POST({json:async()=>body},{params:Promise.resolve({id:'watch'})});
 for(const state of [null,false]){profile=state;reads=0;const before=writes,response=await post({published:true,profileCompleted:true});assert.equal(response.status,400);assert.match((await response.json()).error,/Hoàn tất mục Thông tin/);assert.equal(writes,before,'client flags cannot bypass saved completion');}
 profile=true;changed=true;reads=0;const rejected=await post({published:true});assert.equal(rejected.status,400,'completion revoked while waiting for lock is rechecked');changed=false;
 reads=0;const response=await post({published:true});assert.equal(response.status,200);assert.equal(product.priceVisibility,'HIDE','publish without price option preserves independently saved setting');assert(product.publishedAt);assert(locks>0);
 profile=false;const hidden=await post({published:false});assert.equal(hidden.status,200,'incomplete profile never prevents hiding');assert.equal(product.publishedAt,null);
 const price=await post({visibilityOnly:true,showPrice:true});assert.equal(price.status,200,'price preference does not publish or require profile approval');assert.equal(product.priceVisibility,'SHOW');assert.equal(product.publishedAt,null);
 profile=true;assert.equal((await post({published:true})).status,400,'shown price still requires valid saved sale price');
 denied=true;const before=writes;assert.equal((await post({published:true})).status,401);assert.equal(writes,before);
 console.log('PASS actual publication route: saved profile completion and lock recheck, UI bypass rejection, hide/price-only independence, preserved hidden-price preference, existing price and auth guards. Isolated persistence only.');
})().catch(error=>{console.error(error);process.exitCode=1;});
