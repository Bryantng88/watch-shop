"use client";
import {useEffect} from "react";
/** Keep foreground presence fresh through the same authenticated path as working chat requests. */
export function UserActivityHeartbeat() {
  useEffect(()=>{
    let nextAttempt=0,request:AbortController|undefined,disposed=false;
    const activity=()=>{
      if(disposed||document.visibilityState!=="visible"||!document.hasFocus()||request||Date.now()<nextAttempt)return;
      nextAttempt=Date.now()+30000;
      const controller=new AbortController();request=controller;
      const timeout=setTimeout(()=>controller.abort(),10000);
      void fetch("/api/admin/internal-chat",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"presence"}),signal:controller.signal})
        .then(response=>{if(!response.ok)throw new Error("ACTIVITY_UNAVAILABLE");})
        .catch(()=>{nextAttempt=Date.now()+10000;})
        .finally(()=>{clearTimeout(timeout);request=undefined;});
    };
    activity();
    // Timers in hidden/unfocused windows never write presence or mark messages as read.
    const timer=window.setInterval(activity,30000);
    window.addEventListener("focus",activity);
    document.addEventListener("visibilitychange",activity);
    document.addEventListener("pointerdown",activity,{passive:true});
    document.addEventListener("keydown",activity);
    document.addEventListener("wheel",activity,{passive:true});
    return()=>{disposed=true;clearInterval(timer);request?.abort();window.removeEventListener("focus",activity);document.removeEventListener("visibilitychange",activity);document.removeEventListener("pointerdown",activity);document.removeEventListener("keydown",activity);document.removeEventListener("wheel",activity);};
  },[]);
  return null;
}
