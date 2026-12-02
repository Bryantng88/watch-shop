"use client";
import {useCallback,useEffect,useId,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {CheckCheck,RefreshCw,ArrowUpRight,Mail,MailOpen} from "lucide-react";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {AdminWorkspaceViewNavigation} from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceNavigation";
import {ADMIN_SPLIT_WORKSPACE as split,ADMIN_SPLIT_WORKSPACE_STYLE,useAdminSplitWorkspace} from "@/domains/shared/ui/admin-design-contract/AdminSplitWorkspace";
import {ADMIN_SPLIT_RESIZE as resize,useAdminSplitResize} from "@/domains/shared/ui/admin-design-contract/AdminSplitResize";
import {AdminManagementPage,AdminManagementSection,ADMIN_MANAGEMENT as s} from "@/domains/shared/ui/admin-design-contract/AdminManagement";
import {AdminContentDialog} from "@/domains/shared/ui/admin-design-contract/AdminContentDialog";
import {readUiResponse,uiFeedbackMessage} from "@/domains/shared/feedback/read-ui-response";
import {INBOX_GROUPS,INBOX_SUMMARY,INBOX_CHANGED,parseInboxPage,parseInboxItem,type InboxItem,type InboxPage} from "../shared/inbox";
import {inboxChanged,writeRead} from "./inbox-client";

import {INBOX_KINDS,INBOX_SEVERITIES} from "../shared/inbox-classification";

function dateLabel(value:string){return new Intl.DateTimeFormat("vi-VN",{dateStyle:"short",timeStyle:"short",timeZone:"Asia/Ho_Chi_Minh"}).format(new Date(value));}
export default function NotificationCenter({userId}:{userId:string}){
 const router=useRouter();
 const workspace=useAdminSplitWorkspace<HTMLDivElement>();
 const menu=useAdminSplitResize(workspace,"admin:notifications:menu-width:v1");
 const menuId=useId();
 const [page,setPage]=useState<InboxPage|null>(null),[view,setView]=useState("all"),[group,setGroup]=useState("all"),[period,setPeriod]=useState("all");
 const [kind,setKind]=useState("all"),[severity,setSeverity]=useState("all");
 const [newAvailable,setNewAvailable]=useState(false);
 const [search,setSearch]=useState(""),[query,setQuery]=useState(""),[version,setVersion]=useState(0);
 const [loading,setLoading]=useState(true),[loadingMore,setLoadingMore]=useState(false),[error,setError]=useState(""),[moreError,setMoreError]=useState("");
 const [selected,setSelected]=useState<InboxItem|null>(null),[detailBusy,setDetailBusy]=useState(false),[pending,setPending]=useState(false),[notice,setNotice]=useState("");
 const request=useRef<AbortController|null>(null),detailRequest=useRef<AbortController|null>(null),scroll=useRef<HTMLDivElement>(null),tail=useRef<HTMLDivElement>(null),moreLock=useRef(false);
 const queryToken=new URLSearchParams({view,group,kind,severity,period,q:query,take:"20"}).toString();
 const currentToken=useRef(queryToken);currentToken.current=queryToken;
 useEffect(()=>{
  request.current?.abort();const controller=new AbortController();request.current=controller;moreLock.current=false;setLoading(true);setNewAvailable(false);setLoadingMore(false);setError("");setMoreError("");setPage(null);scroll.current?.scrollTo({top:0});
  void fetch(`/api/admin/notifications?${queryToken}`,{cache:"no-store",signal:controller.signal}).then(r=>readUiResponse(r,"Chưa tải được thông báo.")).then(data=>{if(!controller.signal.aborted)setPage(parseInboxPage(data));}).catch(failure=>{if(!controller.signal.aborted)setError(uiFeedbackMessage(failure,"Chưa tải được thông báo. Vui lòng thử lại."));}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return()=>controller.abort();
 },[queryToken,version]);
 useEffect(()=>()=>detailRequest.current?.abort(),[]);
 const pageRef=useRef(page);pageRef.current=page;
 useEffect(()=>{const update=(event:Event)=>{const count=(event as CustomEvent<{userId:string;unreadCount:number}>).detail?.unreadCount;if((event as CustomEvent).detail?.userId===userId&&Number.isSafeInteger(count)){if(pageRef.current&&count>pageRef.current.unreadCount)setNewAvailable(true);setPage(previous=>previous?{...previous,unreadCount:count}:previous);}};window.addEventListener(INBOX_SUMMARY,update);return()=>window.removeEventListener(INBOX_SUMMARY,update);},[userId]);
 useEffect(()=>{
  const apply=(value:unknown)=>{if(!value||typeof value!=="object")return;const change=value as {userId?:string;id?:string;isRead?:boolean;all?:boolean;unreadCount?:number};if(change.userId!==userId||!Number.isSafeInteger(change.unreadCount))return;
   const update=(item:InboxItem)=>change.all===true?{...item,isRead:true}:item.id===change.id&&typeof change.isRead==="boolean"?{...item,isRead:change.isRead}:item;
   setPage(previous=>previous?{...previous,unreadCount:Number(change.unreadCount),items:previous.items.map(update).filter(item=>view==="all"||item.isRead===(view==="read"))}:previous);setSelected(previous=>previous?update(previous):previous);
  };
  const event=(event:Event)=>apply((event as CustomEvent).detail);
  const storage=(event:StorageEvent)=>{if(event.key===INBOX_CHANGED&&event.newValue){try{apply(JSON.parse(event.newValue));}catch{/* Ignore invalid cross-tab messages. */}}};
  window.addEventListener(INBOX_CHANGED,event);window.addEventListener("storage",storage);return()=>{window.removeEventListener(INBOX_CHANGED,event);window.removeEventListener("storage",storage);};
 },[userId,view]);
 const loadMore=useCallback(async()=>{
  if(!page?.nextCursor||loading||moreLock.current||pending||moreError)return;
  moreLock.current=true;setLoadingMore(true);const token=queryToken,controller=request.current,cursor=page.nextCursor;
  try{const data=parseInboxPage(await readUiResponse(await fetch(`/api/admin/notifications?${token}&cursor=${encodeURIComponent(cursor)}`,{cache:"no-store",signal:controller?.signal}),"Chưa tải thêm được thông báo."));
   if(!controller?.signal.aborted&&currentToken.current===token)setPage(previous=>previous?{...data,unreadCount:previous.unreadCount,items:[...new Map([...previous.items,...data.items].map(item=>[item.id,item])).values()]}:data);
  }catch(failure){if(!controller?.signal.aborted&&currentToken.current===token)setMoreError(uiFeedbackMessage(failure,"Chưa tải thêm được thông báo. Vui lòng thử lại."));}
  finally{if(!controller?.signal.aborted&&currentToken.current===token){moreLock.current=false;setLoadingMore(false);}}
 },[page?.nextCursor,loading,pending,moreError,queryToken]);
 useEffect(()=>{const node=tail.current;if(!node||!page?.nextCursor||loading||moreError)return;const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting))void loadMore();},{root:scroll.current,rootMargin:"100px"});observer.observe(node);return()=>observer.disconnect();},[loadMore,page?.nextCursor,loading,moreError]);
 const applyRead=(id:string,isRead:boolean,unreadCount:number)=>{
  setPage(previous=>previous?{...previous,unreadCount,items:previous.items.map(item=>item.id===id?{...item,isRead}:item).filter(item=>view==="all"||item.isRead===(view==="read"))}:previous);
  setSelected(previous=>previous?.id===id?{...previous,isRead}:previous);if(!isRead&&view==="unread")setVersion(v=>v+1);
 };
 async function changeRead(item:InboxItem,isRead:boolean){
  if(pending)return;setPending(true);setNotice("");
  try{const count=await writeRead(item.id,isRead);applyRead(item.id,isRead,count);setNotice(isRead?"Đã đánh dấu đã đọc.":"Đã đánh dấu chưa đọc.");}
  catch(failure){setNotice(uiFeedbackMessage(failure,"Chưa lưu được trạng thái đọc. Trạng thái hiện tại vẫn được giữ."));}
  finally{setPending(false);}
 }
 async function openItem(id:string){
  if(pending||detailBusy)return;detailRequest.current?.abort();const controller=new AbortController();detailRequest.current=controller;setDetailBusy(true);setNotice("");
  try{const item=parseInboxItem(await readUiResponse(await fetch(`/api/admin/notifications/${encodeURIComponent(id)}`,{cache:"no-store",signal:controller.signal}),"Chưa tải được chi tiết thông báo."));if(controller.signal.aborted)return;setSelected(item);if(!item.isRead){setPending(true);try{const count=await writeRead(id,true);applyRead(id,true,count);}catch{if(!controller.signal.aborted)setNotice("Đã mở nội dung nhưng chưa lưu được trạng thái đã đọc. Bạn có thể thử lại.");}finally{setPending(false);}}}
  catch(failure){if(!controller.signal.aborted)setNotice(uiFeedbackMessage(failure,"Chưa tải được chi tiết thông báo."));}
  finally{setDetailBusy(false);}
 }
 async function readAll(){if(pending)return;setPending(true);setNotice("");try{const result=await readUiResponse(await fetch("/api/admin/notifications/read-all",{method:"POST"}),"Chưa đánh dấu đã đọc được.");if(!Number.isSafeInteger(result.unreadCount)||result.userId!==userId)throw new Error("Chưa xác nhận được trạng thái đọc.");inboxChanged({userId,all:true,unreadCount:Number(result.unreadCount)});setSelected(item=>item?{...item,isRead:true}:null);setVersion(v=>v+1);setNotice("Đã đánh dấu tất cả là đã đọc.");}catch(failure){setNotice(uiFeedbackMessage(failure,"Chưa đánh dấu đã đọc được."));}finally{setPending(false);}}
 const views=[{value:"all",label:"Tất cả"},{value:"unread",label:"Chưa đọc",count:page?.unreadCount},{value:"read",label:"Đã đọc"}];
 return <AdminManagementPage title="Thông báo">
  <div ref={workspace} className={`${split.layout} ${resize.layout}`} style={{...ADMIN_SPLIT_WORKSPACE_STYLE,...menu.style}} data-sidebar-collapsed={menu.width===0} data-resizing={menu.resizing}>
   <aside id={menuId} data-admin-pane="sidebar"><AdminWorkspaceViewNavigation label="Hiển thị thông báo" items={views} value={view} onChange={value=>{if(!pending&&!detailBusy)setView(value);}}/></aside>
   <div {...menu.separatorProps} aria-label="Điều chỉnh độ rộng menu thông báo" aria-controls={menuId} className={resize.separator}/>
   <div data-admin-pane="content"><AdminManagementSection title={views.find(item=>item.value===view)?.label||"Tất cả"} description="Mở nội dung để đánh dấu đã đọc. Bạn có thể đánh dấu chưa đọc để xem lại sau." actions={<><span className="text-xs tabular-nums text-slate-500" aria-live="polite">{page?`${page.unreadCount} chưa đọc`:"Đang tải…"}</span><AdminButton variant="quiet" density="compact" iconOnly aria-label="Tải lại thông báo" disabled={loading||pending||detailBusy} onClick={()=>setVersion(v=>v+1)}><RefreshCw size={16}/></AdminButton><AdminButton variant="secondary" density="compact" disabled={!page?.unreadCount||pending||loading} onClick={()=>void readAll()}><CheckCheck size={16}/>Đọc tất cả</AdminButton></>}>
  <form className="flex min-w-0 flex-wrap items-end gap-3 border-b border-slate-100 pb-4" onSubmit={event=>{event.preventDefault();if(!pending&&!detailBusy)setQuery(search.trim());}}>
   <label className="min-w-0 flex-1 basis-60 text-xs text-slate-600">Tìm thông báo<input aria-label="Tìm thông báo" value={search} onChange={event=>setSearch(event.target.value)} maxLength={200} className={s.input+" mt-1"} placeholder="Tên việc hoặc nội dung…"/></label>
   <label className="text-xs text-slate-600">Loại<select aria-label="Loại thông báo" disabled={pending||detailBusy} value={kind} onChange={event=>setKind(event.target.value)} className={s.input+" mt-1"}>{INBOX_KINDS.map(item=><option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
   <label className="text-xs text-slate-600">Mức độ<select aria-label="Mức độ thông báo" disabled={pending||detailBusy} value={severity} onChange={event=>setSeverity(event.target.value)} className={s.input+" mt-1"}>{INBOX_SEVERITIES.map(item=><option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
   <label className="text-xs text-slate-600">Nhóm nghiệp vụ<select aria-label="Nhóm thông báo" disabled={pending||detailBusy} value={group} onChange={event=>setGroup(event.target.value)} className={s.input+" mt-1"}>{INBOX_GROUPS.map(item=><option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
   <label className="text-xs text-slate-600">Thời gian<select aria-label="Thời gian thông báo" disabled={pending||detailBusy} value={period} onChange={event=>setPeriod(event.target.value)} className={s.input+" mt-1"}><option value="all">Tất cả thời gian</option><option value="7">7 ngày</option><option value="30">30 ngày</option><option value="90">90 ngày</option></select></label>
   <AdminButton type="submit" variant="secondary" disabled={pending}>Tìm</AdminButton>
  </form>
  {newAvailable&&<AdminButton variant="quiet" disabled={pending} onClick={()=>setVersion(v=>v+1)}>Hộp thư có cập nhật · Tải lại danh sách</AdminButton>}{notice&&!selected&&<p role="status" className="text-sm text-slate-700">{notice}</p>}
  <div ref={scroll} data-notification-list tabIndex={0} aria-label="Danh sách thông báo" aria-busy={loading||loadingMore} className="max-h-[min(65dvh,680px)] min-h-48 overflow-y-auto overscroll-contain">
   {loading?<p role="status" className="py-10 text-center text-sm text-slate-500">Đang tải thông báo…</p>:error?<div role="alert" className="py-8 text-sm text-rose-700">{error}<AdminButton variant="quiet" density="compact" onClick={()=>setVersion(v=>v+1)}>Thử lại</AdminButton></div>:!page?.items.length?<p className="py-10 text-center text-sm text-slate-500">{view==="unread"?"Bạn đã đọc hết thông báo trong bộ lọc này.":"Không có thông báo trong bộ lọc này."}</p>:<ul className="divide-y divide-slate-100">{page.items.map(item=><li key={item.id} className={`flex items-start gap-3 px-2 py-3 ${item.isRead?"":"bg-blue-50/40"}`}>
    <span aria-hidden="true" className={`mt-2 h-2 w-2 shrink-0 rounded-full ${item.isRead?"bg-transparent":"bg-blue-600"}`}/>
    <AdminButton variant="contextual" type="button" disabled={detailBusy||pending} onClick={()=>void openItem(item.id)} className="min-w-0 flex-1 text-left">
     <span className={`block break-words text-sm text-slate-900 ${item.isRead?"font-normal":"font-semibold"}`}>{item.title}</span>
     <span className="mt-1 block line-clamp-2 break-words text-sm text-slate-600">{item.message}</span>
     <span className="mt-2 block text-xs text-slate-500">{item.kindLabel&&`${item.kindLabel} · `}{item.group} · {dateLabel(item.updatedAt)} · {item.isRead?"Đã đọc":"Chưa đọc"}{item.severityLabel&&item.severityLabel!=="Thông thường"?` · ${item.severityLabel}`:""}</span>
    </AdminButton>
    <AdminButton variant="quiet" density="compact" iconOnly disabled={pending||detailBusy} onClick={()=>void changeRead(item,!item.isRead)} aria-label={`${item.isRead?"Đánh dấu chưa đọc":"Đánh dấu đã đọc"}: ${item.title}`} title={item.isRead?"Đánh dấu chưa đọc":"Đánh dấu đã đọc"} className="shrink-0">{item.isRead?<Mail size={16}/>:<MailOpen size={16}/>}</AdminButton>
   </li>)}</ul>}
   {!loading&&page?.nextCursor&&<div ref={tail} className="py-4 text-center">{moreError?<><p role="alert" className="text-sm text-rose-700">{moreError}</p><AdminButton variant="quiet" onClick={()=>setMoreError("")}>Thử tải thêm</AdminButton></>:<AdminButton variant="quiet" density="compact" disabled={loadingMore||pending} onClick={()=>void loadMore()}>{loadingMore?"Đang tải thêm…":"Tải thêm thông báo"}</AdminButton>}</div>}
  </div>
  {selected&&<AdminContentDialog title="Chi tiết thông báo" onClose={()=>{detailRequest.current?.abort();setSelected(null);}} footer={<><AdminButton variant="secondary" disabled={pending} onClick={()=>void changeRead(selected,!selected.isRead)}>{selected.isRead?"Đánh dấu chưa đọc":"Đánh dấu đã đọc"}</AdminButton>{selected.destination&&<AdminButton variant="primary" disabled={pending} onClick={()=>router.push(selected.destination!)}>Mở xử lý<ArrowUpRight size={16}/></AdminButton>}</>}>
   <p className="text-xs text-slate-500">{selected.kindLabel&&`${selected.kindLabel} · `}{selected.group} · {selected.isRead?"Đã đọc":"Chưa đọc"} · {dateLabel(selected.updatedAt)}</p>
   <h3 className="break-words text-base font-semibold text-slate-950">{selected.title}</h3>
   <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{selected.detailBody||selected.message}</p>{selected.actor&&<p className="text-xs text-slate-500">{selected.actor} · {dateLabel(selected.activityAt||selected.updatedAt)}</p>}
   {selected.unavailableReason&&<p className="text-sm text-slate-500">{selected.unavailableReason}</p>}
   {notice&&<p role="status" className="text-sm text-slate-600">{notice}</p>}
  </AdminContentDialog>}
 </AdminManagementSection></div>
  </div>
 </AdminManagementPage>;
}
