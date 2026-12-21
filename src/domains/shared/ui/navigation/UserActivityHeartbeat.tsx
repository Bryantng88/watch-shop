"use client";
import {useEffect} from "react";
/** Observe actual foreground visits/interactions; background timers never mark activity. */
export function UserActivityHeartbeat() {
  useEffect(()=>{
    let nextAttempt=0,request:AbortController|undefined,disposed=false;
    const activity=()=>{
      if(disposed||document.visibilityState!=="visible"||request||Date.now()<nextAttempt)return;
      nextAttempt=Date.now()+60000;
      const controller=new AbortController();request=controller;
      const timeout=setTimeout(()=>controller.abort(),10000);
      void fetch("/api/admin/presence",{method:"POST",credentials:"same-origin",cache:"no-store",signal:controller.signal})
        .then(response=>{if(!response.ok)throw new Error("ACTIVITY_UNAVAILABLE");})
        .catch(()=>{nextAttempt=Date.now()+10000;})
        .finally(()=>{clearTimeout(timeout);request=undefined;});
    };
    activity();
    window.addEventListener("focus",activity);
    document.addEventListener("visibilitychange",activity);
    document.addEventListener("pointerdown",activity,{passive:true});
    document.addEventListener("keydown",activity);
    document.addEventListener("wheel",activity,{passive:true});
    return()=>{disposed=true;request?.abort();window.removeEventListener("focus",activity);document.removeEventListener("visibilitychange",activity);document.removeEventListener("pointerdown",activity);document.removeEventListener("keydown",activity);document.removeEventListener("wheel",activity);};
  },[]);
  return null;
}
