"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {INBOX_CHANGED,INBOX_SUMMARY} from "@/domains/notification/shared/inbox";
import {NOTIFICATION_REFRESH_MS,subscribeNotificationPush} from "@/domains/notification/ui/push-refresh";
export function useNotifications(){
 const [unreadCount,setUnreadCount]=useState<number|null>(null),[error,setError]=useState(false);
 const request=useRef<AbortController|null>(null),pending=useRef(false),again=useRef(false),mounted=useRef(false);
 const refresh=useCallback(async():Promise<void>=>{
  if(pending.current){again.current=true;return;}
  pending.current=true;const controller=new AbortController();request.current=controller;
  try{const response=await fetch("/api/admin/notifications?summary=1",{cache:"no-store",signal:controller.signal});if(!response.ok)throw Error();const data=await response.json();if(!Number.isSafeInteger(data.unreadCount)||data.unreadCount<0)throw Error();if(!controller.signal.aborted){setUnreadCount(data.unreadCount);setError(false);window.dispatchEvent(new CustomEvent(INBOX_SUMMARY,{detail:{userId:data.userId,unreadCount:data.unreadCount}}));}}
  catch{if(!controller.signal.aborted)setError(true);}
  finally{pending.current=false;if(again.current&&mounted.current){again.current=false;void refresh();}}
 },[]);
 useEffect(()=>{
  mounted.current=true;again.current=false;
  const visibleRefresh=()=>{if(document.visibilityState!=="hidden")void refresh();};
  const storage=(event:StorageEvent)=>{if(event.key===INBOX_CHANGED)visibleRefresh();};
  visibleRefresh();const timer=setInterval(visibleRefresh,NOTIFICATION_REFRESH_MS);const unsubscribePush=subscribeNotificationPush(visibleRefresh);
  window.addEventListener("focus",visibleRefresh);window.addEventListener(INBOX_CHANGED,visibleRefresh);window.addEventListener("storage",storage);document.addEventListener("visibilitychange",visibleRefresh);
  return()=>{mounted.current=false;again.current=false;unsubscribePush();clearInterval(timer);request.current?.abort();window.removeEventListener("focus",visibleRefresh);window.removeEventListener(INBOX_CHANGED,visibleRefresh);window.removeEventListener("storage",storage);document.removeEventListener("visibilitychange",visibleRefresh);};
 },[refresh]);
 return {unreadCount,error,refresh,setUnreadCount};
}
