const assert=require('node:assert/strict'),vm=require('node:vm'),esbuild=require('esbuild');
(async()=>{
 const built=await esbuild.build({entryPoints:['src/app/(admin)/admin/personal-work/page.tsx'],bundle:true,jsx:'automatic',platform:'node',format:'cjs',packages:'external',write:false,plugins:[{name:'page-ports',setup(b){
  const ports={
   'next/navigation':'export const redirect=destination=>{throw Object.assign(new Error("redirect"),{destination})};',
   '@/server/auth/requirePermission':'export const getCurrentUserPermissions=async()=>({user:globalThis.__user,permissions:globalThis.__permissions});export const requirePermission=async()=>{if(!globalThis.__permissions.includes("TASK_VIEW"))throw Object.assign(new Error("denied"),{destination:"/403"});return globalThis.__user};',
   '@/domains/internal-chat/ui/WorkChatLayout':'export const WorkChatLayout="chat-only-workspace";',
   '@/domains/personal-work/ui/PersonalWorkClient':'export const PersonalWorkClient="work-client";',
   '@/domains/personal-work':'export const getPersonalWorkPageData=async()=>{globalThis.__workReads++;return {}};',
   '@/domains/personal-work/server/work-list-page':'export const getWorkListPage=async()=>{globalThis.__workReads++;return {items:[]}};',
   '@/domains/personal-work/shared/personal-work-schedule':'export const scheduleDate=()=>"2026-12-19";'
  };
  b.onResolve({filter:/.*/},a=>Object.hasOwn(ports,a.path)?{path:a.path,namespace:'ports'}:undefined);
  b.onLoad({filter:/.*/,namespace:'ports'},a=>({contents:ports[a.path]}));
 }}]});
 const loaded={exports:{}},context={module:loaded,exports:loaded.exports,require,Date,__user:{id:'staff',roles:[]},__permissions:[],__workReads:0};
 vm.runInNewContext(built.outputFiles[0].text,context);
 const page=params=>loaded.exports.default({searchParams:Promise.resolve(params)});
 const manifest=element=>{const link=element.props.children.find(x=>x.type==='link'&&x.props.rel==='manifest');assert.equal(link.props.href,'/ben.webmanifest');assert.equal(link.props.crossOrigin,'use-credentials');};
 const chat=await page({chat:'room-1'});manifest(chat);const layout=chat.props.children.find(x=>x.type==='chat-only-workspace');assert.equal(layout.props.canViewWork,false);assert.equal(context.__workReads,0);
 for(const params of [{section:'work'},{view:'list'},{item:'private-work'},{work:'private-work'}])await assert.rejects(()=>page(params),e=>e.destination==='/403');
 assert.equal(context.__workReads,0,'no Work reads without permission');
 context.__permissions=['TASK_VIEW'];manifest(await page({}));assert.equal(context.__workReads,2);
 context.__user=null;await assert.rejects(()=>page({}),e=>e.destination==='/login');
 console.log('PASS shared chat page: no Work reads/pane without permission, protected Work links, authorized Work data and login guard');
})().catch(e=>{console.error(e);process.exitCode=1});
