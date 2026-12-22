"use client";
import {useCallback,useEffect,useId,useRef,useState} from "react";
import {useRouter,useSearchParams} from "next/navigation";
import {CheckCheck,ArrowUpRight,Mail,MailOpen,Eye,MoreHorizontal,Search,SlidersHorizontal,CalendarDays} from "lucide-react";
import {AdminRowActionMenu} from "@/domains/shared/ui/admin-design-contract/AdminRowActionMenu";
import {VisualStatusSignal} from "@/domains/shared/ui/signals/VisualStatusSignal";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {AdminWorkspaceViewNavigation} from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceNavigation";
import {ADMIN_SPLIT_WORKSPACE as split,ADMIN_SPLIT_WORKSPACE_STYLE,useAdminSplitWorkspace} from "@/domains/shared/ui/admin-design-contract/AdminSplitWorkspace";
import {ADMIN_SPLIT_RESIZE as resize,useAdminSplitResize} from "@/domains/shared/ui/admin-design-contract/AdminSplitResize";
import {AdminManagementPage,AdminManagementSection,ADMIN_MANAGEMENT as s} from "@/domains/shared/ui/admin-design-contract/AdminManagement";
import {AdminIconSelect,AdminRefreshAction} from "@/domains/shared/ui/admin-design-contract/AdminToolbarControls";
import {ADMIN_OPERATION_LIST as tableUi,ADMIN_OPERATION_LIST_STYLE} from "@/domains/shared/ui/admin-design-contract/AdminOperationList";
import {AdminListDateTime} from "@/domains/shared/ui/admin-design-contract/AdminListDateTime";
import {AdminContentDialog} from "@/domains/shared/ui/admin-design-contract/AdminContentDialog";
import {readUiResponse,uiFeedbackMessage} from "@/domains/shared/feedback/read-ui-response";
import {INBOX_SUMMARY,INBOX_CHANGED,parseInboxPage,parseInboxItem,parseInboxCounts,type InboxCounts,type InboxItem,type InboxPage} from "../shared/inbox";
import {inboxChanged,writeRead} from "./inbox-client";

import {INBOX_NAVIGATION,INBOX_SEVERITIES} from "../shared/inbox-classification";

function dateLabel(value:string){return new Intl.DateTimeFormat("vi-VN",{dateStyle:"short",timeStyle:"short",timeZone:"Asia/Ho_Chi_Minh"}).format(new Date(value));}
export default function NotificationCenter({userId}:{userId:string}){
 const router=useRouter();
 const searchParams=useSearchParams(),requestedId=searchParams.get("id"),archived=searchParams.get("archive")==="1";
 const linkedItem=useRef<string|null>(null);
 const workspace=useAdminSplitWorkspace<HTMLDivElement>();
 const menu=useAdminSplitResize(workspace,"admin:notifications:menu-width:v1");
 const menuId=useId();
 const [page,setPage]=useState<InboxPage|null>(null),[view,setView]=useState("all"),[period,setPeriod]=useState("all");
 const [category,setCategory]=useState("all"),[severity,setSeverity]=useState("all");
 const activeCategory=INBOX_NAVIGATION.find(item=>item.value===category)||INBOX_NAVIGATION[0];
 const {kind,group}=activeCategory;
 const [counts,setCounts]=useState<InboxCounts|null>(null),[countError,setCountError]=useState(""),[countVersion,setCountVersion]=useState(0);
 const [newAvailable,setNewAvailable]=useState(false);
 const [search,setSearch]=useState(""),[query,setQuery]=useState(""),[version,setVersion]=useState(0);
 const [loading,setLoading]=useState(true),[loadingMore,setLoadingMore]=useState(false),[error,setError]=useState(""),[moreError,setMoreError]=useState("");
 const [selected,setSelected]=useState<InboxItem|null>(null),[detailBusy,setDetailBusy]=useState(false),[pending,setPending]=useState(false),[notice,setNotice]=useState("");
 const request=useRef<AbortController|null>(null),detailRequest=useRef<AbortController|null>(null),scroll=useRef<HTMLDivElement>(null),tail=useRef<HTMLDivElement>(null),moreLock=useRef(false);
 const queryToken=new URLSearchParams({view,group,kind,severity,period,q:query,take:"20",archive:archived?"1":"0"}).toString();
 const countToken=new URLSearchParams({q:query,severity,period,archive:archived?"1":"0"}).toString();
 const activeCounts=counts?.categoryStates[category];
 const resultTotal=activeCounts?.[view as "all"|"read"|"unread"];
 const currentToken=useRef(queryToken);currentToken.current=queryToken;
 useEffect(()=>{
  request.current?.abort();const controller=new AbortController();request.current=controller;moreLock.current=false;setLoading(true);setNewAvailable(false);setLoadingMore(false);setError("");setMoreError("");setPage(null);scroll.current?.scrollTo({top:0});
  void fetch(`/api/admin/notifications?${queryToken}`,{cache:"no-store",signal:controller.signal}).then(r=>readUiResponse(r,"Chưa tải được thông báo.")).then(data=>{if(!controller.signal.aborted)setPage(parseInboxPage(data));}).catch(failure=>{if(!controller.signal.aborted)setError(uiFeedbackMessage(failure,"Chưa tải được thông báo. Vui lòng thử lại."));}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return()=>controller.abort();
 },[queryToken,version,userId]);
 useEffect(()=>{
  const controller=new AbortController();setCounts(null);setCountError("");
  void fetch(`/api/admin/notifications?counts=1&${countToken}`,{cache:"no-store",signal:controller.signal}).then(r=>readUiResponse(r,"Chưa tải được số đếm thông báo.")).then(data=>{if(!controller.signal.aborted)setCounts(parseInboxCounts(data));}).catch(error=>{if(!controller.signal.aborted)setCountError(uiFeedbackMessage(error,"Chưa tải được số đếm thông báo."));});
  return()=>controller.abort();
 },[countToken,version,countVersion,userId]);
 useEffect(()=>()=>detailRequest.current?.abort(),[]);
 const pageRef=useRef(page);pageRef.current=page;
 useEffect(()=>{const update=(event:Event)=>{const count=(event as CustomEvent<{userId:string;unreadCount:number}>).detail?.unreadCount;if((event as CustomEvent).detail?.userId===userId&&Number.isSafeInteger(count)){if(pageRef.current&&count!==pageRef.current.unreadCount)setCountVersion(v=>v+1);if(pageRef.current&&count>pageRef.current.unreadCount)setNewAvailable(true);setPage(previous=>previous?{...previous,unreadCount:count}:previous);}};window.addEventListener(INBOX_SUMMARY,update);return()=>window.removeEventListener(INBOX_SUMMARY,update);},[userId]);
 useEffect(()=>{
  const apply=(value:unknown)=>{if(!value||typeof value!=="object")return;const change=value as {userId?:string;id?:string;isRead?:boolean;all?:boolean;unreadCount?:number};if(change.userId!==userId||!Number.isSafeInteger(change.unreadCount))return;
   setCountVersion(v=>v+1);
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
 const openLinkedItem=useRef(openItem);openLinkedItem.current=openItem;
 useEffect(()=>{
  if(!requestedId){linkedItem.current=null;return;}
  if(pending||detailBusy||linkedItem.current===requestedId||!/^[\w-]{1,160}$/.test(requestedId))return;
  linkedItem.current=requestedId;void openLinkedItem.current(requestedId);
 },[requestedId,pending,detailBusy]);
 async function readAll(){if(pending)return;setPending(true);setNotice("");try{const result=await readUiResponse(await fetch("/api/admin/notifications/read-all",{method:"POST"}),"Chưa đánh dấu đã đọc được.");if(!Number.isSafeInteger(result.unreadCount)||result.userId!==userId)throw new Error("Chưa xác nhận được trạng thái đọc.");inboxChanged({userId,all:true,unreadCount:Number(result.unreadCount)});setSelected(item=>item?{...item,isRead:true}:null);setVersion(v=>v+1);setNotice("Đã đánh dấu tất cả là đã đọc.");}catch(failure){setNotice(uiFeedbackMessage(failure,"Chưa đánh dấu đã đọc được."));}finally{setPending(false);}}
 const views=[{value:"all",label:"Tất cả",count:activeCounts?.all},{value:"unread",label:"Chưa đọc",count:activeCounts?.unread},{value:"read",label:"Đã đọc",count:activeCounts?.read}];
 return <AdminManagementPage title={archived?"Lịch sử thông báo đã lưu trữ":"Thông báo"}>
  <div ref={workspace} data-admin-workspace className={`${split.layout} ${resize.layout}`} style={{...ADMIN_SPLIT_WORKSPACE_STYLE,...menu.style}} data-sidebar-collapsed={menu.width===0} data-resizing={menu.resizing}>
   <aside id={menuId} data-admin-pane="sidebar"><AdminWorkspaceViewNavigation label="Phân loại thông báo" items={INBOX_NAVIGATION.map(item=>({...item,count:counts?.navigation[item.value]}))} value={category} disabled={pending||detailBusy} onChange={value=>{setCategory(value);setView("all");}} nestedWide={menu.wide} selectedNavigation={<AdminWorkspaceViewNavigation label="Tình trạng thông báo" items={views} value={view} onChange={setView} disabled={pending||detailBusy}/>}/></aside>
   <div {...menu.separatorProps} aria-label="Điều chỉnh độ rộng menu thông báo" aria-controls={menuId} className={resize.separator}/>
   <div data-admin-pane="content"><AdminManagementSection title={archived?`Đã lưu trữ · ${activeCategory.label}`:view==="all"?activeCategory.label:`${activeCategory.label} · ${views.find(item=>item.value===view)?.label}`} description="Đã đọc chỉ ghi nhận bạn đã xem thông báo, không hoàn tất công việc hay xử lý nghiệp vụ. Có thể đánh dấu chưa đọc để theo dõi lại." actions={<><AdminButton variant="quiet" onClick={()=>router.push(archived?"/admin/notifications":"/admin/notifications?archive=1")}>{archived?"Thông báo hiện tại":"Lịch sử đã lưu trữ"}</AdminButton><span className="text-xs tabular-nums text-slate-500" aria-live="polite">{page?`${page.unreadCount} chưa đọc trong hộp thư`:"Đang tải…"}</span><AdminRefreshAction label="Tải lại thông báo" loading={loading||pending||detailBusy} onRefresh={()=>setVersion(v=>v+1)}/><AdminButton variant="secondary" density="compact" disabled={archived||!page?.unreadCount||pending||loading} onClick={()=>void readAll()}><CheckCheck size={16}/>Đọc tất cả</AdminButton></>}>
  <form role="search" data-admin-form className={`${s.toolbar} ${s.plainToolbar}`} onSubmit={event=>{event.preventDefault();if(!pending&&!detailBusy)setQuery(search.trim());}}>
   <label className={s.searchField}><span className="sr-only">Tìm thông báo</span><input type="search" aria-label="Tìm thông báo" value={search} onChange={event=>setSearch(event.target.value)} maxLength={200} className={s.input} placeholder="Tìm công việc hoặc nội dung thông báo…"/></label>
   <AdminButton type="submit" variant="secondary" disabled={pending||detailBusy}><Search size={16} aria-hidden="true"/>Tìm</AdminButton>
   <AdminIconSelect label="Mức độ thông báo" value={severity} options={[...INBOX_SEVERITIES]} icon={<SlidersHorizontal size={16}/>} onChange={setSeverity} disabled={pending||detailBusy}/>
   <AdminIconSelect label="Thời gian thông báo" value={period} options={[{value:"all",label:"Tất cả thời gian"},{value:"7",label:"7 ngày"},{value:"30",label:"30 ngày"},{value:"90",label:"90 ngày"}]} icon={<CalendarDays size={16}/>} onChange={setPeriod} disabled={pending||detailBusy}/>
   {(search||query||severity!=="all"||period!=="all")&&<AdminButton variant="quiet" density="compact" disabled={pending||detailBusy} onClick={()=>{setSearch("");setQuery("");setSeverity("all");setPeriod("all");}}>Xóa bộ lọc</AdminButton>}
  </form>
  {(severity!=="all"||period!=="all")&&<p className={s.metadata}>{[severity!=="all"?`Mức độ: ${INBOX_SEVERITIES.find(item=>item.value===severity)?.label}`:null,period!=="all"?`Thời gian: ${period} ngày`:null].filter(Boolean).join(" · ")}</p>}
  {newAvailable&&<AdminButton variant="quiet" disabled={pending} onClick={()=>setVersion(v=>v+1)}>Hộp thư có cập nhật · Tải lại danh sách</AdminButton>}{notice&&!selected&&<p role="status" className="text-sm text-slate-700">{notice}</p>}
  <div className={s.metadata} aria-live="polite" data-notification-count>{resultTotal!==undefined?`${(page?.items.length||0).toLocaleString("vi-VN")} / ${resultTotal.toLocaleString("vi-VN")} thông báo`:countError?null:"Đang đếm thông báo…"}</div>
  {countError&&<div role="status" className={s.metadata}>{countError}<AdminButton variant="quiet" density="compact" onClick={()=>setCountVersion(v=>v+1)}>Thử lại số đếm</AdminButton></div>}
  <div ref={scroll} data-notification-list tabIndex={0} aria-label="Danh sách thông báo" aria-busy={loading||loadingMore} style={ADMIN_OPERATION_LIST_STYLE} className={`${tableUi.mediaScroll} max-h-[min(65dvh,680px)] min-h-48 overflow-y-auto overscroll-contain`}>
   {loading?<p role="status" className="py-10 text-center text-sm text-slate-500">Đang tải thông báo…</p>:error?<div role="alert" className="py-8 text-sm text-rose-700">{error}<AdminButton variant="quiet" density="compact" onClick={()=>setVersion(v=>v+1)}>Thử lại</AdminButton></div>:!page?.items.length?<p className="py-10 text-center text-sm text-slate-500">{view==="unread"?"Bạn đã đọc hết thông báo trong bộ lọc này.":"Không có thông báo trong bộ lọc này."}</p>:<table className={tableUi.mediaTable} aria-label="Bảng thông báo">
    <caption className="sr-only">Thông báo theo phân loại và tình trạng đang chọn</caption>
    <thead className="sticky top-0 z-10"><tr><th scope="col" className="text-left">Thông báo</th><th scope="col" className={`${tableUi.channelColumn} text-left`}>Phân loại</th><th scope="col" className={`${tableUi.channelColumn} text-left`}>Mức độ</th><th scope="col" className={`${tableUi.statusColumn} text-left`}>Tình trạng</th><th scope="col" className={`${tableUi.updatedColumn} text-left`}>Cập nhật</th><th scope="col" className={`${tableUi.statusColumn} text-center`}>Thao tác</th></tr></thead>
    <tbody>{page.items.map(item=><tr key={item.id} className={`border-b border-slate-100 ${item.isRead?"":"bg-blue-50"}`}>
     <td><div className="min-w-0">
      <AdminButton variant="contextual" disabled={detailBusy||pending} onClick={()=>void openItem(item.id)} className="min-w-0 flex-1 text-left"><span className={`${tableUi.title} ${item.isRead?"!font-normal":""}`}>{item.title}</span><span className="mt-1 block line-clamp-2 break-words text-sm text-slate-600">{item.message}</span></AdminButton></div></td>
     <td><span className="block text-sm">{item.group}</span>{item.kindLabel&&<span className="text-xs text-slate-500">{item.kindLabel}</span>}</td>
     <td><VisualStatusSignal variant="badge" label={item.severityLabel||"Thông thường"} tone={item.severityLabel==="Lỗi"?"rose":item.severityLabel==="Cần chú ý"?"amber":"slate"}/></td>
     <td><span className={`inline-flex items-center gap-2 whitespace-nowrap text-xs ${item.isRead?"text-slate-500":"font-medium text-blue-700"}`}><span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${item.isRead?"bg-transparent":"bg-blue-600"}`} data-unread-dot={!item.isRead||undefined}/>{item.isRead?"Đã đọc":"Chưa đọc"}</span></td>
     <td><AdminListDateTime value={item.updatedAt}/></td>
     <td className="text-center"><AdminRowActionMenu iconOnly triggerIcon={<MoreHorizontal size={16}/>} label={`Thao tác thông báo: ${item.title}`} status="Thao tác" disabled={pending||detailBusy} actions={[
      {key:"detail",label:"Xem chi tiết",icon:<Eye size={16}/>,onSelect:()=>void openItem(item.id)},
      {key:"read",label:item.isRead?"Đánh dấu chưa đọc":"Đánh dấu đã đọc",icon:item.isRead?<Mail size={16}/>:<MailOpen size={16}/>,onSelect:()=>void changeRead(item,!item.isRead)},
     ]}/></td>
    </tr>)}</tbody>
   </table>}
   {!loading&&page?.nextCursor&&<div ref={tail} className="py-4 text-center">{moreError?<><p role="alert" className="text-sm text-rose-700">{moreError}</p><AdminButton variant="quiet" onClick={()=>setMoreError("")}>Thử tải thêm</AdminButton></>:<AdminButton variant="quiet" density="compact" disabled={loadingMore||pending} onClick={()=>void loadMore()}>{loadingMore?"Đang tải thêm…":"Tải thêm thông báo"}</AdminButton>}</div>}
  </div>
  {selected&&<AdminContentDialog title="Chi tiết thông báo" onClose={()=>{detailRequest.current?.abort();setSelected(null);if(requestedId)router.replace("/admin/notifications",{scroll:false});}} footer={<><AdminButton variant="secondary" disabled={pending} onClick={()=>void changeRead(selected,!selected.isRead)}>{selected.isRead?"Đánh dấu chưa đọc":"Đánh dấu đã đọc"}</AdminButton>{selected.destination&&<AdminButton variant="primary" disabled={pending} onClick={()=>router.push(selected.destination!)}>Mở xử lý<ArrowUpRight size={16}/></AdminButton>}</>}>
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
