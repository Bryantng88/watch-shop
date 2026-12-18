/* eslint-disable @typescript-eslint/no-require-imports */
const {buildSync}=require('esbuild'),vm=require('node:vm'),assert=require('node:assert/strict');
const compiled=buildSync({entryPoints:['src/domains/internal-chat/server/chat-reference-search.ts'],bundle:true,platform:'node',format:'cjs',write:false,packages:'external'}).outputFiles[0].text;
const port={exports:{}};vm.runInNewContext(compiled,{module:port,exports:port.exports,require});
(async()=>{
 const calls=[];const db={user:{findFirst:async()=>({id:'staff',isActive:true})}};
 for(const model of ['taskItem','product','order','serviceRequest'])db[model]={findMany:async args=>{calls.push({model,args});return [];}};
 const actor={id:'staff',roles:[],permissions:[]};
 await port.exports.searchChatReferences(db,actor,'Seiko');assert.equal(calls.length,0,'no domain access means no domain queries');
 await port.exports.searchChatReferences(db,{...actor,permissions:['PRODUCT_VIEW']},'Seiko');assert.equal(calls.length,1);assert.equal(calls[0].model,'product');assert.equal(calls[0].args.take,6);assert.deepEqual(JSON.parse(JSON.stringify(calls[0].args.where.watch)),{isNot:null});
 calls.length=0;
 await port.exports.searchChatReferences(db,{...actor,permissions:['PRODUCT_VIEW','ORDER_VIEW']},'','WATCH');
 assert.equal(calls.length,1,'typed empty picker only queries its own authorized domain');assert.equal(calls[0].model,'product');
 calls.length=0;
 await port.exports.searchChatReferences(db,actor,'','WATCH');assert.equal(calls.length,0,'typed lists do not bypass domain permissions');
 calls.length=0;db.user.findFirst=async()=>null;
 await assert.rejects(()=>port.exports.searchChatReferences(db,actor,'Seiko'));assert.equal(calls.length,0,'inactive staff rejected before searching');
 console.log('PASS reference search permissions, bounded queries, watch-only products and staff guard');
})().catch(e=>{console.error(e);process.exitCode=1;});
