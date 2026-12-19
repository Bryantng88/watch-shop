"use client";
import {useEffect,useState} from "react";
import {AdminViewTabs} from "@/domains/shared/ui/admin-design-contract/AdminViewTabs";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import type {ChatHistoryPage,ChatHistoryItem} from "../shared/chat.types";
import styles from "./InternalChat.module.css";
export function ChatHistoryBrowser({conversationId,load,onJump,initialKind="search"}:{conversationId:string;load:(id:string,kind:"search"|"files"|"references",query:string,cursor?:string)=>Promise<ChatHistoryPage>;onJump:(messageId:string)=>void;initialKind?:"search"|"files"|"references"}) {
 const [kind,setKind]=useState(initialKind),[q,setQ]=useState(""),[items,setItems]=useState<ChatHistoryItem[]>([]),[cursor,setCursor]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{let live=true;setItems([]);setCursor(null);setError("");if(kind==="search"&&q.trim().length<2){setBusy(false);return;}setBusy(true);const timer=setTimeout(()=>{void load(conversationId,kind,q).then(page=>{if(live){setItems(page.items);setCursor(page.nextCursor);}}).catch(e=>{if(live)setError(e.message);}).finally(()=>{if(live)setBusy(false);});},kind==="search"?250:0);return()=>{live=false;clearTimeout(timer);};},[conversationId,kind,q,load]);
 return <div className={styles.refFields}><AdminViewTabs label="Xem lại hội thoại" items={[{value:"search",label:"Tin nhắn"},{value:"files",label:"Tệp đã chia sẻ"},{value:"references",label:"Nghiệp vụ"}]} value={kind} onValueChange={setKind}/>
 {kind==="search"&&<label>Tìm trong hội thoại<input autoFocus value={q} maxLength={120} onChange={e=>setQ(e.target.value)} placeholder="Nội dung cần tìm…"/></label>}
 <p className={styles.hint}>Chỉ hiển thị nội dung trong phạm vi lịch sử bạn được xem.</p>
 <div className={styles.historyResults}>{items.map(item=><div key={item.id} className={styles.historyResult}><strong>{item.title}</strong><small>{item.subtitle} · {new Date(item.createdAt).toLocaleDateString("vi-VN")}</small><div>{item.url&&<a href={item.url} target="_blank" rel="noreferrer">Mở</a>}<AdminButton variant="contextual" onClick={()=>onJump(item.messageId)}>Đến tin nhắn</AdminButton></div></div>)}</div>
 {busy?<p role="status">Đang tải…</p>:!items.length?<p className={styles.hint}>{kind==="search"&&q.trim().length<2?"Nhập ít nhất 2 ký tự.":"Chưa có nội dung phù hợp."}</p>:null}
 {cursor&&<AdminButton variant="contextual" disabled={busy} onClick={()=>{setBusy(true);void load(conversationId,kind,q,cursor).then(page=>{setItems(current=>[...current,...page.items.filter(r=>!current.some(c=>c.id===r.id))]);setCursor(page.nextCursor);}).catch(e=>setError(e.message)).finally(()=>setBusy(false));}}>Xem thêm</AdminButton>}
 {error&&<p role="alert" className={styles.error}>{error}</p>}
 </div>;
}
