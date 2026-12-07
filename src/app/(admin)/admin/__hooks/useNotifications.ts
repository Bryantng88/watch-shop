"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {INBOX_CHANGED,INBOX_SUMMARY} from "@/domains/notification/shared/inbox";
export function useNotifications(){
 const [unreadCount,setUnreadCount]=useState<number|null>(null),[error,setError]=useState(false);
 const request=useRef<AbortController|null>(null);
 const refresh=useCallback(async()=>{
  request.current?.abort();const controller=new AbortController();request.current=controller;
  try{const response=await fetch("/api/admin/notifications?summary=1",{cache:"no-store",signal:controller.signal});if(!response.ok)throw Error();const data=await response.json();if(!Number.isSafeInteger(data.unreadCount)||data.unreadCount<0)throw Error();if(!controller.signal.aborted){setUnreadCount(data.unreadCount);setError(false);window.dispatchEvent(new CustomEvent(INBOX_SUMMARY,{detail:{userId:data.userId,unreadCount:data.unreadCount}}));}}
  catch{if(!controller.signal.aborted)setError(true);}
 },[]);
 useEffect(()=>{
  const visibleRefresh=()=>{if(document.visibilityState!=="hidden")void refresh();};
  const storage=(event:StorageEvent)=>{if(event.key===INBOX_CHANGED)visibleRefresh();};
  visibleRefresh();const timer=setInterval(visibleRefresh,30000);
  window.addEventListener("focus",visibleRefresh);window.addEventListener(INBOX_CHANGED,visibleRefresh);window.addEventListener("storage",storage);document.addEventListener("visibilitychange",visibleRefresh);
  return()=>{clearInterval(timer);request.current?.abort();window.removeEventListener("focus",visibleRefresh);window.removeEventListener(INBOX_CHANGED,visibleRefresh);window.removeEventListener("storage",storage);document.removeEventListener("visibilitychange",visibleRefresh);};
 },[refresh]);
 return {unreadCount,error,refresh,setUnreadCount};
}
