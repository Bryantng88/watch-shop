"use client";
import {useEffect,useRef,useState} from "react";
import {AdminFormDialog} from "@/domains/shared/ui/admin-design-contract/AdminContentDialog";
import {AdminPanelFooter} from "@/domains/shared/ui/admin-design-contract/AdminPanel";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {ADMIN_MANAGEMENT_STYLE} from "@/domains/shared/ui/admin-design-contract/AdminManagement";
import {readUiResponse,uiFeedbackMessage} from "@/domains/shared/feedback/read-ui-response";
import {inboxChanged} from "./inbox-client";
import type {PreferenceData} from "../shared/policy";
import styles from "./NotificationPolicyConsole.module.css";
export function NotificationPreferencesDialog({userId,onClose,onChanged}:{userId:string;onClose:()=>void;onChanged:()=>void}){
 const [data,setData]=useState<PreferenceData|null>(null),[error,setError]=useState(""),[notice,setNotice]=useState(""),[query,setQuery]=useState(""),[pending,setPending]=useState<string|null>(null),[retry,setRetry]=useState(0);
 const active=useRef(true),lock=useRef(false);
 useEffect(()=>{active.current=true;const controller=new AbortController();setData(null);setError("");void fetch("/api/admin/notification-preferences",{cache:"no-store",signal:controller.signal}).then(r=>readUiResponse(r,"Chưa tải được tùy chọn.")).then(value=>{const next=value as PreferenceData;if(next.userId!==userId)throw Error("Tài khoản đã thay đổi. Vui lòng tải lại.");if(!controller.signal.aborted)setData(next);}).catch(e=>{if(!controller.signal.aborted)setError(uiFeedbackMessage(e,"Chưa tải được tùy chọn."));});return()=>{active.current=false;controller.abort();};},[userId,retry]);
 async function save(row:PreferenceData["rows"][number],field:"inboxMuted"|"pushMuted",muted:boolean){if(lock.current)return;lock.current=true;setPending(row.eventKey);setError("");setNotice("");try{const input={eventKey:row.eventKey,inboxMuted:row.inboxMuted,pushMuted:row.pushMuted,version:row.version,[field]:muted};const next=await readUiResponse(await fetch("/api/admin/notification-preferences",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(input)}),"Chưa lưu được tùy chọn.") as PreferenceData&{unreadCount:number};if(next.userId!==userId)throw Error("Tài khoản đã thay đổi. Vui lòng tải lại.");if(active.current){setData(next);setNotice("Đã lưu tùy chọn nhận thông báo.");inboxChanged({userId,unreadCount:next.unreadCount});onChanged();}}catch(e){if(active.current)setError(uiFeedbackMessage(e,"Chưa lưu được tùy chọn. Thiết lập trước đó được giữ nguyên."));}finally{lock.current=false;if(active.current)setPending(null);}}
 const rows=data?.rows.filter(r=>r.label.toLocaleLowerCase("vi").includes(query.toLocaleLowerCase("vi")))||[];
 return <AdminFormDialog busy={!!pending} title="Thông báo của tôi" description="Tắt thêm những loại bạn không cần nhận. Không thể bật vượt thiết lập của admin." onClose={()=>{if(!pending)onClose();}} footer={<AdminPanelFooter feedback={error&&data?<p role="alert" className={styles.error} style={ADMIN_MANAGEMENT_STYLE}>{error}</p>:notice?<p role="status" className={styles.notice} style={ADMIN_MANAGEMENT_STYLE}>{notice}</p>:null}><AdminButton variant="quiet" disabled={!!pending} onClick={onClose}>Xong</AdminButton></AdminPanelFooter>}><div style={ADMIN_MANAGEMENT_STYLE} className={styles.flow}>
  <input className={styles.input} aria-label="Tìm tùy chọn thông báo" placeholder="Tìm loại thông báo…" value={query} onChange={e=>setQuery(e.target.value)}/>
  {error&&!data&&<div role="alert" className={styles.error}>{error}<AdminButton variant="quiet" disabled={!!pending} onClick={()=>setRetry(v=>v+1)}>Tải lại tùy chọn</AdminButton></div>}
  {!data&&!error&&<p role="status" className={styles.muted}>Đang tải tùy chọn…</p>}
  {data&&!rows.length&&<p className={styles.muted}>Không có loại thông báo phù hợp.</p>}
  {rows.map(row=><section key={row.eventKey} className={styles.prefsRow} aria-label={row.label}><div className={styles.title}>{row.label}</div><span className={styles.muted}>{row.group}</span><div className={styles.prefsChannels}><label className={styles.check}><input type="checkbox" checked={row.inboxEnabled&&!row.inboxMuted} disabled={!!pending||!row.inboxEnabled} onChange={e=>void save(row,"inboxMuted",!e.target.checked)}/><span>Trong ứng dụng</span></label><label className={styles.check}><input type="checkbox" checked={row.pushEnabled&&!row.pushMuted} disabled={!!pending||!row.pushEnabled} onChange={e=>void save(row,"pushMuted",!e.target.checked)}/><span>Gửi đẩy</span></label></div>{pending===row.eventKey&&<p role="status" className={styles.muted}>Đang lưu…</p>}</section>)}
  <p className={styles.muted}>Thiết lập Zalo do admin quản lý theo nhóm nhận. Tin nhắn chat giữ tùy chọn thông báo của từng hội thoại.</p>
 </div></AdminFormDialog>;
}
