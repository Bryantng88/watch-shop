import assert from "node:assert/strict";
import test from "node:test";
import {subscribeNotificationPush} from "./push-refresh";

test("push invalidates visible UI immediately, ignores unrelated messages and cleans up",()=>{
  const priorNavigator=Object.getOwnPropertyDescriptor(globalThis,"navigator");
  const priorDocument=Object.getOwnPropertyDescriptor(globalThis,"document");
  const events=new EventTarget();const state={visibilityState:"visible"};
  Object.defineProperty(globalThis,"navigator",{configurable:true,value:{serviceWorker:events}});
  Object.defineProperty(globalThis,"document",{configurable:true,value:state});
  try{
    const received:string[]=[];const stop=subscribeNotificationPush(kind=>received.push(kind));
    const emit=(type:string)=>events.dispatchEvent(new MessageEvent("message",{data:{type,kind:"INTERNAL_CHAT",unreadCount:999}}));
    emit("unrelated");assert.equal(received.length,0);
    emit("BEN_NOTIFICATION_RECEIVED");assert.deepEqual(received,["INTERNAL_CHAT"]);
    state.visibilityState="hidden";emit("BEN_NOTIFICATION_RECEIVED");assert.equal(received.length,1);
    state.visibilityState="visible";stop();emit("BEN_NOTIFICATION_RECEIVED");assert.equal(received.length,1);
  }finally{
    if(priorNavigator)Object.defineProperty(globalThis,"navigator",priorNavigator);else Reflect.deleteProperty(globalThis,"navigator");
    if(priorDocument)Object.defineProperty(globalThis,"document",priorDocument);else Reflect.deleteProperty(globalThis,"document");
  }
});
