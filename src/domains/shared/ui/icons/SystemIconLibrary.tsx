"use client";
import {useState} from "react";
import {useRouter,useSearchParams} from "next/navigation";
import {AdminManagementSection,ADMIN_MANAGEMENT_STYLE} from "../admin-design-contract/AdminManagement";
import {AdminButton} from "../admin-design-contract/AdminButton";
import {SystemIdentityIcon,SYSTEM_IDENTITY_ICONS,type SystemIdentityIconId} from "./SystemIdentityIcon";
import styles from "./SystemIconLibrary.module.css";
/** A shared catalogue/selection surface. The URL identifies the chosen design for review. */
export function SystemIconLibrary(){
 const params=useSearchParams(),router=useRouter();
 const requested=params.get("icon"),selected=SYSTEM_IDENTITY_ICONS.find(i=>i.id===requested)||SYSTEM_IDENTITY_ICONS[0];
 const [copied,setCopied]=useState(false),[error,setError]=useState("");
 function choose(id:SystemIdentityIconId){setCopied(false);setError("");router.replace(`/admin/system/icons?icon=${id}`,{scroll:false});}
 async function share(){try{await navigator.clipboard.writeText(window.location.href);setCopied(true);setError("");}catch{setError("Chưa sao chép được liên kết. Bạn có thể sao chép địa chỉ trang.");}}
 return <AdminManagementSection title="Thư viện icon" description="Bộ nhận diện dùng chung: nền màu theo phân hệ, biểu tượng trắng và hình tròn thống nhất.">
 <div className={styles.flow} style={ADMIN_MANAGEMENT_STYLE}>
 <div className={styles.preview} aria-live="polite"><SystemIdentityIcon iconId={selected.id} size={64}/><div><h3>{selected.label}</h3><p>{selected.description}</p><span className={styles.meta}>Mẫu đang chọn · Xem trước 28 / 44 / 64 px</span><div className={styles.sizes}>{[28,44].map(size=><SystemIdentityIcon key={size} iconId={selected.id} size={size}/>)}</div></div></div>
 <div className={styles.grid} role="group" aria-label="Chọn mẫu icon">{SYSTEM_IDENTITY_ICONS.map(icon=><AdminButton variant="contextual" key={icon.id} type="button" className={styles.option} aria-pressed={selected.id===icon.id} onClick={()=>choose(icon.id)}><SystemIdentityIcon iconId={icon.id} size={44}/><span><strong>{icon.label}</strong><small>{icon.description}</small></span><span className={styles.selected}>{selected.id===icon.id?"Đã chọn":"Chọn"}</span></AdminButton>)}</div>
 <div className={styles.actions}><AdminButton variant="secondary" onClick={()=>void share()}>Sao chép liên kết mẫu</AdminButton>{copied&&<span role="status">Đã sao chép liên kết mẫu {selected.label}.</span>}{error&&<span role="alert">{error}</span>}</div>
 <p className={styles.meta}>Chọn mẫu để duyệt và chia sẻ trước khi áp dụng vào từng màn hình. Icon thao tác như tìm kiếm, quay lại, sửa và xóa tiếp tục dùng nét mảnh. Thông báo đang sử dụng mẫu trong thư viện này.</p>
 </div></AdminManagementSection>;
}
