"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {AlertCircle,CheckCircle2,ChevronDown,Globe,Layers,Link2,Search,CheckCheck} from "lucide-react";
import {AdminWorkspaceHeader,AdminWorkspaceHeading} from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceHeading";
import {AdminWorkspaceControls,AdminWorkspaceControlsTarget} from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceChrome";
import {AdminRefreshAction} from "@/domains/shared/ui/admin-design-contract/AdminToolbarControls";
import {AdminViewTabs} from "@/domains/shared/ui/admin-design-contract/AdminViewTabs";
import {UnreadBadge} from "@/domains/shared/ui/badge/UnreadBadge";
import {AdminButton,AdminDisclosureSummary} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {readUiResponse,uiFeedbackMessage} from "@/domains/shared/feedback/read-ui-response";
import {useSystemHealth} from "./SystemHealthProvider";
import type {HealthOverview,HealthService} from "../shared/system-health";
import s from "./SystemHealth.module.css";
const labels:Record<HealthService,string>={website:"Website",jobs:"Tác vụ nền",connections:"Kết nối",system:"Hệ thống"};
const time=(value:string)=>new Intl.DateTimeFormat("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(value));
export function SystemHealthClient({userId,initialData}:{userId:string;initialData:HealthOverview}){
 const [data,setData]=useState(initialData),[query,setQuery]=useState(""),[view,setView]=useState("all"),[service,setService]=useState("all"),[busy,setBusy]=useState(false),[error,setError]=useState(""),[reading,setReading]=useState(false);
 const {sync}=useSystemHealth(),current=useRef(data),request=useRef<AbortController|null>(null);current.current=data;
 useEffect(()=>{sync(initialData.activeCount,initialData.unreadCount);},[initialData.activeCount,initialData.unreadCount,sync]);
 const load=useCallback(async(more=false)=>{const offset=more?current.current.nextOffset:0;if(offset===null)return;request.current?.abort();const controller=new AbortController();request.current=controller;setBusy(true);setError("");try{
  const value=await readUiResponse(await fetch(`/api/admin/system/health?${new URLSearchParams({offset:String(offset),q:query,service,view})}`,{cache:"no-store",credentials:"same-origin",signal:controller.signal}),"Chưa tải được tình trạng hệ thống.");
  if(value.userId!==userId)throw new Error("Phiên đăng nhập đã thay đổi. Vui lòng tải lại trang.");
  if(controller.signal.aborted)return;
  const next=value as unknown as HealthOverview;
  setData(previous=>more?{...next,incidents:[...new Map([...previous.incidents,...next.incidents].map(i=>[i.id,i])).values()]}:next);sync(next.activeCount,next.unreadCount);
 }catch(cause){if(!controller.signal.aborted)setError(uiFeedbackMessage(cause,"Chưa tải được tình trạng hệ thống."));}finally{if(!controller.signal.aborted)setBusy(false);}},[sync,userId,query,service,view]);
 useEffect(()=>{const first=setTimeout(()=>void load(),query?250:0);const refresh=()=>{if(document.visibilityState==="visible")void load();};const timer=setInterval(refresh,60_000);window.addEventListener("focus",refresh);return()=>{request.current?.abort();clearTimeout(first);clearInterval(timer);window.removeEventListener("focus",refresh);};},[load,query]);
 const markRead=async()=>{if(reading||!data.readThrough)return;setReading(true);setError("");try{
  const result=await readUiResponse(await fetch("/api/admin/system/health",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({readThrough:data.readThrough})}),"Chưa đánh dấu đã xem được.");
  if(result.userId!==userId)throw new Error("Phiên đăng nhập đã thay đổi. Vui lòng tải lại trang.");
  sync(Number(result.activeCount),Number(result.unreadCount));await load();
 }catch(cause){setError(uiFeedbackMessage(cause,"Chưa đánh dấu đã xem được."));}finally{setReading(false);}};
 const rows=data.incidents.filter(i=>(view==="all"||i.status===view)&&(service==="all"||i.service===service)&&(i.title+" "+labels[i.service]+" "+i.events.map(e=>e.message).join(" ")).toLocaleLowerCase("vi").includes(query.toLocaleLowerCase("vi")));
 const websiteLabel=data.website.status==="healthy"?"Hoạt động ổn định":data.website.status==="warning"?"Cần kiểm tra":"Chưa có kiểm tra mới";
 return <><AdminWorkspaceHeader><AdminWorkspaceHeading iconId="system">Tình trạng hệ thống</AdminWorkspaceHeading><AdminWorkspaceControls><label className={s.search}><Search size={16} aria-hidden="true"/><input aria-label="Tìm sự cố" placeholder="Tìm sự cố, dịch vụ…" value={query} onChange={e=>setQuery(e.target.value)}/></label></AdminWorkspaceControls><AdminWorkspaceControlsTarget/><AdminRefreshAction loading={busy} onRefresh={()=>void load()}/></AdminWorkspaceHeader>
 <div className={s.body}>{error&&<p role="alert" className={s.error}>{error}</p>}<div className={s.status}>{data.activeCount?<AlertCircle size={22}/>:<CheckCircle2 size={22}/>}<div><strong>{data.activeCount?`${data.activeCount} cảnh báo cần kiểm tra`:"Chưa có cảnh báo cần xử lý"}</strong><small>{data.website.observedAt?`Website · Kiểm tra gần nhất ${time(data.website.observedAt)}`:"Chưa có dữ liệu giám sát website."}</small></div></div>
 <div className={s.services}><div className={s.service}><Globe size={18}/><div><strong>Website</strong><small>Trang chủ, sản phẩm</small><em data-warning={data.website.status==="warning"||undefined} data-unknown={data.website.status==="unknown"||undefined}>{websiteLabel}</em></div></div>{(["jobs","connections"] as const).map(kind=>{const Icon=kind==="jobs"?Layers:Link2,info=data.services[kind];return <div key={kind} className={s.service}><Icon size={18}/><div><strong>{labels[kind]}</strong><small>{kind==="jobs"?"Đồng bộ, xử lý dữ liệu":"Các dịch vụ liên quan"}</small><em data-warning={info.activeCount>0||undefined} data-unknown={!info.lastEventAt||undefined}>{info.activeCount?`${info.activeCount} cảnh báo cần kiểm tra`:info.lastEventAt?"Chưa ghi nhận cảnh báo đang mở":"Chưa có dữ liệu theo dõi"}</em></div></div>;})}</div>
 <div className={s.heading}><h3>Thông báo & sự cố</h3><div className={s.readActions}><AdminButton variant="quiet" density="compact" disabled={reading||!data.unreadCount||!data.readThrough} onClick={()=>void markRead()} title="Tắt chấm báo cho các thông báo hiện có; sự cố vẫn giữ trạng thái xử lý."><CheckCheck aria-hidden="true"/>{reading?"Đang đánh dấu…":"Đánh dấu đã xem"}</AdminButton><select className={s.select} aria-label="Nhóm dịch vụ" value={service} onChange={e=>setService(e.target.value)}><option value="all">Tất cả dịch vụ</option>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></div></div>
 <AdminViewTabs label="Trạng thái sự cố" items={[{value:"all",label:"Tất cả",count:data.total},{value:"open",label:"Cần xử lý",count:data.activeCount},{value:"resolved",label:"Đã phục hồi",count:data.resolvedCount}]} value={view} onValueChange={setView}/>
 <div className={s.incidents}>{!rows.length&&<p className={s.empty}>{data.total?"Không có sự cố phù hợp.":"Thông báo về tình trạng hệ thống sẽ xuất hiện ở đây."}</p>}{rows.map(i=><details key={i.id} className={s.incident}><AdminDisclosureSummary>{i.status==="open"?<AlertCircle size={17}/>:<CheckCircle2 size={17}/>}<div><strong>{i.title}{i.unread&&<UnreadBadge count={1} dot label="Thông báo hệ thống chưa xem" className={s.unreadMark}/>}</strong><div className={s.meta}>{labels[i.service]} · {time(i.startedAt)}{i.updatedAt!==i.startedAt?` – ${time(i.updatedAt)}`:""}</div></div><span className={s.state} data-resolved={i.status!=="open"||undefined}>{i.status==="resolved"?"Đã phục hồi":i.status==="open"?"Cần xử lý":"Thông tin"}</span><ChevronDown size={16}/></AdminDisclosureSummary><div className={s.events}>{i.events.map(e=><div className={s.event} key={e.id}><time dateTime={e.at}>{time(e.at)}</time><p>{e.message}</p></div>)}</div></details>)}</div>
 {data.nextOffset!==null&&<AdminButton variant="quiet" disabled={busy} onClick={()=>void load(true)}>{busy?"Đang tải…":"Xem thêm thông báo"}</AdminButton>}
 </div></>;
}
