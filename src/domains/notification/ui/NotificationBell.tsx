"use client";
import {useCallback,useEffect,useId,useRef,useState} from "react";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {Bell,X,RefreshCw,ChevronRight} from "lucide-react";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {AdminAnchoredPopover} from "@/domains/shared/ui/admin-design-contract/AdminAnchoredPopover";
import {readUiResponse,uiFeedbackMessage} from "@/domains/shared/feedback/read-ui-response";
import {INBOX_CHANGED,INBOX_SUMMARY,parseInboxPage,type InboxPage} from "../shared/inbox";

const date=(value:string)=>new Intl.DateTimeFormat("vi-VN",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23",timeZone:"Asia/Ho_Chi_Minh"}).format(new Date(value));
export function NotificationBell({userId,unreadCount,summaryError=false,onUnreadCount,className}:{userId?:string;unreadCount:number|null;summaryError?:boolean;onUnreadCount:(value:number)=>void;className?:string}) {
 const trigger=useRef<HTMLButtonElement>(null),id=useId(),pathname=usePathname();
 const [open,setOpen]=useState(false),[page,setPage]=useState<InboxPage|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState(""),[version,setVersion]=useState(0);
 const pageRef=useRef(page);pageRef.current=page;
 const close=useCallback((restoreFocus=false)=>{setOpen(false);if(restoreFocus)trigger.current?.focus();},[]);
 useEffect(()=>{close();},[pathname,userId,close]);
 useEffect(()=>{
  if(!open||!userId)return;
  const controller=new AbortController();setLoading(true);setError("");setPage(null);
  void fetch("/api/admin/notifications?take=10&order=created",{cache:"no-store",signal:controller.signal})
   .then(response=>readUiResponse(response,"Chưa tải được thông báo."))
   .then(value=>{if(!controller.signal.aborted){const result=parseInboxPage(value);setPage({...result,items:result.items.slice(0,10)});onUnreadCount(result.unreadCount);}})
   .catch(failure=>{if(!controller.signal.aborted)setError(uiFeedbackMessage(failure,"Chưa tải được thông báo. Vui lòng thử lại."));})
   .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return()=>controller.abort();
 },[open,userId,version,onUnreadCount]);
 useEffect(()=>{
  if(!open)return;
  const changed=(event:Event)=>{if((event as CustomEvent).detail?.userId===userId)setVersion(v=>v+1);};
  const summary=(event:Event)=>{const d=(event as CustomEvent).detail;if(d?.userId===userId&&pageRef.current&&d.unreadCount!==pageRef.current.unreadCount)setVersion(v=>v+1);};
  const storage=(event:StorageEvent)=>{if(event.key===INBOX_CHANGED&&event.newValue){try{if(JSON.parse(event.newValue).userId===userId)setVersion(v=>v+1);}catch{/* Ignore unrelated/invalid cross-tab data. */}}};
  window.addEventListener(INBOX_CHANGED,changed);window.addEventListener(INBOX_SUMMARY,summary);window.addEventListener("storage",storage);
  return()=>{window.removeEventListener(INBOX_CHANGED,changed);window.removeEventListener(INBOX_SUMMARY,summary);window.removeEventListener("storage",storage);};
 },[open,userId]);
 return <>
  <AdminButton ref={trigger} iconOnly variant="contextual" density="compact" type="button" aria-haspopup="dialog" aria-expanded={open} aria-controls={open?id:undefined}
   aria-label={summaryError?"Thông báo · Chưa cập nhật được số chưa đọc":unreadCount===null?"Thông báo · Đang tải số chưa đọc":`Thông báo · ${unreadCount} chưa đọc`}
   title="Xem nhanh thông báo" disabled={!userId} onClick={()=>setOpen(value=>!value)} className={`relative h-9 w-9 ${className||""}`}>
   <Bell size={16}/>{unreadCount!==null&&unreadCount>0&&<span aria-hidden="true" className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-red-500 px-1 text-center text-[10px] font-semibold leading-[18px] text-white">{unreadCount>99?"99+":unreadCount}</span>}
  </AdminButton>
  {open&&trigger.current&&<AdminAnchoredPopover anchor={trigger.current} id={id} label="Thông báo gần nhất" onClose={close}>
   <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-3 py-2"><div><h2 className="text-sm font-semibold">Thông báo</h2><p className="text-xs text-slate-500">10 thông báo gần nhất</p></div><AdminButton iconOnly variant="quiet" density="compact" aria-label="Đóng thông báo nhanh" onClick={()=>close(true)}><X size={16}/></AdminButton></header>
   <div className="min-h-0 overflow-y-auto" style={{maxHeight:440}} aria-busy={loading}>
    {loading&&<p role="status" className="p-4 text-sm text-slate-500">Đang tải thông báo…</p>}
    {error&&<div role="alert" className="p-4 text-sm text-slate-600">{error}<AdminButton variant="quiet" density="compact" onClick={()=>setVersion(v=>v+1)}><RefreshCw size={14}/>Thử lại</AdminButton></div>}
    {!loading&&!error&&page?.items.length===0&&<p className="p-4 text-sm text-slate-500">Chưa có thông báo.</p>}
    {!loading&&!error&&page&&page.items.length>0&&<ul className="divide-y divide-slate-100">{page.items.map(item=><li key={item.id}>
     <Link href={`/admin/notifications?id=${encodeURIComponent(item.id)}`} onClick={()=>close()} aria-label={`Xem chi tiết: ${item.title}${item.isRead?"":" · Chưa đọc"}`} className={`flex min-h-11 gap-2 px-3 py-3 text-sm outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${item.isRead?"":"bg-blue-50/50"}`}>
      <span aria-hidden="true" className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${item.isRead?"bg-transparent":"bg-blue-600"}`}/><span className="min-w-0 flex-1"><span className={`block break-words leading-5 ${item.isRead?"text-slate-700":"font-semibold text-slate-950"}`}>{item.title}</span><span className="mt-0.5 line-clamp-2 break-words text-xs leading-4 text-slate-500">{item.message}</span><span className="mt-1 block text-xs text-slate-500">{item.group} · <time dateTime={item.createdAt}>{date(item.createdAt)}</time></span></span><ChevronRight aria-hidden="true" size={14} className="mt-1 shrink-0 text-slate-400"/>
     </Link>
    </li>)}</ul>}
   </div>
   <footer className="border-t border-slate-100 px-3 py-2"><Link href="/admin/notifications" onClick={()=>close()} className="inline-flex min-h-8 items-center text-sm font-semibold text-blue-700 underline-offset-4 hover:underline focus-visible:underline">Xem tất cả thông báo</Link></footer>
  </AdminAnchoredPopover>}
 </>;
}
