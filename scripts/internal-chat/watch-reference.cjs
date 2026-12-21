/* eslint-disable @typescript-eslint/no-require-imports -- Reference projection and media access regression. */
const {build}=require('esbuild'),assert=require('node:assert/strict'),vm=require('node:vm');
(async()=>{
 const built=await build({entryPoints:['src/domains/internal-chat/server/chat-references.ts'],bundle:true,write:false,platform:'node',format:'cjs',plugins:[{name:'work-access',setup(b){b.onResolve({filter:/personal-work.service$/},()=>({path:'work-access',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:'export async function assertPersonalWorkAccess(){throw Error("fixture: no work access")}'}));}}]});
 const loaded={exports:{}};vm.runInNewContext(built.outputFiles[0].text,{module:loaded,exports:loaded.exports,require});const resolve=loaded.exports.resolveChatReference;
 let queries=[];let product={id:'watch',title:'Frederique Constant',watch:{id:'watch'},primaryImageUrl:'fallback.jpg',storefrontImageKey:'storefront.jpg',productImage:[{fileKey:'products/inline/active/watch.webp'}]};
 const db={product:{findUnique:async q=>{queries.push(q);return product}},order:{findUnique:async()=>({id:'order',refNo:'OD-12'})}};
 const viewer={id:'viewer',roles:[],permissions:['PRODUCT_VIEW','ORDER_VIEW']};
 const watch=await resolve(db,{type:'WATCH',id:'watch'},viewer);assert.equal(watch.imageUrl,'/api/media/sign?key=products%2Finline%2Factive%2Fwatch.webp');assert.equal(watch.href,'/admin/watches/watch');assert.equal(watch.available,true);
 const images=queries[0].select.productImage;assert.equal(images.where.role,'INLINE');assert.equal(images.take,1);assert.deepEqual(JSON.parse(JSON.stringify(images.orderBy)),[{sortOrder:'asc'},{createdAt:'asc'},{id:'asc'}]);
 product={...product,productImage:[]};assert.equal((await resolve(db,{type:'WATCH',id:'watch'},viewer)).imageUrl,'/api/media/sign?key=fallback.jpg');
 product={...product,primaryImageUrl:null,storefrontImageKey:null};assert.equal((await resolve(db,{type:'WATCH',id:'watch'},viewer)).imageUrl,null);
 const before=queries.length,denied=await resolve(db,{type:'WATCH',id:'watch'},{...viewer,permissions:[]});assert.equal(queries.length,before);assert.equal(denied.available,false);assert.equal(denied.href,null);assert.equal(denied.imageUrl,undefined);assert.notEqual(denied.title,product.title);
 const order=await resolve(db,{type:'ORDER',id:'order'},viewer);assert.equal(order.imageUrl,undefined);assert.equal(order.title,'OD-12');
 product=null;assert.equal((await resolve(db,{type:'WATCH',id:'watch'},viewer)).imageUrl,undefined);
 console.log('PASS watch Inline selection and fallback, stable order, missing media/product, permission redaction and photo-free order reference');
})().catch(error=>{console.error(error);process.exitCode=1});
