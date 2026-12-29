"use client";
import {useState} from "react";
import {useRouter,useSearchParams} from "next/navigation";
import {AdminManagementSection,ADMIN_MANAGEMENT_STYLE} from "../admin-design-contract/AdminManagement";
import {AdminButton} from "../admin-design-contract/AdminButton";
import {SystemIdentityIcon,SYSTEM_IDENTITY_ICONS,type SystemIdentityIconId,type SystemIconVariant} from "./SystemIdentityIcon";
import {SYSTEM_ICON_PLACEMENTS,SYSTEM_ICON_VARIANTS} from "./system-icon-placements";
import {SYSTEM_WORKSPACE_ICONS} from "./system-workspace-icons";
import {AdminWorkspaceHeader,AdminWorkspaceHeading} from "../admin-design-contract/AdminWorkspaceHeading";
import {AndroidNotificationBadge} from "./AndroidNotificationBadge";
import styles from "./SystemIconLibrary.module.css";
/** URL-addressable design review, with explicit destination and placement constraints. */
export function SystemIconLibrary(){
 const params=useSearchParams(),router=useRouter();
 const placement=SYSTEM_ICON_PLACEMENTS.find(p=>p.id===params.get("placement"))||SYSTEM_ICON_PLACEMENTS.find(p=>p.id==="conversation")!;
 const available=SYSTEM_IDENTITY_ICONS.filter(i=>placement.iconIds.includes(i.id));
 const selected=available.find(i=>i.id===params.get("icon"))||available[0];
 const requested=params.get("variant") as SystemIconVariant;
 const variant=placement.allowed.includes(requested)?requested:placement.recommended;
 const [copied,setCopied]=useState(false),[error,setError]=useState("");
 function choose(id:SystemIdentityIconId,place=placement.id,style=variant){setCopied(false);setError("");const target=SYSTEM_ICON_PLACEMENTS.find(p=>p.id===place)!;const safe=target.allowed.includes(style)?style:target.recommended;const targetIcon=target.iconIds.includes(id)?id:target.iconIds[0];router.replace(`/admin/system/icons?icon=${targetIcon}&placement=${place}&variant=${safe}`,{scroll:false});}
 async function share(){try{await navigator.clipboard.writeText(window.location.href);setCopied(true);setError("");}catch{setError("Chưa sao chép được liên kết. Bạn có thể sao chép địa chỉ trang.");}}
 return <AdminManagementSection title="Thư viện icon" description="Chọn nơi sử dụng, so sánh cách thể hiện rồi duyệt mẫu trong đúng ngữ cảnh.">
 <div className={styles.flow} style={ADMIN_MANAGEMENT_STYLE}>
 <label className={styles.field}><strong>Nơi sử dụng</strong><select value={placement.id} onChange={e=>choose(selected.id,e.target.value)}>{SYSTEM_ICON_PLACEMENTS.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
 <div><p className={styles.description}>{placement.surfaces}</p><p className={styles.meta}>{placement.note}</p></div>
 {placement.id==="android-badge"?<AndroidNotificationBadge/>:<>
 {placement.iconLevel===3?<section aria-label="Icon level 3"><h3 className={styles.sectionTitle}>Level 3 · Nét màu, nền trong suốt</h3><p className={styles.meta}>Nhận diện nhóm đối tượng. Level 1 dùng nền tròn cho công cụ chính; level 2 dùng nét trung tính cho thao tác phẳng.</p></section>:<>
 <section aria-label="So sánh ba phương án"><h3 className={styles.sectionTitle}>Cách thể hiện</h3><div className={styles.variants}>{SYSTEM_ICON_VARIANTS.map(v=>{const allowed=placement.allowed.includes(v.id);return <AdminButton variant="contextual" key={v.id} className={styles.variant} aria-pressed={variant===v.id} disabled={!allowed} onClick={()=>choose(selected.id,placement.id,v.id)}><SystemIdentityIcon iconId={selected.id} variant={v.id} size={44}/><strong>{v.label}</strong><small>{v.description}</small><span>{!allowed?"Không dùng tại vị trí này":placement.recommended===v.id?"Khuyên dùng":variant===v.id?"Đang chọn":"Chọn phương án"}</span></AdminButton>;})}</div></section>
 </>}
 {placement.id==="workspace-header"?<section aria-label="Xem trước header phân hệ"><AdminWorkspaceHeader><AdminWorkspaceHeading iconId={selected.id}>{selected.label}</AdminWorkspaceHeading></AdminWorkspaceHeader><p className={styles.meta}>Đang áp dụng · Nền màu · 32px</p></section>:<section className={styles.preview} aria-label="Xem trước tại vị trí đã chọn"><SystemIdentityIcon iconId={selected.id} variant={variant} iconLevel={placement.iconLevel} size={placement.iconLevel===3?24:placement.id==="mobile-nav"?28:44}/><div><h3>{selected.label}</h3><p>{placement.label}</p><span className={styles.meta}>{placement.iconLevel===3?"Đang dùng thực tế: Level 3 · Nét màu":placement.id==="conversation"&&selected.id==="notification"?"Đang dùng thực tế: Nền màu":placement.id==="mobile-nav"?"Quy chuẩn hiện tại: Nét đơn giản":"Mẫu đề xuất · chờ áp dụng theo màn hình"}</span></div></section>}
 {placement.id==="workspace-header"&&<section aria-label="Các trang đang sử dụng"><h3 className={styles.sectionTitle}>Các trang đang sử dụng</h3><div className={styles.placements}>{SYSTEM_WORKSPACE_ICONS.filter(item=>item.iconId===selected.id).map(item=><a key={item.path} href={item.path}>{item.label}</a>)}</div></section>}
 <div className={styles.grid} role="group" aria-label="Chọn phân hệ">{available.map(icon=><AdminButton variant="contextual" key={icon.id} type="button" className={styles.option} aria-pressed={selected.id===icon.id} onClick={()=>choose(icon.id)}><SystemIdentityIcon iconId={icon.id} variant={variant} iconLevel={placement.iconLevel} size={placement.iconLevel===3?24:44}/><span><strong>{icon.label}</strong><small>{icon.description}</small></span><span className={styles.selected}>{selected.id===icon.id?"Đã chọn":"Chọn"}</span></AdminButton>)}</div>
 </>}
 <section aria-label="Phạm vi áp dụng"><h3 className={styles.sectionTitle}>Bản đồ sử dụng</h3><div className={styles.placements}>{SYSTEM_ICON_PLACEMENTS.map(p=><div key={p.id}><strong>{p.label}</strong><span>{p.surfaces}</span><small>{p.iconLevel===3?"Level 3 · Nét màu":p.id==="android-badge"?"PNG đơn sắc trong suốt · Cần kiểm tra Android thật":SYSTEM_ICON_VARIANTS.find(v=>v.id===p.recommended)?.label} · {p.iconLevel===3?"Đã áp dụng trên dòng Công việc và Thông báo":p.id==="android-badge"?"Trường badge của Web Push":p.id==="workspace-header"?"Đã áp dụng trên header phân hệ":p.id==="desktop-sidebar"?"Đã áp dụng trên menu phân hệ web":p.id==="conversation"?"Đã áp dụng cho Thông báo":p.id==="mobile-nav"?"Giữ bộ icon điều hướng hiện tại":"Đề xuất cho các màn hình phù hợp"}</small></div>)}</div></section>
 <p className={styles.meta}>Tìm kiếm, quay lại, sửa, xóa và các thao tác luôn dùng icon nét. Màu badge dành cho trạng thái thông báo. Header phân hệ dùng Nền màu theo bản đồ chung; lựa chọn xem mẫu ở đây lưu trong liên kết, không thay đổi cấu hình đang áp dụng.</p>
 <div className={styles.actions}><AdminButton variant="secondary" onClick={()=>void share()}>Sao chép liên kết mẫu</AdminButton>{copied&&<span role="status">Đã sao chép mẫu gồm phân hệ, nơi sử dụng và cách thể hiện.</span>}{error&&<span role="alert">{error}</span>}</div>
 </div></AdminManagementSection>;
}
