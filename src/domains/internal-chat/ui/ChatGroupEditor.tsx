"use client";
import { useState } from "react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import type { ChatGroupSettings, ChatPerson } from "../shared/chat.types";
import styles from "./InternalChat.module.css";
export function ChatGroupEditor({ group, people, userId, save, onSaved }: {
 group: ChatGroupSettings; people: ChatPerson[]; userId: string;
 save: (input: { conversationId: string; name: string; memberIds: string[]; version: number }) => Promise<void>;
 onSaved: () => void;
}) {
 const [name,setName]=useState(group.name),[members,setMembers]=useState(group.memberIds.filter(id => people.some(p => p.id === id))),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function submit() {
   if(busy) return; setBusy(true);setError("");
   try { await save({conversationId:group.id,name:name.trim(),memberIds:members,version:group.version});onSaved(); }
   catch(e){setError(e instanceof Error?e.message:"Chưa cập nhật được nhóm.");}finally{setBusy(false);}
 }
 return <div className={styles.refFields}>
   <label>Tên nhóm<input value={name} maxLength={80} disabled={busy} onChange={e=>setName(e.target.value)} /></label>
   <fieldset className={styles.groupMembers} disabled={busy}><legend>Thành viên · {members.length}</legend>
   {people.filter(p=>p.active).map(p=><label key={p.id}><input type="checkbox" checked={members.includes(p.id)} disabled={p.id===userId} onChange={e=>setMembers(current=>e.target.checked?[...current,p.id]:current.filter(id=>id!==p.id))} /><span>{p.name}{p.id===userId?" · Bạn":""}</span></label>)}
   </fieldset>
   {error&&<p role="alert" className={styles.error}>{error}</p>}
   <div className={styles.groupActions}><AdminButton disabled={busy||!name.trim()} onClick={()=>void submit()}>{busy?"Đang lưu…":"Lưu thay đổi"}</AdminButton></div>
 </div>;
}
