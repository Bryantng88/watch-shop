/* eslint-disable @typescript-eslint/no-require-imports -- Real action/guard/date helpers with isolated authorization and mutation ports. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),cache=new Map();let state='WAITING',allowed=true,unknown=null,writes=0,finalized=0;
const actor={id:'owner'},db={taskExecution:{findFirst:async()=>({targetId:'request'})},$queryRaw:async()=>[],purchaseRequest:{findUniqueOrThrow:async()=>({status:state})}};
function load(file){const full=path.join(root,file);if(cache.has(full))return cache.get(full).exports;const m={exports:{}};cache.set(full,m);
 const code=ts.transpileModule(fs.readFileSync(full,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(code,{module:m,exports:m.exports,require:name=>{
  if(name==='@/server/auth/requirePermission')return {requirePermission:async()=>{if(!allowed)throw Error('permission denied');return actor;}};
  if(name==='@/constants/permissions')return {PERMISSIONS:{TASK_VIEW:'TASK_VIEW'}};
  if(name==='@/server/observability/interaction-timing')return {measureInteraction:async(_name,work)=>work()};
  if(name==='next/server')return {after:()=>{}};
  if(name==='next/cache')return {revalidatePath:()=>{}};
  if(name==='../server/personal-work-calendar-mutations')return {updatePersonalWorkWithCalendar:async(input,user)=>{assert.equal(user,actor);if(unknown)throw unknown;await guard(db,input.id,{status:input.status},user);writes++;return {ok:true,calendarSync:'QUEUED'};},finalizePersonalWorkWithCalendar:async(id,user)=>{assert.equal(user,actor);if(unknown)throw unknown;await guard(db,id,{status:'DONE'},user);finalized++;return {ok:true,calendarSync:'NOT_LINKED'};}};
  if(name==='@/domains/personal-work/shared/purchase-request-work')return {purchaseRequestWorkId:id=>'work-'+id};
  if(name==='@/domains/purchase-request/shared/purchase-request-work-error')return load('src/domains/purchase-request/shared/purchase-request-work-error.ts');
  if(file.endsWith('/personal-work.actions.ts')&&name!=='../shared/work-completion')return {};
  if(name.startsWith('.'))return load(path.relative(root,path.resolve(path.dirname(full),name))+'.ts');
  return require(name);
 }},{filename:full});return m.exports;
}
const {guardPurchaseRequestWorkMutation:guard}=load('src/domains/purchase-request/server/purchase-request-work-lifecycle.service.ts');
const {completePersonalWorkAction:complete}=load('src/domains/personal-work/actions/personal-work.actions.ts');
const dates=load('src/domains/personal-work/shared/work-date-range.ts');
(async()=>{
 let result=await complete({id:'work-request',status:'DONE'});assert.equal(result.ok,false);assert.equal(result.code,'PURCHASE_REQUEST_RESULT_REQUIRED');assert.match(JSON.parse(JSON.stringify(result)).error,/lập đơn hoặc chốt kết quả/);assert.equal(writes,0);
 result=await complete({id:'work-request',status:'DONE',finalizeChecklist:true});assert.equal(result.ok,false);assert.equal(finalized,0);
 state='COMPLETED';result=await complete({id:'work-request',status:'DONE'});assert.equal(result.ok,true);assert.equal(result.calendarSync,'QUEUED');assert.equal(writes,1);
 result=await complete({id:'work-request',status:'TODO'});assert.equal(result.code,'PURCHASE_REQUEST_ALREADY_CLOSED');assert.equal(writes,1);
 result=await complete({id:'work-request',status:'DONE',finalizeChecklist:true});assert.equal(result.ok,true);assert.equal(finalized,1);
 unknown=Error('private database failure');await assert.rejects(complete({id:'work-request',status:'DONE'}),error=>error===unknown);unknown=null;
 allowed=false;await assert.rejects(complete({id:'work-request',status:'DONE'}),/permission denied/);allowed=true;
 for(const input of [{id:'work-request',status:'CANCELLED'},{id:'work-request',status:'TODO',finalizeChecklist:true},{id:'',status:'DONE'},{id:'work-request',status:'DONE',title:'injected'}])await assert.rejects(complete(input));
 assert.equal(dates.workRangeEnd('2026-12-28',3),'2026-12-30');assert.equal(dates.workRangeDays('2026-12-28','2026-12-30'),3);assert.equal(dates.workRangeDays('2028-02-28','2028-03-01'),3);
 for(const [a,b] of [['2026-12-30','2026-12-28'],['2026-02-29','2026-03-01'],['2026-01-01','2027-01-01']])assert.throws(()=>dates.workRangeDays(a,b));
 assert.equal(dates.workDurationEnd('09:30','1.5'),'11:00');assert.equal(dates.workDuration('09:30','11:00'),'1.5');assert.equal(dates.workDurationEnd('','1'),'');assert.equal(dates.workDuration('09:00',''),'');
 for(const [start,hours] of [['23:30','1'],['09:00','0'],['09:00','-1'],['09:00','NaN'],['25:00','1']])assert.throws(()=>dates.workDurationEnd(start,hours));
 console.log('PASS real completion action/source guard: safe expected errors, no blocked writes, completion/finalization, authorization, strict input and unknown error propagation; date ranges, leap days, hours and midnight validation.');
})().catch(e=>{console.error(e);process.exitCode=1;});
