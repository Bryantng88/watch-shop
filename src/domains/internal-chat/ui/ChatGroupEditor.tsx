"use client";
import {useEffect,useState} from "react";
import {AdminViewTabs} from "@/domains/shared/ui/admin-design-contract/AdminViewTabs";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {AdminUserAvatar} from "@/domains/shared/ui/admin-design-contract/AdminUserAvatar";
import type {ChatGroupSettings,ChatPerson,ChatGroupEvent} from "../shared/chat.types";
import {ADMIN_PANEL} from "@/domains/shared/ui/admin-design-contract/AdminPanel";
import styles from "./InternalChat.module.css";
const actions:Record<string,string>={MIGRATED:"Giữ quyền thành viên từ trước nâng cấp",INITIALIZED:"Khởi tạo nhóm",RENAMED:"Đổi tên nhóm",ADDED:"Thêm thành viên",REMOVED:"Bỏ thành viên",HISTORY_CHANGED:"Đổi quyền xem lịch sử"};
export function ChatGroupEditor({group,people,userId,save,onSaved,loadAudit,onBusyChange}:{group:ChatGroupSettings;people:ChatPerson[];userId:string;save:(input:{conversationId:string;name:string;memberIds:string[];version:number;historyByUser?:Record<string,"FULL"|"FROM_JOIN">})=>Promise<void>;onSaved:()=>void;loadAudit:()=>Promise<ChatGroupEvent[]>;onBusyChange?:(busy:boolean)=>void}) {
 const [editingVersion]=useState(group.version);
 const [name,setName]=useState(group.name),[members,setMembers]=useState(group.memberIds.filter(id=>people.some(p=>p.id===id))),[history,setHistory]=useState<Record<string,"FULL"|"FROM_JOIN">>(Object.fromEntries((group.members||[]).map(m=>[m.userId,m.historyPolicy]))),[busy,setBusy]=useState(false),[error,setError]=useState(""),[events,setEvents]=useState<ChatGroupEvent[]|null>(null),[tab,setTab]=useState<"members"|"audit">("members");
 useEffect(()=>{onBusyChange?.(busy);return()=>onBusyChange?.(false);},[busy,onBusyChange]);
 async function submit(){if(busy)return;setBusy(true);setError("");try{await save({conversationId:group.id,name:name.trim(),memberIds:members,version:editingVersion,historyByUser:Object.fromEntries(members.map(id=>[id,history[id]||"FROM_JOIN"]))});onSaved();}catch(e){setError(e instanceof Error?e.message:"Chưa cập nhật được nhóm.");}finally{setBusy(false);}}
 return <div className={ADMIN_PANEL.form}>
 <AdminViewTabs label="Cài đặt nhóm" items={[{value:"members",label:"Thành viên & quyền"},{value:"audit",label:"Nhật ký thay đổi"}]} value={tab} onValueChange={value=>{setTab(value);if(value==="audit")void loadAudit().then(setEvents).catch(e=>setError(e.message));}}/>
 {tab==="members"?<>
 <label className={ADMIN_PANEL.field}>Tên nhóm<input value={name} maxLength={80} disabled={busy} onChange={e=>setName(e.target.value)}/></label>
 <p className={styles.hint}>Người mới hoặc được thêm lại mặc định chỉ xem tin từ lần tham gia đó. Chọn “Toàn bộ lịch sử” là cấp thêm quyền và được ghi nhật ký.</p>
 <fieldset className={styles.groupMembers} disabled={busy}><legend>Thành viên · {members.length}</legend>
 {people.filter(p=>p.active).map(person=>{const selected=members.includes(person.id),membership=group.members?.find(m=>m.userId===person.id);return <div className={styles.memberPolicyRow} key={person.id}>
 <label><input type="checkbox" aria-label={person.name+(person.id===userId?" · Bạn":"")} checked={selected} disabled={person.id===userId} onChange={e=>setMembers(current=>e.target.checked?[...current,person.id]:current.filter(id=>id!==person.id))}/><AdminUserAvatar user={person} size="sm"/><span>{person.name}{person.id===userId?" · Bạn":""}</span></label>
 {selected&&<label className={styles.memberPolicy}><span className={styles.srOnly}>Quyền lịch sử của {person.name}</span><select aria-label={"Quyền lịch sử của "+person.name} value={history[person.id]||"FROM_JOIN"} onChange={e=>setHistory(current=>({...current,[person.id]:e.target.value as "FULL"|"FROM_JOIN"}))}><option value="FROM_JOIN">Từ lúc tham gia</option><option value="FULL" disabled={!group.canGrantHistory&&membership?.historyPolicy!=="FULL"}>Toàn bộ lịch sử</option></select></label>}
 {selected&&membership&&membership.source==="ADMIN"&&<small className={styles.hint}>{"Tham gia "+new Date(membership.joinedAt).toLocaleDateString("vi-VN")}</small>}
 </div>;})}</fieldset>
 <p className={styles.hint}>Bỏ thành viên sẽ thu hồi quyền đọc, gửi và tải tệp của nhóm. Chuyển về “Từ lúc tham gia” sẽ bắt đầu lại từ thời điểm lưu thay đổi.</p>
 {editingVersion!==group.version&&<p role="alert">Nhóm vừa được cập nhật. Đóng và mở lại cài đặt để lấy bản mới trước khi lưu.</p>}
 <footer className={ADMIN_PANEL.actions}><AdminButton variant="primary" disabled={busy||!name.trim()||editingVersion!==group.version} onClick={()=>void submit()}>{busy?"Đang lưu…":"Lưu thay đổi"}</AdminButton></footer>
 </>:<div className={styles.auditList}>{events===null?<p role="status">Đang tải nhật ký…</p>:events.length?events.map(e=><div key={e.id}><strong>{actions[e.action]||"Cập nhật nhóm"}{e.subjectName?" · "+e.subjectName:""}</strong><small>{e.actorName} · {new Date(e.createdAt).toLocaleString("vi-VN")}{e.details&&typeof e.details==="object"&&("historyPolicy" in e.details||"newPolicy" in e.details)?" · "+(("newPolicy" in e.details?e.details.newPolicy:(e.details as {historyPolicy?:unknown}).historyPolicy)==="FULL"?"Toàn bộ lịch sử":"Từ lúc tham gia"):""}</small></div>):<p className={styles.hint}>Chưa có thay đổi được ghi nhận.</p>}</div>}
 {error&&<p role="alert" className={styles.error}>{error}</p>}
 </div>;
}
