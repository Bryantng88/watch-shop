/* eslint-disable @typescript-eslint/no-require-imports -- Actual route with isolated authentication/database ports; no live publication. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');let denied=false,broken=false,reads=0,writes=0,product=null;const permissions=[];
const json=(body,options={})=>new Response(JSON.stringify(body),{...options,headers:{'content-type':'application/json',...options.headers}});
const forbidWrite=()=>{writes++;throw Error('GET must never write or rebuild projections');};
const ports={
 'next/server':{NextResponse:{json}},'@/constants/permissions':{PERMISSIONS:{PRODUCT_UPDATE:'PRODUCT_UPDATE'}},
 '@/server/auth/requirePermissionApi':{requirePermissionApi:async permission=>{permissions.push(permission);return denied?new Response('Forbidden',{status:403}):{id:'reviewer'};}},
 '@/server/db/client':{prisma:{product:{findUnique:async query=>{reads++;if(broken)throw Error('Database unavailable');assert.equal(query.where.id,'watch');assert.equal(query.select.productImage.take,1);assert.equal(query.select.productImage.where.role,'COVER');assert.equal(query.select.productImage.where.isForStorefront,true);return product;},update:forbidWrite},$transaction:forbidWrite}},
 '@/domains/projection/server/watch-list':{rebuildWatchListProjectionRows:forbidWrite},
 '@/domains/storefront/server/public-catalog.repo':{findStorefrontEligibleProductIds:forbidWrite},
 '@/domains/storefront/server/public-catalog-facet-cache':{invalidatePublicCatalogFacets:forbidWrite},
 '@/domains/watch/application/assert-storefront-profile-complete':{assertStorefrontProfileComplete:forbidWrite},
};
const repo={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,'src/domains/watch/server/storefront-publication-status.repo.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:repo,exports:repo.exports});ports['@/domains/watch/server/storefront-publication-status.repo']=repo.exports;
const compiled={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,'src/app/api/admin/watches/[id]/storefront-publish/route.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:compiled,exports:compiled.exports,Response,require:name=>{if(!(name in ports))throw Error('Unexpected runtime import '+name);return ports[name];}});
const read=()=>compiled.exports.GET(new Request('http://fixture/api/admin/watches/watch/storefront-publish'),{params:Promise.resolve({id:'watch'})});
(async()=>{
 product={publishedAt:null,storefrontImageKey:'private-cover-key.jpg',productImage:[]};let response=await read();assert.equal(response.headers.get('cache-control'),'no-store');assert.deepEqual(await response.json(),{data:{published:false,hasCover:true}});
 product={publishedAt:null,storefrontImageKey:null,productImage:[{id:'cover'}]};assert.equal((await(await read()).json()).data.hasCover,true);
 product={publishedAt:new Date(),storefrontImageKey:null,productImage:[]};assert.deepEqual(await(await read()).json(),{data:{published:true,hasCover:false}});
 product=null;assert.equal((await read()).status,404);
 denied=true;const before=reads;assert.equal((await read()).status,403);assert.equal(reads,before,'denied actor cannot read product status');denied=false;broken=true;response=await read();assert.equal(response.status,503);assert(!JSON.stringify(await response.json()).includes('Database unavailable'));
 assert(permissions.every(p=>p==='PRODUCT_UPDATE'));assert.equal(writes,0);console.log('PASS actual storefront-status GET: publication permission, bounded confirmed-Cover read, minimal no-store DTO, missing product, safe unavailable status and zero mutation/projection/cache writes.');
})().catch(error=>{console.error(error);process.exitCode=1;});
