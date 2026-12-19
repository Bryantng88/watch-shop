/* eslint-disable @typescript-eslint/no-require-imports -- Actual page with isolated auth/navigation ports. */
const assert=require('node:assert/strict'),vm=require('node:vm'),esbuild=require('esbuild');
(async()=>{
 const built=await esbuild.build({entryPoints:['src/app/(admin)/admin/ben/page.tsx'],bundle:true,jsx:'automatic',platform:'node',format:'cjs',packages:'external',write:false,plugins:[{name:'entry-ports',setup(b){
  b.onResolve({filter:/^(next\/navigation|@\/server\/auth\/requirePermission)$/},a=>({path:a.path,namespace:'entry'}));
  b.onLoad({filter:/.*/,namespace:'entry'},a=>({contents:a.path==='next/navigation'?'export const redirect=destination=>{throw Object.assign(new Error("redirect"),{destination})};':'export const getCurrentUserPermissions=async()=>({permissions:globalThis.__permissions});'}));
 }}]});
 const loaded={exports:{}},context={module:loaded,exports:loaded.exports,require,URLSearchParams,__permissions:[]};
 vm.runInNewContext(built.outputFiles[0].text,context);
 const page=params=>loaded.exports.default({searchParams:Promise.resolve(params)});
 const legacy=await page({chat:'room-1'});assert.equal(legacy.props.href,'/ben.webmanifest');assert.equal(legacy.props.crossOrigin,'use-credentials');
 context.__permissions=['TASK_VIEW'];
 for(const [params,destination]of [[{},'/admin/personal-work'],[{chat:'room-1',chatMessage:'message-1'},'/admin/personal-work?chat=room-1&chatMessage=message-1'],[{chat:'https://evil.test'},'/admin/personal-work']])await assert.rejects(()=>page(params),error=>error.destination===destination);
 console.log('PASS actual installed Ben entry: existing Work permission, canonical roster, preserved chat deep link, rejected external target and protected manifest fallback.');
})().catch(error=>{console.error(error);process.exitCode=1});
