"use client";
import {useEffect,useState} from "react";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import type {VaultTransferReview as Review} from "../shared/vault-transfer";
import styles from "./InternalChat.module.css";
export function VaultTransferReview({review}:{review:Review}){
 const [current,setCurrent]=useState(review),[busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>setCurrent(review),[review]);
 useEffect(()=>{
  if(current.status!=="APPROVED")return;
  const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;let attempts=0;
  async function poll(){try{const response=await fetch("/api/admin/internal-chat?vaultTransfer="+encodeURIComponent(review.id),{cache:"no-store",signal:controller.signal});const data=await response.json();if(!response.ok)throw Error(data.error||"Chưa kiểm tra được kết quả.");if(controller.signal.aborted)return;setCurrent(data);if(data.status==="APPROVED"&&++attempts<30)timer=setTimeout(()=>void poll(),2000);}catch(e){if(!controller.signal.aborted)setError((e as Error).message);}}
  timer=setTimeout(()=>void poll(),1000);return()=>{controller.abort();if(timer)clearTimeout(timer);};
 },[current.status,review.id]);
 async function approve(){if(busy)return;setBusy(true);setError("");try{const response=await fetch("/api/admin/internal-chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"approveVaultTransfer",id:review.id,reviewKey:current.reviewKey})});const data=await response.json();if(!response.ok)throw Error(data.error||"Chưa xác nhận được.");setCurrent(value=>({...value,status:"APPROVED"}));}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 return <div className={styles.refFields} onClick={e=>e.stopPropagation()}><strong>{current.label}</strong>
 {current.status==="PREPARED"&&<AdminButton disabled={busy} onClick={()=>void approve()}>{busy?"Đang xác nhận…":"Xác nhận đưa vào Media"}</AdminButton>}
 {current.status==="APPROVED"&&<small role="status">Đã xác nhận · Đang đưa ảnh vào Media…</small>}
 {current.status==="SUCCEEDED"&&<small role="status">Đã đưa vào Media · Bản gốc vẫn ở Kho riêng.</small>}
 {current.location&&<small className={styles.vaultLocation}>Thư mục trong “Tìm ảnh NAS”: <code>{current.location}</code></small>}
 {current.status==="FAILED"&&<><small>Chưa hoàn tất. Thử lại sẽ tiếp tục cùng yêu cầu.</small><AdminButton disabled={busy} onClick={()=>void approve()}>Thử lại</AdminButton></>}
 {error&&<p role="alert" className={styles.error}>{error}</p>}</div>;
}
