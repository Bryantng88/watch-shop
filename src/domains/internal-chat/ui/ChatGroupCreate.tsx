"use client";
import {useEffect,useRef,useState} from "react";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {AdminUserAvatar} from "@/domains/shared/ui/admin-design-contract/AdminUserAvatar";
import type {ChatPerson} from "../shared/chat.types";
import {ADMIN_PANEL} from "@/domains/shared/ui/admin-design-contract/AdminPanel";
import styles from "./InternalChat.module.css";
export function ChatGroupCreate({people,userId,save,onSaved,onBusyChange}:{people:ChatPerson[];userId:string;save:(input:{requestId:string;name:string;memberIds:string[]})=>Promise<void>;onSaved:()=>void;onBusyChange?:(busy:boolean)=>void}) {
 const requestId=useRef(crypto.randomUUID());
 const [name,setName]=useState(""),[members,setMembers]=useState<string[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{onBusyChange?.(busy);return()=>onBusyChange?.(false);},[busy,onBusyChange]);
 return <form className={ADMIN_PANEL.form} onSubmit={event=>{event.preventDefault();if(busy)return;setBusy(true);setError("");void save({requestId:requestId.current,name:name.trim(),memberIds:members}).then(onSaved).catch(e=>setError(e.message)).finally(()=>setBusy(false));}}>
 <label className={ADMIN_PANEL.field}>Tên nhóm<input placeholder="Ví dụ: Vận hành Vintic" value={name} maxLength={80} required disabled={busy} onChange={e=>setName(e.target.value)}/></label>
 <fieldset className={styles.groupMembers} disabled={busy}><legend>Thêm thành viên</legend>{people.filter(p=>p.active&&p.id!==userId).map(person=><label key={person.id}><input type="checkbox" checked={members.includes(person.id)} onChange={e=>setMembers(ids=>e.target.checked?[...ids,person.id]:ids.filter(id=>id!==person.id))}/><AdminUserAvatar user={person} size="sm"/>{person.name}</label>)}{!people.some(p=>p.active&&p.id!==userId)&&<p className={ADMIN_PANEL.help}>Chưa có thành viên khác để thêm.</p>}</fieldset>
 <p className={ADMIN_PANEL.help}>Bạn là người quản lý nhóm. Thành viên mới mặc định xem tin từ lúc tham gia.</p>
 {error&&<p role="alert" className={styles.error}>{error}</p>}
 <footer className={ADMIN_PANEL.actions}><AdminButton variant="primary" type="submit" disabled={busy||!name.trim()}>{busy?"Đang tạo…":"Tạo nhóm"}</AdminButton></footer>
 </form>;
}
