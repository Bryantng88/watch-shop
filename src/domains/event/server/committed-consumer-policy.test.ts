import assert from "node:assert/strict";
import {test} from "node:test";
import {dispatchCommittedConsumers} from "./committed-consumer-policy";
test("missing scheduler and explicit worker never invoke consumers",async()=>{
 let calls=0;const drain=async()=>{calls++;throw Error("must not run")};
 await dispatchCommittedConsumers({},drain);await dispatchCommittedConsumers({consumerMode:"worker"},drain);assert.equal(calls,0);
});
test("request returns without awaiting scheduled consumers",async()=>{
 let scheduled:(()=>Promise<void>)|undefined;let finished=false;
 await dispatchCommittedConsumers({deferConsumers:work=>{scheduled=work}},async()=>{finished=true});
 assert.equal(finished,false);await scheduled!();assert.equal(finished,true);
});
test("scheduler failure preserves a committed outcome; CLI inline awaits and propagates failure",async()=>{
 let called=false;const original=console.error;console.error=()=>{};
 try{await dispatchCommittedConsumers({deferConsumers:()=>{throw Error("runtime gone")}},async()=>{called=true});}finally{console.error=original;}
 assert.equal(called,false);
 await assert.rejects(dispatchCommittedConsumers({consumerMode:"inline"},async()=>{throw Error("CLI failure")}),/CLI failure/);
});
