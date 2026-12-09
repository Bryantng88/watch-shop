/* eslint-disable @typescript-eslint/no-require-imports -- Controlled regression ports for the TI preview Server Action. */
const assert=require('node:assert/strict'),esbuild=require('esbuild'),vm=require('node:vm');
(async()=>{
 const writes=[];let status='IN_PROGRESS',denied=false;
 const ports={
  '@prisma/client':require('@prisma/client'),
  '@/server/auth/auth-user-id':{getAuthUserId:auth=>auth.user.id},
  '@/server/auth/requirePermission':{requirePermission:async()=>{if(denied)throw Error('Forbidden');return {user:{id:'staff'},permissions:['SERVICE_UPDATE']};}},
  '@/server/db/client':{prisma:{technicalIssue:{findUnique:async()=>({executionStatus:status,serviceRequestId:'sr'})}}},
  '@/domains/service/server':{updateTechnicalIssue:async input=>writes.push(['issue',input]),updateServiceMovementMeasurement:async input=>writes.push(['machine',input])},
  'next/server':{after:()=>{}},
 };
 const bundle=await esbuild.build({entryPoints:['src/domains/shared/business/business-entity-preview.actions.ts'],bundle:true,platform:'node',format:'cjs',write:false,plugins:[{name:'ports',setup(b){b.onResolve({filter:/.*/},a=>a.importer&&a.path!=='@/domains/service/shared/technical-issue-preview-machine'?{path:a.path,namespace:'port'}:undefined);b.onLoad({filter:/.*/,namespace:'port'},a=>({contents:`module.exports=globalThis.ports[${JSON.stringify(a.path)}]||{}`}));}}]});
 const loaded={exports:{}};vm.runInNewContext(bundle.outputFiles[0].text,{module:loaded,exports:loaded.exports,ports,require,console,process});
 const save=loaded.exports.updateTechnicalIssuePreviewAction;
 const base={id:'ti',summary:'Assign vendor',area:'MOVEMENT',actionMode:'VENDOR',vendorId:'vendor',expectedWorkingDays:'7',machine:{enabled:true,movementCalibre:'',before:{rate:'',amplitude:'',beatError:''},after:{rate:'',amplitude:'',beatError:''}}};
 assert.equal((await save(base)).ok,true);assert.equal(writes.length,1);assert.equal(writes[0][1].vendorId,'vendor');
 writes.length=0;
 let result=await save({...base,machine:{...base.machine,before:{rate:'0'}}});assert.equal(result.ok,false);assert.match(result.message,/mã máy/);assert.equal(writes.length,0,'validation before all writes, zero is input');
 result=await save({...base,machine:{...base.machine,movementCalibre:'NH35'}});assert.equal(result.ok,true);assert.deepEqual(writes.map(x=>x[0]),['issue','machine']);
 for(const input of [{...base,expectedWorkingDays:''},{...base,expectedWorkingDays:'-1'},{...base,expectedWorkingDays:'1.5'},{...base,vendorId:''},{...base,summary:''}]){writes.length=0;assert.equal((await save(input)).ok,false);assert.equal(writes.length,0);}
 status='DONE';writes.length=0;assert.equal((await save(base)).ok,false);assert.equal(writes.length,0);
 status='IN_PROGRESS';denied=true;await assert.rejects(save(base),/Forbidden/);assert.equal(writes.length,0);
 console.log('TI assignment without calibre, measurement-only requirement, readable validation, lifecycle and authorization checks passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
