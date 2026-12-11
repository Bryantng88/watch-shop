/* eslint-disable @typescript-eslint/no-require-imports -- SQL regression runner with isolated database guards. */
const assert=require('node:assert/strict'),path=require('node:path'),Module=require('node:module'),{randomUUID}=require('node:crypto');
const {PrismaClient}=require(process.env.VENDOR_PRISMA_CLIENT||'@prisma/client');
async function bundle(){return (await require('esbuild').build({entryPoints:[path.resolve('src/domains/projection/server/technical-case-list.query.ts')],bundle:true,platform:'node',format:'cjs',packages:'external',write:false,plugins:[{name:'ports',setup(build){const ports={'@/server/db/client':'module.exports={prisma:globalThis.__caseDb}', './projection-read.service':'exports.ensureProjectionReady=async()=>({ready:true})','./technical-issue-board.projection':'exports.TECHNICAL_ISSUE_BOARD_PROJECTION_KEY="technical-issue-board";exports.TECHNICAL_ISSUE_BOARD_PROJECTION_VERSION=1;'};build.onResolve({filter:/.*/},args=>Object.hasOwn(ports,args.path)?{path:args.path,namespace:'ports'}:undefined);build.onLoad({filter:/.*/,namespace:'ports'},args=>({contents:ports[args.path],loader:'js'}));}}]})).outputFiles[0].text;}
(async()=>{
 if(process.argv.includes('--bundle')){require('node:fs').writeFileSync(process.argv.at(-1),await bundle());return;}
 const u=new URL(process.env.DATABASE_URL||'http://invalid');assert((['127.0.0.1','localhost'].includes(u.hostname)&&u.pathname==='/vendor_technical_test')||(u.hostname==='watch-shop-staging-db'&&/^\/pr205_items_[a-f0-9]{8}$/.test(u.pathname)),'Only disposable CI or restored rehearsal databases are allowed');
 const db=new PrismaClient();globalThis.__caseDb=db;
 let query;
 if(process.env.CASE_QUERY_BUNDLE)query=require(process.env.CASE_QUERY_BUNDLE);else{const mod=new Module(__filename,module);mod.filename=__filename;mod.paths=module.paths;mod._compile(await bundle(),__filename);query=mod.exports;}
 const prefix='CASE-'+randomUUID(),key='technical-issue-board',ids=[];
 async function seed(sr,stage,index,extra={}){const id=prefix+'-'+sr+'-'+index;ids.push(id);const d={id,serviceRequestId:prefix+'-'+sr,summary:prefix+' Lau dầu '+sr,serviceRequest:{refNo:prefix+'-'+sr,productTitle:'Đồng hồ '+prefix,sku:'WATCH-SAME',imageUrl:null,productId:'SAME-WATCH'},updatedAt:new Date().toISOString(),vendorName:null,actionMode:'INTERNAL',actualCost:null,estimatedCost:null,expectedCompletionAt:null,priority:'NORMAL',...extra};await db.projectionRecord.create({data:{projectionKey:key,projectionVersion:1,rowKey:id,entityId:id,status:stage,dataJson:d}});}
 const get=(values={})=>query.listTechnicalCases(new URLSearchParams({q:prefix,scope:'PROCESSING',doneRange:'ALL',...values}),'viewer',db);
 try{
  await seed('mixed','DONE',0,{actualCost:0,estimatedCost:900000});await seed('mixed','PROCESSING',1,{estimatedCost:100000,priority:'URGENT',expectedCompletionAt:new Date(Date.now()-86400000).toISOString()});
  for(let i=2;i<27;i++)await seed('mixed','READY',i);
  await seed('second','DONE',0,{actualCost:200000});await seed('old','DONE',0,{updatedAt:new Date(Date.now()-60*86400000).toISOString()});await seed('canceled','CANCELED',0);
  let page=await get();assert.equal(page.total,1);assert.equal(page.items[0].total,27);assert.equal(page.items[0].done,1);assert.equal(page.items[0].stage,'PROCESSING');assert.equal(page.items[0].cost,100000);assert.equal(page.items[0].unknownCosts,25);assert.equal(page.counts.DONE,2);assert.equal(page.items[0].overdue,true);assert.equal((await get({scope:'ALL'})).total,3,'all includes completed cases');assert.equal(page.counts.ALL,3);assert(!Object.hasOwn(page.counts,'READY'));
  assert.equal((await get({scope:'DONE',doneRange:'14D'})).total,1);assert.equal((await get({scope:'DONE',doneRange:'ALL'})).total,2);
  assert.equal((await get({q:prefix+' lau dau'})).total,1,'accent-insensitive search');
  assert.equal((await get({attention:'OVERDUE'})).total,1);assert.equal((await get({priority:'URGENT'})).total,1);
  for(let i=0;i<26;i++)await seed('page-'+i,'READY',0,{summary:prefix+' paging',actualCost:0});
  page=await get({q:prefix+' paging',scope:'INSPECT',page:'2'});assert.equal(page.total,26);assert.equal(page.page,2);assert.equal(page.items.length,1);assert.equal(page.items[0].cost,0);assert.equal(page.items[0].stage,'INSPECT','legacy READY is classified with inspection');
  page=await get({q:prefix+' paging',scope:'READY',page:'999'});assert.equal(page.page,2);assert.equal(page.items.length,1,'past-last page clamps without losing rows');
  const empty=await get({q:prefix+' no-match'});assert.equal(empty.total,0);assert.equal(empty.page,1);assert.deepEqual(empty.items,[]);
  for(const pending of ['INSPECT','READY']){const sr='partial-'+pending;await seed(sr,'DONE',0);await seed(sr,pending,1);const partial=await get({q:prefix+' '+sr});assert.equal(partial.total,1);assert.equal(partial.items[0].stage,'PROCESSING','done plus unstarted stays processing');assert.equal(partial.items[0].done,1);assert.equal((await get({q:prefix+' '+sr,scope:'INSPECT'})).total,0);}
  console.log('Technical case SQL: grouping, full progress, separate SRs, exact costs/zero/unknown, status filters, accent search, retention and server pagination passed.');
 }finally{await db.projectionRecord.deleteMany({where:{projectionKey:key,rowKey:{in:ids}}});await db.$disconnect();}
})().catch(error=>{console.error(error);process.exitCode=1});
