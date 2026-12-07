/* eslint-disable @typescript-eslint/no-require-imports -- Query ports exercise real source/projection filter assembly. */
const assert=require('node:assert/strict'),path=require('node:path'),Module=require('node:module'),esbuild=require('esbuild');
const root=path.resolve(__dirname,'..');
async function load(file,stubs={}){
 const result=await esbuild.build({entryPoints:[path.join(root,file)],bundle:true,platform:'node',format:'cjs',write:false,packages:'external',plugins:[{name:'query-ports',setup(b){b.onResolve({filter:/.*/},a=>Object.hasOwn(stubs,a.path)?{path:a.path,namespace:'port'}:undefined);b.onLoad({filter:/.*/,namespace:'port'},a=>({contents:stubs[a.path],loader:'js'}));}}]});const m=new Module(path.join(root,file),module);m.filename=path.join(root,file);m.paths=module.paths;m._compile(result.outputFiles[0].text,m.filename);return m.exports;
}
(async()=>{
 const {watchConsignmentFilter}=await load('src/domains/watch/shared/watch-consignment-filter.ts');
 const mapper=await load('src/domains/watch/server/inventory-query/watch-inventory-query.mapper.ts');
 const source=await load('src/domains/watch/server/list/watch-list.query.ts');
 const projection=await load('src/domains/projection/server/watch-list/watch-list-projection.query.ts',{'@/server/db/client':'export const dbOrTx=db=>db','./watch-list-projection.mapper':'export const asWatchListProjectionData=data=>data'});
 for(const [value,statuses,exclude]of [['IN',['CONSIGNED_FROM'],false],['OUT',['CONSIGNED_TO'],false],['ANY',['CONSIGNED_FROM','CONSIGNED_TO'],false],['NONE',['CONSIGNED_FROM','CONSIGNED_TO'],true]]){
  assert.deepEqual(watchConsignmentFilter(value),{statuses,exclude});
  const input={consignmentStatus:value,saleStatus:'READY',q:'Seiko',page:1,pageSize:20,meta:'lite',withTotal:true};
  const roundtrip=mapper.toWatchListFilters(mapper.toWatchInventoryQueryInput(input));assert.equal(roundtrip.consignmentStatus,value);assert.equal(roundtrip.saleStatus,'READY');assert.equal(roundtrip.q,'Seiko');
  const where=source.buildWatchListBaseWhere(roundtrip);assert.ok(where.AND.some(condition=>JSON.stringify(condition.product?.is?.status)===JSON.stringify({[exclude?'notIn':'in']:statuses})),'source uses current Product state');
  const queries=[];const db={$queryRaw:async query=>{queries.push(query);return /SELECT\s+"dataJson"/.test(query.sql)?[]:[{count:0,all:0,ready:0,hold:0,sold:0,consigned:0}];}};
  await projection.listWatchListProjection(db,roundtrip);assert.ok(queries.length>=2);
  for(const query of queries){assert.match(query.sql,/FROM "Product" cf/);assert.match(query.sql,exclude?/cf.status::text NOT IN/:/cf.status::text IN/);for(const status of statuses)assert.ok(query.values.includes(status));}
  assert.ok(queries.filter(query=>query.sql.includes("->>'saleStatus' = 'READY'")).length>=2,'rows and exact total preserve the sale filter; sidebar counts intentionally omit it');
 }
 assert.equal(watchConsignmentFilter(''),null);assert.equal(watchConsignmentFilter('unknown'),null);
 console.log('PASS Watch filter query: IN/OUT/ANY/NONE semantics, mapper roundtrip, source and projection row/count assembly combine sale + consignment using live Product status.');
})().catch(error=>{console.error(error);process.exitCode=1;});
