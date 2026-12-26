import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {acknowledgeMonitorSamples} from './storefront-monitor.mjs';
import {PUSH_POLL_MS,MAINTENANCE_INTERVAL_MS} from './cadence.mjs';

test('actual worker polls push every three seconds while maintenance retains its cadence',async()=>{
  let now=0;const requests=[],signals={};
  const source=readFileSync(new URL('./worker.mjs',import.meta.url),'utf8').replace(/^import .*$/gm,'');
  const context=vm.createContext({PUSH_POLL_MS,MAINTENANCE_INTERVAL_MS,AbortSignal,console,acknowledgeMonitorSamples,
    Date:class extends Date{static now(){return now;}},
    process:{env:{INTERNAL_JOB_SECRET:'synthetic',WORK_PUSH_APP_URL:'https://fixture.invalid'},on:(event,handler)=>{signals[event]=handler;}},
    setTimeout:async milliseconds=>{now+=milliseconds;},
    fetch:async(_url,init)=>{requests.push({at:now,body:JSON.parse(init.body)});if(requests.length===7)signals.SIGTERM();return {ok:true,json:async()=>({monitorAccepted:true})};},
  });
  await vm.runInContext('(async()=>{'+source+'})()',context);
  assert.deepEqual(requests.map(r=>r.at),[0,3000,6000,9000,12000,15000,18000]);
  assert.deepEqual(requests.filter(r=>!r.body.fastOnly).map(r=>r.at),[0,15000]);
  assert.equal(requests.filter(r=>r.body.fastOnly).length,5);
});
