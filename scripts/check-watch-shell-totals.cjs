/* eslint-disable @typescript-eslint/no-require-imports -- Real readers and server adapters with isolated auth/DB ports. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
function loader(ports={}){
 const cache=new Map();
 return function load(file){file=path.resolve(root,file);if(cache.has(file))return cache.get(file).exports;const box={exports:{}};cache.set(file,box);
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const req=key=>{if(Object.hasOwn(ports,key))return ports[key];if(key.startsWith('@/')||key.startsWith('.')){const base=key.startsWith('@/')?path.join(root,'src',key.slice(2)):path.resolve(path.dirname(file),key);const found=[base,base+'.ts',base+'.tsx',path.join(base,'index.ts')].find(p=>fs.existsSync(p)&&fs.statSync(p).isFile());if(!found)throw Error('Missing '+base);return load(found);}return require(key);};
 vm.runInNewContext(code,{module:box,exports:box.exports,require:req,console,URL,URLSearchParams,Request,Response,process,setTimeout,clearTimeout,BigInt},{filename:file});return box.exports;};
}
const {Prisma}=require('@prisma/client');
const query=loader({'@/server/db/client':{dbOrTx:db=>db},'./watch-list-projection.mapper':{asWatchListProjectionData:x=>x}})('src/domains/projection/server/watch-list/watch-list-projection.query.ts');
const visibility=loader()('src/domains/watch/server/list/watch-list-visibility.ts');
const mapper=loader()('src/domains/watch/server/inventory-query/watch-inventory-query.mapper.ts');
async function unit(){
 const options={withPriceTotals:true,includeCostTotals:true,pricePreset:'UNDER_3M',q:'Seiko',page:3};
 const mapped=mapper.toWatchListFilters(mapper.toWatchInventoryQueryInput(options));assert.equal(mapped.withPriceTotals,true);assert.equal(mapped.includeCostTotals,true);assert.equal(mapped.priceMax,3000000);
 const base={audienceSegment:'MEN',view:'all',q:'Seiko',vendorId:'v1',brandId:'b1',saleStatus:'UNSOLD',priceMin:'100',withPriceTotals:true,meta:'lite'};
 const sql=query.watchListPriceTotalsSql({...base,includeCostTotals:true,page:1}),page3=query.watchListPriceTotalsSql({...base,includeCostTotals:true,page:3});
 assert.equal(sql.text,page3.text);assert.deepEqual(sql.values,page3.values);assert(!/LIMIT|OFFSET/.test(sql.text));assert(/SUM/.test(sql.text));assert(sql.values.includes('v1'));assert(sql.values.includes('b1'));assert(sql.values.includes('%seiko%'));assert(sql.text.includes('duplicateConfirmedAt'));
 assert(!query.watchListPriceTotalsSql({...base,includeCostTotals:false}).text.includes('costPrice'),'restricted total query never selects a cost');
 const raw={items:[{costPrice:123456,minPrice:1234}],priceTotals:{currency:'VND',matchedCount:2,sale:{amount:'5',pricedCount:1},cost:{amount:'123456',pricedCount:1}}};
 const scrubbed=visibility.scrubWatchListSensitivePrices(raw);assert.equal(scrubbed.items[0].costPrice,null);assert.equal(scrubbed.priceTotals.cost,undefined);assert(!JSON.stringify(scrubbed).includes('123456'));assert.equal(raw.priceTotals.cost.amount,'123456','scrubbing does not mutate shared result');
 let actor={id:'staff',roles:[],permissions:['PRODUCT_VIEW']},captured;
 const ports={
  '@/server/auth/requirePermission':{requirePermission:async()=>actor},
  '@/constants/permissions':loader()('src/constants/permissions.ts'),
  '@/domains/watch/server':{getAdminWatchList:async input=>{captured=input;return raw;}},
  '@/domains/watch/server/list/watch-list.repo':{listAdminWatches:async input=>{captured=input;return raw;}},
  'next/server':{NextResponse:class extends Response{static json(data,init){return new Response(JSON.stringify(data),{...init,headers:{'content-type':'application/json',...init?.headers}});}}},
 };
 const api=loader(ports)('src/app/api/admin/watches/list/route.ts');
 for(const consistency of ['','source']){const response=await api.GET({nextUrl:new URL('http://fixture?includeCostTotals=true&withPriceTotals=true&consistency='+consistency)}),body=await response.json();assert.equal(captured.includeCostTotals,false);assert.equal(body.data.priceTotals.cost,undefined);assert.equal(response.headers.get('cache-control'),'private, no-store');}
 for(const auth of [{roles:['ADMIN'],permissions:['PRODUCT_VIEW']},{roles:[],permissions:['PRODUCT_VIEW','PRODUCT_COST_VIEW']}]){actor={id:'allowed',...auth};const response=await api.GET({nextUrl:new URL('http://fixture')});assert.equal(captured.includeCostTotals,true);assert.equal((await response.json()).data.priceTotals.cost.amount,'123456');}
 const component=()=>null;
 const detailPorts={...ports,'@/domains/consignment/server/access':{consignmentCapabilities:()=>({}),hasAny:()=>false,consignmentReadPermissions:[]},'@/server/db/client':{prisma:{}},'@/domains/watch/server/detail/watch-operational-overview.service':{getWatchOperationalOverview:async()=>({})},'@/domains/watch/server':{getWatchEditDetail:async()=>({productId:'watch'}),getWatchServiceProjectionDetail:async()=>({}),getWatchTradeHistoryDetail:async()=>({}),getActiveWatchMediaWorkspace:async()=>({})},'next/navigation':{notFound:()=>{throw Error('notFound');}},'@/domains/watch/ui/proposal/WatchDetailUiProposal':{default:component},'@/domains/shared/ui/admin-design-contract/AdminRouteWorkspace':{AdminRouteWorkspace:component}};
 const detail=loader(detailPorts)('src/app/(admin)/admin/watches/[id]/page.tsx');
 const normal=await detail.default({params:Promise.resolve({id:'watch'}),searchParams:Promise.resolve({})});assert.equal(normal.props.selected,'/admin/watches');assert.equal(normal.props.storageKey,'admin:products:menu-width:v1');assert.equal(normal.props.children.props.inWorkspace,true);
 const embedded=await detail.default({params:Promise.resolve({id:'watch'}),searchParams:Promise.resolve({embedded:'1'})});assert.equal(embedded.props.inWorkspace,false);assert.equal(embedded.props.selected,undefined);
 let aggregate;
 const sourcePorts={
  '@/server/db/client':{prisma:{
   watch:{findMany:async()=>[],count:async()=>4},
   watchPrice:{aggregate:async input=>{aggregate=input;return {_sum:{salePrice:new Prisma.Decimal('9007199254740993.25'),costPrice:new Prisma.Decimal('5')},_count:{salePrice:3,costPrice:2}};}},
  }},
  '@/lib/server-perf':{perfStep:(_s,_n,fn)=>fn()},
  '@/domains/acquisition/server/admin-watch-identity.query':{loadAdminIntakeIdentities:async()=>new Map()},
  '../../ui/list/helpers':{mapWatchRow:x=>x},
 };
 const source=loader(sourcePorts)('src/domains/watch/server/list/watch-list.repo.ts');
 const result=await source.listAdminWatches({...base,includeCostTotals:false,withTotal:false});assert.equal(result.priceTotals.matchedCount,4);assert.equal(result.priceTotals.sale.amount,'9007199254740993.25');assert.equal(result.priceTotals.cost,undefined);assert(!Object.hasOwn(aggregate._sum,'costPrice'));assert(aggregate.where.watch.is);assert.equal(result.total,4);
 const amount=loader()('src/domains/shared/ui/admin-design-contract/AdminMoney.tsx').AdminMoney({amount:'9007199254740993.25',precision:'exact'});assert.equal(amount.props.children[0].props.children,'9.007.199.254.740.993,25');
 console.log('PASS filter propagation, unpaged decimal aggregates, source fallback, server cost guards/scrubbing and detail workspace/embedded composition');
}
function sqlFixture(){
 const database=process.env.WATCH_TOTALS_TEST_DATABASE_URL;assert(database,'WATCH_TOTALS_TEST_DATABASE_URL required');const url=new URL(database);assert(['localhost','127.0.0.1','postgres'].includes(url.hostname)&&url.pathname.endsWith('_test'),'only explicit local test DB');
 const schema='watch_totals_contract_'+process.pid;
 const execute=sql=>{const r=spawnSync('psql',[database,'-X','-qAt','-v','ON_ERROR_STOP=1','-c',sql],{encoding:'utf8',maxBuffer:1024*1024});if(r.error)throw r.error;assert.equal(r.status,0,r.stderr);return r.stdout.trim();};
 const literal=x=>x===null?'NULL':typeof x==='number'?String(x):"'"+String(x).replaceAll("'","''")+"'";
 const run=statement=>{const args=statement.values.length?'('+statement.values.map(literal).join(',')+')':'';return JSON.parse(execute('SET search_path TO "'+schema+'"; PREPARE read_totals AS SELECT row_to_json(r) FROM ('+statement.text+') r; EXECUTE read_totals'+args+';').split('\n').at(-1));};
 execute('CREATE SCHEMA "'+schema+'"; SET search_path TO "'+schema+'"; CREATE TABLE "Watch" (id text PRIMARY KEY,"duplicateConfirmedAt" timestamp); CREATE TABLE "ProjectionRecord" ("entityId" text,"projectionKey" text,"projectionVersion" int,status text,"searchText" text,"dataJson" jsonb);');
 try{
  const constants=loader()('src/domains/projection/server/watch-list/watch-list-projection.constants.ts');
  const fixtures=[['a','Seiko 1','10.25','8.50','b1',null],['b','Seiko 2',null,'0','b1',null],['c','Seiko 3','0',null,'b1',null],['other','Omega','200','50','b2',null],['duplicate','Seiko duplicate','999','999','b1','2026-01-01']];
  for(const[id,title,sale,cost,brand,duplicate]of fixtures){const data={row:{salePrice:sale,costPrice:cost},filters:{audienceSegment:'MEN',brandId:brand,vendorId:'v1',salePrice:sale,hasImages:true}};execute('SET search_path TO "'+schema+'"; INSERT INTO "Watch" VALUES ('+literal(id)+','+literal(duplicate)+');INSERT INTO "ProjectionRecord" VALUES ('+[id,constants.WATCH_LIST_PROJECTION_KEY,constants.WATCH_LIST_PROJECTION_VERSION,'READY',title.toLowerCase(),JSON.stringify(data)].map(literal).join(',')+'::jsonb);');}
  const input={q:'Seiko',audienceSegment:'MEN',brandId:'b1',vendorId:'v1',view:'all',withPriceTotals:true,includeCostTotals:true};
  let result=run(query.watchListPriceTotalsSql({...input,page:3,pageSize:1}));assert.equal(result.matchedCount,3);assert.equal(result.saleAmount,'10.25');assert.equal(result.saleCount,2);assert.equal(result.costAmount,'8.50');assert.equal(result.costCount,2);
  const unchanged=run(query.watchListPriceTotalsSql({...input,page:1,pageSize:50}));assert.deepEqual(result,unchanged);
  result=run(query.watchListPriceTotalsSql({...input,priceMin:1}));assert.equal(result.matchedCount,1);assert.equal(result.saleAmount,'10.25');
  result=run(query.watchListPriceTotalsSql({...input,q:'no match'}));assert.equal(result.matchedCount,0);assert.equal(result.saleAmount,null);assert.equal(result.saleCount,0);
  result=run(query.watchListPriceTotalsSql({...input,includeCostTotals:false}));assert(!Object.hasOwn(result,'costAmount'));assert.equal(result.saleAmount,'10.25');
  console.log('PASS PostgreSQL filtered totals independent of pages, brand/vendor/text/range scope, active duplicates, null versus zero and restricted cost selection');
 }finally{execute('DROP SCHEMA "'+schema+'" CASCADE;');}
}
(async()=>{await unit();if(process.argv.includes('--sql'))sqlFixture();})().catch(e=>{console.error(e);process.exitCode=1;});
