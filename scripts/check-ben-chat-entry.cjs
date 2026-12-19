/* eslint-disable @typescript-eslint/no-require-imports -- Actual page with isolated auth/navigation ports. */
const assert=require('node:assert/strict'),vm=require('node:vm'),esbuild=require('esbuild');
(async()=>{
 const built=await esbuild.build({entryPoints:['src/app/(admin)/admin/ben/page.tsx'],bundle:true,jsx:'automatic',platform:'node',format:'cjs',packages:'external',write:false,plugins:[{name:'entry-ports',setup(b){
  b.onResolve({filter:/^(next\/navigation|@\/server\/auth\/requirePermission)$/},a=>({path:a.path,namespace:'entry'}));
  b.onLoad({filter:/.*/,namespace:'entry'},a=>({contents:a.path==='next/navigation'?'export const redirect=destination=>{throw Object.assign(new Error("redirect"),{destination})};':'export const getCurrentUserPermissions=async()=>({user:globalThis.__user,permissions:globalThis.__permissions});'}));
 }}]});
 const loaded={exports:{}},context={module:loaded,exports:loaded.exports,require,URLSearchParams,__permissions:[],__user:{id:"staff",roles:[]}};
 vm.runInNewContext(built.outputFiles[0].text,context);
 const page=params=>loaded.exports.default({searchParams:Promise.resolve(params)});
 await assert.rejects(()=>page({chat:'room-1'}),error=>error.destination==='/admin/personal-work?chat=room-1');
 context.__user=null;await assert.rejects(()=>page({}),error=>error.destination==='/login');context.__user={id:'staff',roles:[]};
 context.__permissions=['TASK_VIEW'];
 for(const [params,destination]of [[{},'/admin/personal-work'],[{chat:'room-1',chatMessage:'message-1'},'/admin/personal-work?chat=room-1&chatMessage=message-1'],[{chat:'https://evil.test'},'/admin/personal-work']])await assert.rejects(()=>page(params),error=>error.destination===destination);
 console.log('PASS actual installed Ben entry: shared chat for staff with/without Work permission, login required, preserved deep link and rejected external target.');
})().catch(error=>{console.error(error);process.exitCode=1});
