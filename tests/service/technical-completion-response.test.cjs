const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),esbuild=require('esbuild'),vm=require('node:vm');
const {Prisma}=require('@prisma/client');
async function actionBundle(ports,client=false){
 const entries=client?`export * from './src/domains/task/client/operational-action.client';export * from './src/domains/task/shared/operational-action-response';`:`export * from './src/domains/task/actions/operational-action-response.actions';`;
 const b=await esbuild.build({stdin:{contents:entries,resolveDir:process.cwd(),loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false,plugins:[{name:'action-ports',setup(build){build.onResolve({filter:client?/operational-action-response\.actions$/:/(\/task\.actions$|^next\/navigation$|^node:crypto$)/},args=>({path:args.path,namespace:'mock'}));build.onLoad({filter:/.*/,namespace:'mock'},args=>({contents:args.path==='node:crypto'?`export const randomUUID=()=>"safe-reference";`:args.path==='next/navigation'?`export function unstable_rethrow(error){if(error?.digest==='NEXT_REDIRECT')throw error;}`:client?`export const submitOperationalActionResponse=input=>globalThis.ports.run(input);`:`export const submitOperationalBlueprintActionAction=input=>globalThis.ports.run(input);`,loader:'ts'}));}}]});
 const module={exports:{}};vm.runInNewContext(b.outputFiles[0].text,{module,exports:module.exports,ports,Error,console:{error:(...args)=>ports.logs?.push(args)}});return module.exports;
}
test('known technical validation crosses production boundary as data; private errors remain unknown',async()=>{
 const ports={logs:[],run:async()=>{throw Error('Issue chưa có chi tiết kỹ thuật. Vui lòng bắt đầu xử lý đúng luồng trước khi hoàn tất.')}};const api=await actionBundle(ports);const input={actionKey:'complete_processing',targetType:'TECHNICAL_ISSUE',targetId:'issue',taskItemId:'workspace'};
 const rejected=await api.submitOperationalActionResponse(input);assert.equal(rejected.ok,false);assert.equal(rejected.outcome,'REJECTED');assert.match(rejected.error,/chưa có chi tiết kỹ thuật/);
 ports.run=async()=>{throw Error('private postgres://password@database connection information')};const unknown=await api.submitOperationalActionResponse(input);assert.equal(unknown.outcome,'UNKNOWN');assert.equal(unknown.reference,'safe-reference');assert.ok(!JSON.stringify([unknown,ports.logs]).includes('password'));assert.match(unknown.error,/Tải lại danh sách/);
 ports.run=async()=>{throw Object.assign(Error('redirect'),{digest:'NEXT_REDIRECT'})};await assert.rejects(()=>api.submitOperationalActionResponse(input),/redirect/);
});
test('successful receipt is plain and retains delivery keys, exact money and dates',async()=>{
 const ports={run:async()=>({ok:true,result:{projectionDeliveryKey:'delivery',result:{actualCost:new Prisma.Decimal('180000'),completedAt:new Date('2026-11-19T01:00:00Z'),sequence:1n}}})};const api=await actionBundle(ports);const result=await api.submitOperationalActionResponse({actionKey:'complete_processing'});assert.equal(result.ok,true);assert.equal(result.value.result.projectionDeliveryKey,'delivery');assert.equal(result.value.result.result.actualCost,'180000');assert.equal(result.value.result.result.completedAt,'2026-11-19T01:00:00.000Z');assert.equal(result.value.result.result.sequence,'1');
});
test('client distinguishes rejected, lost response and successful delivery without replay',async()=>{
 let calls=0;const ports={run:async()=>{calls++;throw Error('An error occurred in the Server Components render.')}};const api=await actionBundle(ports,true);await assert.rejects(()=>api.submitOperationalBlueprintActionAction({}),e=>api.isUnknownOperationalAction(e)&&!e.message.includes('Server Components'));assert.equal(calls,1);
 ports.run=async()=>({ok:false,outcome:'REJECTED',error:'Chi phí đang chờ duyệt.'});await assert.rejects(()=>api.submitOperationalBlueprintActionAction({}),e=>!api.isUnknownOperationalAction(e)&&e.message==='Chi phí đang chờ duyệt.');
 ports.run=async()=>({ok:true,value:{ok:true,result:{projectionDeliveryKey:'committed'}}});assert.equal((await api.submitOperationalBlueprintActionAction({})).result.projectionDeliveryKey,'committed');
});
function completionFixture(initial={}){
 let state={issue:{id:'issue',serviceRequestId:'sr',technicalDetailCatalogId:'detail',executionStatus:'IN_PROGRESS',...initial},payments:[],events:[],calls:[]};let failPayment=false,pending=false;
 const tx={$queryRaw:async(strings,...values)=>{state.calls.push('lock');assert.match(strings.join('?'),/FOR UPDATE/);assert.equal(values[0],'issue')},technicalIssue:{findUnique:async()=>{state.calls.push('read');return state.issue},update:async({data})=>{state.calls.push('update');Object.assign(state.issue,Object.fromEntries(Object.entries(data).filter(([,value])=>value!==undefined)));return {...state.issue}}},maintenanceRecord:{findFirst:async()=>pending?{id:'pending'}:null}};
 const ports={operatingTechnicianId:async(db,id)=>id==="technician"?id:undefined,prisma:tx,cleanId:v=>String(v??'').trim()||null,cleanText:v=>String(v??'').trim()||null,decimalOrNull:v=>v===''||v==null?null:Number.isFinite(Number(v))?Number(v):null,
 withDbTransaction:async(db,fn)=>{const snapshot=structuredClone(state);try{return await fn(db)}catch(e){state=snapshot;throw e}},
 ensureTechnicalIssuePaymentEventSeed:async()=>{if(failPayment)throw Error('payment failure');state.payments.push({id:'payment',amount:state.issue.actualCost,status:'UNPAID'});return state.payments.at(-1)},syncServiceRequestStatusFromIssues:async()=>{},syncTechnicalIssueToTasks:async()=>{},recordTechnicalIssueEvent:async(db,event)=>state.events.push(event),recordBusinessEvent:async(db,event)=>state.events.push(event)};
 const source=fs.readFileSync('src/domains/service/server/issue-board/service-issue-board.service.ts','utf8');const fn=source.slice(source.indexOf('export async function completeTechnicalIssue('),source.indexOf('export async function closeTechnicalIssueNoIssue('));const code=esbuild.transformSync('const {'+Object.keys(ports).join(',')+'}=ports;\n'+fn,{loader:'ts',format:'cjs'}).code;const module={exports:{}};vm.runInNewContext(code,{module,exports:module.exports,ports,Error,Date});return {complete:module.exports.completeTechnicalIssue,state:()=>state,failPayment:()=>{failPayment=true},pending:()=>{pending=true}};
}
test('completion records 180000 once; completed/canceled and missing details never repeat mutations',async()=>{
 const f=completionFixture();await f.complete({id:'issue',actualCost:180000,createPayment:true});assert.equal(f.state().issue.executionStatus,'DONE');assert.equal(f.state().payments[0].amount,180000);assert.deepEqual(f.state().calls.slice(0,3),['lock','read','update']);const before=JSON.stringify(f.state());await assert.rejects(()=>f.complete({id:'issue',actualCost:180000,createPayment:true}),/Phiếu đã hoàn tất/);assert.equal(JSON.stringify(f.state()),before);
 for(const initial of [{executionStatus:'CANCELED'},{technicalDetailCatalogId:null}]){const x=completionFixture(initial);await assert.rejects(()=>x.complete({id:'issue',actualCost:180000}));assert.equal(x.state().payments.length,0);assert.equal(x.state().events.length,0)}
});
test('payment failure rolls back issue; pending approval blocks completion; no-payment and zero-cost paths remain valid',async()=>{
 const f=completionFixture();f.failPayment();await assert.rejects(()=>f.complete({id:'issue',actualCost:180000,createPayment:true}),/payment failure/);assert.equal(f.state().issue.executionStatus,'IN_PROGRESS');assert.equal(f.state().payments.length,0);
 const waiting=completionFixture();waiting.pending();await assert.rejects(()=>waiting.complete({id:'issue',actualCost:180000}),/Chi phí đang chờ duyệt/);assert.equal(waiting.state().issue.executionStatus,'IN_PROGRESS');
 const zero=completionFixture();await zero.complete({id:'issue',actualCost:0,createPayment:false});assert.equal(zero.state().issue.actualCost,0);assert.equal(zero.state().payments.length,0);
});
test('production React Flight masks thrown business errors but preserves the safe response',()=>{
 const {execFileSync}=require('node:child_process');
 const script=`const {renderToReadableStream}=require('next/dist/compiled/react-server-dom-webpack/server.node');(async()=>{let output=[];for(const [name,model] of [['thrown',Promise.reject(new Error('Chi phí đang chờ duyệt.'))],['receipt',{ok:false,outcome:'REJECTED',error:'Chi phí đang chờ duyệt.'}]]){let errors=0;const stream=await renderToReadableStream(model,{}, {onError(){errors++;return 'digest'}});const data=await new Response(stream).text();output.push({name,errors,visible:data.includes('Chi phí đang chờ duyệt.')})}console.log(JSON.stringify(output))})();`;
 const result=JSON.parse(execFileSync(process.execPath,['--conditions=react-server','-e',script],{encoding:'utf8',env:{...process.env,NODE_ENV:'production'}}));assert.equal(result[0].errors,1);assert.equal(result[0].visible,false);assert.equal(result[1].errors,0);assert.equal(result[1].visible,true);
});

test('internal completion records the technical operator and preserves owner for admin/vendor review',async()=>{
 const own=completionFixture({actionMode:'INTERNAL',technicianId:'previous'});
 await own.complete({id:'issue',actorId:'technician',actualCost:0,createPayment:false});
 assert.equal(own.state().issue.technicianId,'technician');
 for(const actionMode of ['INTERNAL','VENDOR']){
  const other=completionFixture({actionMode,technicianId:'assigned'});
  await other.complete({id:'issue',actorId:'admin',actualCost:0,createPayment:false});
  const write=other.state().issue.technicianId;
  assert.equal(write,'assigned','admin/vendor review preserves the stored assignment');
 }
});
