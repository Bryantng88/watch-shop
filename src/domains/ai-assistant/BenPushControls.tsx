"use client";

import {AdminPanel} from "@/domains/shared/ui/admin-design-contract/AdminPanel";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Bell, BellRing, Loader2, X } from "lucide-react";
import styles from "./BenPushControls.module.css";

const api = "/api/admin/customer-assistant";
type PushState = "checking" | "off" | "on" | "reconnect" | "blocked" | "unconfigured" | "unsupported" | "install" | "worker" | "error";
const labels:Record<PushState,string> = {
  checking:"Đang kiểm tra…",off:"Chưa bật",on:"Đã bật trên thiết bị này",reconnect:"Cần kết nối lại",blocked:"Trình duyệt đang chặn",unconfigured:"Chưa sẵn sàng",unsupported:"Thiết bị chưa hỗ trợ",install:"Cài Ben trước",worker:"Đang chuẩn bị",error:"Chưa kiểm tra được",
};
const descriptions:Partial<Record<PushState,string>> = {
  off:"Thiết bị này chưa đăng ký nhận tin. Bấm Bật thông báo để kết nối; quyền trong cài đặt điện thoại thôi chưa đủ.",
  reconnect:"Thiết bị đã cho phép thông báo nhưng chưa kết nối với tài khoản hiện tại. Bấm Kết nối lại để tiếp tục nhận tin.",
  blocked:"Cho phép thông báo cho trang Ben trong cài đặt trình duyệt, rồi kiểm tra lại.",
  unconfigured:"Thông báo chưa được bật trên hệ thống. Cần quản trị viên cấu hình.",
  unsupported:"Trình duyệt này chưa hỗ trợ thông báo cho Ben. Thử mở bằng Chrome hoặc Safari mới nhất qua HTTPS.",
  install:"Trên iPhone/iPad: mở bằng Safari → Chia sẻ → Thêm vào Màn hình chính, rồi mở Ben từ icon.",
  worker:"Ben chưa chuẩn bị xong thông báo. Chờ một chút rồi kiểm tra lại.",
  error:"Kiểm tra kết nối hoặc tải lại Ben, rồi thử lại.",
};
async function updateSubscription(body: unknown, signal?:AbortSignal) {
  const response = await fetch(api, {method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body),cache:"no-store",signal});
  if (!response.ok) throw new Error("Ben chưa lưu được cài đặt thông báo.");
  return response.json();
}
export default function BenPushControls({label="Thông báo Ben",menuItem=false}:{label?:string;menuItem?:boolean}={}) {
  const [open,setOpen]=useState(false),[state,setState]=useState<PushState>("checking");
  const [key,setKey]=useState<string>(),[subscription,setSubscription]=useState<PushSubscription|null>(null);
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState("");
  const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null);
  const registration=useRef<ServiceWorkerRegistration|null>(null),request=useRef<AbortController|null>(null),revision=useRef(0);
  const changing=useRef(false);
  const id=useId();
  const check=useCallback(async()=>{
    if(changing.current)return;
    const current=++revision.current;
    request.current?.abort();
    setState("checking");setNotice("");
    const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
    const installed=window.matchMedia("(display-mode: standalone)").matches||Boolean((navigator as Navigator&{standalone?:boolean}).standalone);
    if(ios&&!installed){setState("install");return;}
    if(!window.isSecureContext||!("PushManager" in window)||!("Notification" in window)||!("serviceWorker" in navigator)){setState("unsupported");return;}
    const controller=new AbortController();request.current=controller;
    const timer=window.setTimeout(()=>controller.abort(),8000);
    try{
      const response=await fetch(api+"?push=1",{cache:"no-store",signal:controller.signal});
      if(!response.ok)throw Error("status");
      const data=await response.json();
      if(current!==revision.current)return;
      if(data.publicKey===null){setKey(undefined);setState("unconfigured");return;}
      if(typeof data.publicKey!=="string"||!data.publicKey)throw Error("key");
      setKey(data.publicKey);
      const worker=await navigator.serviceWorker.getRegistration("/admin/ben");
      if(current!==revision.current)return;
      registration.current=worker??null;
      if(!worker?.active || worker.active.scriptURL!==new URL("/ben-sw.js",window.location.origin).href){setState("worker");return;}
      if(Notification.permission==="denied"){setState("blocked");return;}
      if(Notification.permission!=="granted"){setSubscription(null);setState("off");return;}
      const existing=await worker.pushManager.getSubscription();
      if(current!==revision.current)return;
      if(existing){
        const result=await updateSubscription({action:"push-status",endpoint:existing.endpoint},controller.signal);
        if(current!==revision.current)return;
        setSubscription(result.enabled?existing:null);setState(result.enabled?"on":"reconnect");
      }else{setSubscription(null);setState("off");}
    }catch{if(current===revision.current)setState("error");}
    finally{window.clearTimeout(timer);}
  },[]);
  const cancelPending=useCallback(()=>{revision.current++;request.current?.abort();},[]);
  useEffect(()=>{
    void check();
    const refresh=()=>{if(document.visibilityState==="visible"&&navigator.onLine!==false)void check();};
    if("serviceWorker" in navigator)navigator.serviceWorker.addEventListener("controllerchange",refresh);
    window.addEventListener("focus",refresh);window.addEventListener("online",refresh);document.addEventListener("visibilitychange",refresh);
    return()=>{cancelPending();if("serviceWorker" in navigator)navigator.serviceWorker.removeEventListener("controllerchange",refresh);window.removeEventListener("focus",refresh);window.removeEventListener("online",refresh);document.removeEventListener("visibilitychange",refresh);};
  },[check,cancelPending]);
  useEffect(()=>{
    if(!open||menuItem)return;
    panel.current?.focus();
    const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false);};
    const escape=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();setOpen(false);trigger.current?.focus();}};
    document.addEventListener("pointerdown",outside);
    document.addEventListener("keydown",escape,true);
    return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape,true);};
  },[open,menuItem]);
  function close(){setOpen(false);if(!menuItem)trigger.current?.focus();}
  async function toggle(){
    if(changing.current)return;
    cancelPending();changing.current=true;
    setBusy(true);setNotice("");
    let stage: "permission" | "device" | "server" = "permission";
    try{
      if(subscription){await updateSubscription({action:"unsubscribe-push",endpoint:subscription.endpoint});await subscription.unsubscribe();setSubscription(null);setState("off");return;}
      if(!key||!registration.current?.active){setState("worker");return;}
      // Keep the browser permission request in the direct user-click call stack.
      if(Notification.permission!=="granted"&&await Notification.requestPermission()!=="granted"){setState(Notification.permission==="denied"?"blocked":"off");setNotice("Chưa cấp quyền thông báo.");return;}
      stage="device";
      const existing=await registration.current.pushManager.getSubscription();
      const next=existing??await registration.current.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
      const {endpoint,keys}=next.toJSON();
      stage="server";
      await updateSubscription({action:"subscribe-push",subscription:{endpoint,keys}});
      setSubscription(next);setState("on");
    }catch{setNotice(stage==="device"?"Trình duyệt chưa tạo được đăng ký nhận tin trên thiết bị. Thử lại bằng Chrome và kiểm tra kết nối.":stage==="server"?"Thiết bị đã tạo đăng ký nhưng hệ thống chưa lưu được. Bấm Bật thông báo để thử lưu lại.":"Chưa đổi được quyền thông báo. Kiểm tra kết nối rồi thử lại.");}
    finally{changing.current=false;setBusy(false);}
  }
  const content=<>
      <p role="status" className={styles.status}>{labels[state]}</p>
      {descriptions[state]&&<p className={styles.description}>{descriptions[state]}</p>}
      <div className={styles.actions}>
        {(state==="off"||state==="on"||state==="reconnect")&&<AdminButton variant="quiet" density="compact" type="button" disabled={busy} onClick={()=>void toggle()} className={styles.toggle}>{busy&&<Loader2 size={12} className="animate-spin"/>}<span>{subscription?"Tắt thông báo":state==="reconnect"?"Kết nối lại thông báo":"Bật thông báo"}</span><span aria-hidden="true" className={styles.switch} data-on={Boolean(subscription)}/></AdminButton>}
        {state==="on"&&<AdminButton variant="quiet" density="compact" type="button" disabled={busy} onClick={async()=>{setBusy(true);setNotice("");try{await updateSubscription({action:"test-push"});setNotice("Đã gửi yêu cầu thử. Kiểm tra thông báo trên thiết bị nhé.");}catch{setNotice("Chưa gửi được thông báo thử.");}finally{setBusy(false);}}} className="min-h-9 rounded-lg px-2 text-xs text-blue-700 disabled:opacity-50">Gửi thử</AdminButton>}
        {!["checking","unsupported","install","on","off","reconnect"].includes(state)&&<AdminButton variant="secondary" density="compact" type="button" disabled={busy} onClick={()=>void check()} className="min-h-9 text-xs text-slate-500 disabled:opacity-50">Kiểm tra lại</AdminButton>}
      </div>
      <AdminButton variant="quiet" density="compact" type="button" onClick={()=>{if(matchMedia("(display-mode: standalone)").matches||Boolean((navigator as Navigator&{standalone?:boolean}).standalone)){setNotice("Ứng dụng đã được cài trên thiết bị này.");return;}close();window.dispatchEvent(new Event("ben-open-install"));}}>Cài ứng dụng trên thiết bị</AdminButton>
      {notice&&<p role="status" className={styles.description}>{notice}</p>}
  </>;
  return <div ref={root} className={styles.root}>
    <AdminButton iconOnly={!menuItem} variant="quiet" ref={trigger} type="button" aria-label={label} title={label} aria-haspopup="dialog" aria-expanded={open} aria-controls={menuItem?undefined:id} onClick={()=>{setOpen(v=>!v);if(!open)void check();}} className={menuItem?styles.menuTrigger:styles.trigger}>
      {state==="on"?<BellRing size={19}/>:<Bell size={19}/>}
      {menuItem?<span>{label}</span>:<span aria-hidden="true" className={styles.dot} data-state={state}/>}
    </AdminButton>
    {open&&menuItem&&<AdminPanel title="Thông báo" onClose={close} closeLabel="Đóng cài đặt thông báo">{content}</AdminPanel>}
    {open&&!menuItem&&<div ref={panel} tabIndex={-1} id={id} role="dialog" aria-label="Cài đặt thông báo Ben" onKeyDown={e=>{if(e.key==="Escape"){e.stopPropagation();close();}}} className={styles.panel}>
      <div className={styles.heading}><h3 className={styles.title}>Thông báo</h3><AdminButton iconOnly variant="quiet" type="button" aria-label="Đóng cài đặt thông báo" onClick={close} className="rounded p-1 text-slate-400 hover:bg-slate-50"><X size={15}/></AdminButton></div>
      {content}
    </div>}
  </div>;
}

