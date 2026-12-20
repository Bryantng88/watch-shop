/* eslint-disable @typescript-eslint/no-require-imports -- Exercise actual Next cache serialization with a synthetic database port. */
const {buildSync}=require('esbuild'),vm=require('node:vm'),assert=require('node:assert/strict');
const previousAsyncLocalStorage=globalThis.AsyncLocalStorage;
globalThis.AsyncLocalStorage=require('node:async_hooks').AsyncLocalStorage;
const {unstable_cache}=require('next/cache');
const source={id:'staff',email:'staff@example.test',username:'staff',name:'Staff',avatarUrl:null,isActive:true,passwordHash:'synthetic-not-a-real-password',personalStorageQuotaBytes:1048576n,chatGroupManage:true,roles:[{name:'ADMIN',permissions:[{code:'USER_VIEW'}]}],vendorTechnicalAccount:null};
const db={user:{findUnique:async args=>args.select?Object.fromEntries(Object.keys(args.select).filter(key=>args.select[key]).map(key=>[key,source[key]])):{...source}}};
const compiled=buildSync({entryPoints:['src/app/(admin)/admin/auth/_server/auth.repo.ts'],bundle:true,platform:'node',format:'cjs',write:false,packages:'external',alias:{'@/server/db/client':'auth-cache-db'},external:['auth-cache-db']}).outputFiles[0].text;
const port={exports:{}};vm.runInNewContext(compiled,{module:port,exports:port.exports,require:name=>name==='auth-cache-db'?{prisma:db}:require(name)});
const previous=globalThis.__incrementalCache,entries=new Map();
globalThis.__incrementalCache={generateSimpleCacheKey:async key=>key,get:async key=>entries.has(key)?{value:entries.get(key),isStale:false}:null,set:async(key,value)=>entries.set(key,value)};
(async()=>{
 try{
  await assert.rejects(unstable_cache(async()=>({...source}),['legacy-auth-quota-fixture'])(),/BigInt/,'raw User with quota reproduces the cache failure');
  let reads=0;const cached=unstable_cache(async id=>{reads++;return port.exports.findUserById(id);},['auth-safe-projection-fixture']);
  const result=await cached('staff');assert.equal(result.id,'staff');assert.equal(result.isActive,true);assert.equal(result.roles[0].permissions[0].code,'USER_VIEW');
  assert.equal('personalStorageQuotaBytes' in result,false);assert.equal('passwordHash' in result,false);
  const reused=await cached('staff');assert.equal(reused.id,'staff');assert.equal(reads,1,'second call uses the real Next serialized cache');
  source.vendorTechnicalAccount={userId:'staff',vendorId:'vendor',isActive:true,reconciliationEnabled:true,vendor:{isActive:true,role:'SUPPLIER',businessRoles:[]}};
  const external=await port.exports.findUserById('staff');assert.equal(external.vendorTechnicalAccount.vendorId,'vendor','vendor access projection is preserved');
  assert.doesNotThrow(()=>JSON.stringify(external));
  console.log('PASS actual Next cache: raw BigInt failure reproduced, auth projection serializes, cached reuse works, role/vendor scope preserved, quotas and password hashes excluded');
 }finally{globalThis.__incrementalCache=previous;globalThis.AsyncLocalStorage=previousAsyncLocalStorage;}
})().catch(error=>{console.error(error);process.exitCode=1;});
