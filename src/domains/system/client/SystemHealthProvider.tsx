"use client";
import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from "react";
const Context=createContext<{activeCount:number;refresh:()=>Promise<void>;sync:(count:number)=>void}>({activeCount:0,refresh:async()=>{},sync:()=>{}});
export function SystemHealthProvider({userId,allowed,children}:{userId:string;allowed:boolean;children:ReactNode}){
 const [activeCount,setCount]=useState(0),request=useRef<AbortController|null>(null);
 const refresh=useCallback(async()=>{if(!allowed)return;request.current?.abort();const controller=new AbortController();request.current=controller;try{const response=await fetch("/api/admin/system/health?summary=1",{credentials:"same-origin",cache:"no-store",signal:controller.signal});if(!response.ok)return;const value=await response.json();if(!controller.signal.aborted&&value.userId===userId&&Number.isSafeInteger(value.activeCount)&&value.activeCount>=0)setCount(value.activeCount);}catch{/* Keep the last confirmed count during a transient failure. */}},[allowed,userId]);
 useEffect(()=>{if(!allowed)return;void refresh();const visible=()=>{if(document.visibilityState==="visible")void refresh();};const timer=setInterval(visible,60_000);window.addEventListener("focus",visible);document.addEventListener("visibilitychange",visible);return()=>{request.current?.abort();clearInterval(timer);window.removeEventListener("focus",visible);document.removeEventListener("visibilitychange",visible);};},[allowed,refresh]);
 const sync=useCallback((count:number)=>{if(allowed&&Number.isSafeInteger(count)&&count>=0){request.current?.abort();setCount(count);}},[allowed]);
 return <Context.Provider value={{activeCount:allowed?activeCount:0,refresh,sync}}>{children}</Context.Provider>;
}
export const useSystemHealth=()=>useContext(Context);
