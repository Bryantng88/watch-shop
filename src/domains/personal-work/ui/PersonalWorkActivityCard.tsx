"use client";
import {useCallback,useEffect,useId,useRef,useState,type ReactNode} from "react";
import {RefreshCw} from "lucide-react";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {AdminAnchoredPopover} from "@/domains/shared/ui/admin-design-contract/AdminAnchoredPopover";
import {personalWorkUpdateReceiptsAction} from "../actions/personal-work.actions";
import type {WorkUpdateViewer} from "../shared/update-views";
const moment=(value:string)=>new Intl.DateTimeFormat("vi-VN",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23",timeZone:"Asia/Ho_Chi_Minh"}).format(new Date(value));
export function PersonalWorkActivityCard({workId,activityId,className,children,metadata,inlineDetails=false}:{workId:string;activityId:string;className?:string;children:ReactNode;metadata?:ReactNode;inlineDetails?:boolean}){
 const content=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),id=useId();
 const [viewers,setViewers]=useState<WorkUpdateViewer[]|null>(null),[error,setError]=useState(false),[open,setOpen]=useState(false),[retry,setRetry]=useState(0);
 const close=useCallback((restore=false)=>{setOpen(false);if(restore)trigger.current?.focus();},[]);
 useEffect(()=>{
  const node=content.current;if(!node)return;let active=true,intersects=false,busy=false,marked=false;
  let timer:ReturnType<typeof setTimeout>|undefined;
  const visible=()=>intersects&&document.visibilityState==="visible"&&document.hasFocus();
  const load=async(markViewed=false)=>{if(!active||!visible())return;if(busy){if(markViewed)timer=setTimeout(()=>void load(true),200);return;}busy=true;try{const result=await personalWorkUpdateReceiptsAction({taskItemId:workId,activityIds:[activityId],markViewed});if(active){setViewers(result[0]?.viewers||[]);setError(false);if(markViewed)marked=true;}}catch{if(active)setError(true);}finally{busy=false;}};
  const update=()=>{if(timer)clearTimeout(timer);if(!visible())return;void load();if(!marked)timer=setTimeout(()=>{if(visible())void load(true);},800);};
  const observer=new IntersectionObserver(entries=>{const entry=entries[0];intersects=entry.isIntersecting&&entry.intersectionRect.height>=Math.min(24,entry.boundingClientRect.height);update();},{threshold:[0,0.1,0.5,1]});observer.observe(node);
  const poll=setInterval(()=>{if(visible()){void load();if(!marked)update();}},15000);
  document.addEventListener("visibilitychange",update);window.addEventListener("focus",update);window.addEventListener("blur",update);
  return()=>{active=false;observer.disconnect();clearInterval(poll);if(timer)clearTimeout(timer);document.removeEventListener("visibilitychange",update);window.removeEventListener("focus",update);window.removeEventListener("blur",update);};
 },[workId,activityId,retry]);
 const seen=viewers?.filter(user=>user.viewedAt).length||0;
 return <article className={className}><div ref={content}>{children}</div>
  <div data-update-footer className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">{metadata&&<div data-update-metadata className="min-w-0">{metadata}</div>}<div data-update-viewers className="ml-auto max-w-full text-right">
  {error?<p role="status" className="text-xs text-slate-500">Chưa tải được trạng thái xem.<AdminButton variant="quiet" density="compact" iconOnly aria-label="Thử lại trạng thái xem cập nhật" onClick={()=>setRetry(v=>v+1)}><RefreshCw size={12}/></AdminButton></p>:viewers&&viewers.length>0?<AdminButton ref={trigger} type="button" variant="contextual" density="compact" aria-haspopup={inlineDetails?undefined:"dialog"} aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>setOpen(v=>!v)} className="inline-flex max-w-full items-center justify-end text-right text-xs leading-4 text-slate-500 underline-offset-2 hover:underline focus-visible:underline">{viewers.length===1?`${viewers[0].name} · ${viewers[0].viewedAt?"Đã xem":"Chưa ghi nhận đã xem"}`:`Đã xem ${seen}/${viewers.length}`}</AdminButton>:null}
  </div></div>
  {open&&inlineDetails&&<div id={id} role="group" aria-label="Người xem cập nhật" className="mt-2 space-y-2 text-xs text-slate-500">{viewers?.map(user=><p key={user.id}>{user.name} · {user.viewedAt?`Đã xem ${moment(user.viewedAt)}`:"Chưa ghi nhận đã xem"}</p>)}</div>}
  {open&&!inlineDetails&&trigger.current&&<AdminAnchoredPopover anchor={trigger.current} id={id} label="Người xem cập nhật" onClose={close} width={320}><div className="max-h-64 overflow-y-auto p-3"><p className="mb-2 text-sm font-semibold">Người xem cập nhật này</p><ul className="space-y-2">{viewers?.map(user=><li key={user.id} className="flex items-start justify-between gap-3 text-xs"><span className="font-medium">{user.name}</span><span className="text-right text-slate-500">{user.viewedAt?`Đã xem · ${moment(user.viewedAt)}`:"Chưa ghi nhận đã xem"}</span></li>)}</ul><p className="mt-3 text-xs text-slate-400">Ghi nhận khi nội dung hiện trên màn hình đang sử dụng; không đồng nghĩa đã đọc hết. Không suy đoán lượt xem trước khi có cơ chế này.</p></div></AdminAnchoredPopover>}
 </article>;
}
