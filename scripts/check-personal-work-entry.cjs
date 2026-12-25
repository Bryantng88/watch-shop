/* eslint-disable @typescript-eslint/no-require-imports -- Execute actual page/service modules with controlled data ports. */
const {build}=require('esbuild'),ts=require('typescript'),fs=require('node:fs/promises'),vm=require('node:vm'),assert=require('node:assert/strict');
const React=require('react'),{renderToPipeableStream,renderToStaticMarkup}=require('react-dom/server'),{PassThrough}=require('node:stream');
async function load(entry,ports,passthrough=[]){
 const source=await fs.readFile(entry,'utf8'),tree=ts.createSourceFile(entry,source,ts.ScriptTarget.Latest,true),imports=new Map();
 for(const node of tree.statements){if(!ts.isImportDeclaration(node)||node.importClause?.isTypeOnly)continue;const names=[],clause=node.importClause;if(clause?.name)names.push('default');if(clause?.namedBindings&&ts.isNamedImports(clause.namedBindings))for(const spec of clause.namedBindings.elements)if(!spec.isTypeOnly)names.push(spec.propertyName?.text||spec.name.text);imports.set(node.moduleSpecifier.text,[...new Set([...(imports.get(node.moduleSpecifier.text)||[]),...names])]);}
 globalThis.workEntryPorts=ports;
 const output=await build({entryPoints:[entry],bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',packages:'external',plugins:[{name:'ports',setup(b){b.onResolve({filter:/.*/},a=>{if(a.importer.replaceAll('\\','/').endsWith(entry.replaceAll('\\','/'))&&imports.has(a.path)&&!['react','@prisma/client','@/constants/permissions',...passthrough].includes(a.path))return{path:a.path,namespace:'port'};});b.onLoad({filter:/.*/,namespace:'port'},a=>({loader:'js',contents:a.path.endsWith('.css')?'export default new Proxy({}, {get:(_,key)=>key});':imports.get(a.path).map(name=>ports.values?.[name] !== undefined ? `export const ${name}=globalThis.workEntryPorts.values[${JSON.stringify(name)}];` : name==='prisma'?'export const prisma=globalThis.workEntryPorts.db;':name==='default'?'export default (...args)=>globalThis.workEntryPorts.call("default",args);':`export const ${name}=(...args)=>globalThis.workEntryPorts.call(${JSON.stringify(name)},args);`).join('\n')}));}}]});const loaded={exports:{}};vm.runInNewContext(output.outputFiles[0].text,{module:loaded,exports:loaded.exports,require,globalThis,console,Date,URL,URLSearchParams});return loaded.exports;
}
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return{promise,resolve,reject};};
async function until(predicate){for(let i=0;i<100;i++){if(predicate())return;await new Promise(setImmediate);}assert(predicate(),'expected stream state');}
function stream(element){let html='',errors=[];const target=new PassThrough();target.on('data',chunk=>{html+=chunk;});const done=new Promise(resolve=>target.on('end',resolve));const rendered=renderToPipeableStream(element,{onShellReady(){rendered.pipe(target);},onError(error){errors.push(error);}});return{html:()=>html,errors,done};}
(async()=>{
 let summary=deferred(),rows=deferred(),summaryInputs=[],listCalls=0,allowed=true,current={id:'reader',roles:[]},permissions=['TASK_VIEW'];
 const ports={call(name,args){
  if(name==='getCurrentUserPermissions')return{user:current,permissions};
  if(name==='requirePermission'){assert.equal(args[0],'TASK_VIEW');if(!allowed)throw Error('Forbidden');return{id:'reader'};}
  if(name==='redirect')throw Error('redirect:'+args[0]);
  if(name==='getPersonalWorkPageData'){summaryInputs.push(args[1]);return summary.promise;}
  if(name==='getWorkListPage'){listCalls++;return rows.promise;}
  if(name==='scheduleDate')return'2026-12-24';
  if(name==='PersonalWorkFrame')return React.createElement('main',{'data-chat-frame':args[0].userId},React.createElement('aside',null,'Trao đổi'),args[0].children);
  if(name==='WorkChatLayout')return React.createElement('main',{'data-chat-only':String(!args[0].canViewWork)},args[0].children);
  if(name==='PersonalWorkPanelState')return React.createElement('p',{'data-work-state':args[0].failed?'failed':'loading'},args[0].failed?'Thử tải lại':'Đang tải công việc');
  if(name==='PersonalWorkClient')return React.createElement('section',{'data-work-ready':true,'data-embedded':String(args[0].embedded),'data-seeded':String(Boolean(args[0].data.initialList))});
  throw Error('unexpected port '+name);
 }};
 const page=await load('src/app/(admin)/admin/personal-work/page.tsx',ports);
 const element=await page.default({searchParams:Promise.resolve({})});assert.equal(summaryInputs.length,0,'authorized page must resolve before Work reads');
 const first=stream(element);await until(()=>first.html().includes('data-chat-frame'));assert(first.html().includes('Trao đổi'));assert(first.html().includes('data-work-state="loading"'));assert(!first.html().includes('data-work-ready'));assert.equal(summaryInputs[0].includeMergedRedirects,false);assert.equal(listCalls,0);
 summary.resolve({currentUserId:'reader',items:[]});await until(()=>listCalls===1);assert(!first.html().includes('data-work-ready'),'row hydration must not block the frame');rows.resolve({items:[],nextCursor:null,total:0});await first.done;assert.equal(first.errors.length,0);assert(first.html().includes('data-embedded="true"'));assert(first.html().includes('data-seeded="true"'));assert.equal((first.html().match(/data-chat-frame=/g)||[]).length,1);
 // Failure stays in the work slot; chat/navigation remain mounted.
 summary=deferred();const failed=stream(await page.default({searchParams:Promise.resolve({})}));await until(()=>failed.html().includes('data-chat-frame'));summary.reject(Error('DB unavailable'));await failed.done;assert(failed.html().includes('data-work-state="failed"'));assert(failed.html().includes('Trao đổi'));assert.equal(failed.errors.length,0);
 // A failed first row page still hands the authorized index to the existing client retry flow.
 summary=deferred();rows=deferred();const beforeRows=listCalls;const rowFailure=stream(await page.default({searchParams:Promise.resolve({})}));await until(()=>rowFailure.html().includes('data-chat-frame'));summary.resolve({currentUserId:'reader',items:[]});await until(()=>listCalls===beforeRows+1);rows.reject(Error('Row fetch unavailable'));await rowFailure.done;assert(rowFailure.html().includes('data-seeded="false"'));assert(rowFailure.html().includes('data-embedded="true"'));
 // Deep links and compact mode retain their original behavior and full redirect lookup.
 summary=deferred();rows=deferred();const expectedInputs=summaryInputs.length+1;const linked=stream(await page.default({searchParams:Promise.resolve({view:'list',item:'merged-old'})}));await until(()=>summaryInputs.length===expectedInputs);assert.equal(summaryInputs.at(-1).includeMergedRedirects,true);summary.resolve({currentUserId:'reader',items:[]});rows.resolve({items:[],nextCursor:null,total:0});await linked.done;assert(!linked.html().includes('data-chat-frame'));assert(linked.html().includes('data-embedded="false"'));
 permissions=[];allowed=false;const before=summaryInputs.length;const chatOnly=await page.default({searchParams:Promise.resolve({})});assert(renderToStaticMarkup(chatOnly).includes('data-chat-only="true"'));await assert.rejects(()=>page.default({searchParams:Promise.resolve({section:'work'})}),/Forbidden/);assert.equal(summaryInputs.length,before);
 current=null;await assert.rejects(()=>page.default({searchParams:Promise.resolve({})}),/redirect:\/login/);
 // Actual summary reader: omit only the merge-graph read, keep the same ACL and user context.
 const queries=[];const context={currentUserId:'reader',categories:[],availableUsers:[],canManageDefaultCategories:false,codex:{},calendar:{},items:[]};
 const db={taskItem:{findMany:async query=>{queries.push(query);return[];}},personalWorkCategory:{findMany:async()=>[]}};
 const service=await load('src/domains/personal-work/server/personal-work.service.ts',{db,call(name,args){if(name==='getAuthUserId')return args[0].id;if(name==='personalWorkListAccessWhere')return{personalOwnerUserId:args[0]};if(name==='hydrateTaskItemsWithTagsRepo')return args[1];throw Error('unexpected service port '+name);}},['../shared/personal-work.types']);
 const baseline=await service.getPersonalWorkPageData({id:'reader'},{summary:true,context});assert.equal(queries.length,2);const acl=JSON.stringify(queries[0].where);queries.length=0;
 const faster=await service.getPersonalWorkPageData({id:'reader'},{summary:true,context,includeMergedRedirects:false});assert.equal(queries.length,1);assert.equal(JSON.stringify(queries[0].where),acl);assert.equal(JSON.stringify(faster),JSON.stringify(baseline));queries.length=0;await assert.rejects(()=>service.getPersonalWorkPageData({id:'other'},{summary:true,context,includeMergedRedirects:false}),/Ngữ cảnh/);assert.equal(queries.length,0);
 const list=await load('src/domains/personal-work/server/work-list-page.ts',{call(name,args){if(name==='getAuthUserId')return args[0].id;if(name==='getPersonalWorkPageData'){assert.equal(args[1].includeMergedRedirects,false);return context;}throw Error(name);}},['../shared/work-list-query']);
 const emptyPage=await list.getWorkListPage({view:'TODAY',scope:'ALL',domain:'ALL',day:'2026-12-24'},{id:'reader'});assert.equal(emptyPage.total,0);assert.equal(emptyPage.items.length,0);
 // The real shared work body must use exactly one outer frame, never nest a second chat layout.
 const workspace=await load('src/domains/personal-work/ui/PersonalWorkWorkspace.tsx',{values:{PERSONAL_WORK_VIEWS:[['TODAY','Hôm nay']]},call(name,args){const props=args[0];if(name==='PersonalWorkFrame')return React.createElement('main',{'data-frame':true},props.children);if(name==='MobileBusinessHeader')return React.createElement('h2',null,props.title);if(name==='PersonalWorkViewMenu')return null;return React.createElement('div',null,props?.children);}});
 const props={userId:'reader',view:'TODAY',compact:false,counts:{TODAY:0},summary:'Summary',children:React.createElement('p',null,'Work rows')};
 const embeddedHtml=renderToStaticMarkup(React.createElement(workspace.PersonalWorkWorkspace,{...props,embedded:true}));assert(!embeddedHtml.includes('data-frame'));assert(embeddedHtml.includes('Công việc'));assert(embeddedHtml.includes('Work rows'));
 const standaloneHtml=renderToStaticMarkup(React.createElement(workspace.PersonalWorkWorkspace,props));assert.equal((standaloneHtml.match(/data-frame=/g)||[]).length,1);
 const compactHtml=renderToStaticMarkup(React.createElement(workspace.PersonalWorkWorkspace,{...props,compact:true}));assert(!compactHtml.includes('data-frame'));assert(compactHtml.includes('Quản lý công việc'));
 delete globalThis.workEntryPorts;console.log('PASS work entry: authorized frame streams before summary and rows; failure isolated; first page seeded; compact/deep links and TASK_VIEW gates retained; default visit skips merge scan without changing ACL/context');
})().catch(error=>{console.error(error);process.exitCode=1;});
