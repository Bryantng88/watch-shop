"use client";
import {useEffect,useRef,useState} from "react";
import Image from "next/image";
import {Camera,Upload,FileText} from "lucide-react";
import {AdminButton,AdminAnchorAction} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import styles from "./InternalChat.module.css";
type VaultFile={id:string;name:string;mimeType:string;size:number;ready:boolean;createdAt:string;url:string};
type Overview={manageStorageHref?:string;quotaBytes:number;usedBytes:number;total:number;items:VaultFile[];nextCursor:string|null};
const size=(bytes:number)=>new Intl.NumberFormat("vi-VN",{maximumFractionDigits:1}).format(bytes/1048576)+" MB";
async function request<T>(url:string,init?:RequestInit):Promise<T>{const response=await fetch(url,{...init,cache:"no-store"});const data=await response.json();if(!response.ok)throw new Error(data.error||"Chưa tải được Kho riêng.");return data;}
export function PersonalVaultPanel(){
 const [data,setData]=useState<Overview|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[retry,setRetry]=useState<{file:File;id:string}|null>(null);
 const resumeId=useRef<string|undefined>(undefined);
 const input=useRef<HTMLInputElement>(null),camera=useRef<HTMLInputElement>(null),alive=useRef(true);
 async function load(cursor?:string){try{const result=await request<Overview>("/api/admin/internal-chat/vault"+(cursor?"?cursor="+encodeURIComponent(cursor):""));if(alive.current)setData(previous=>cursor&&previous?{...result,items:[...previous.items,...result.items]}:result);}catch(e){if(alive.current)setError((e as Error).message);}}
 useEffect(()=>{alive.current=true;void load();return()=>{alive.current=false;};},[]);
 async function upload(file:File,id=crypto.randomUUID()){
  if(busy)return;setBusy(true);setError("");setRetry({file,id});
  try{const form=new FormData();form.set("file",file);form.set("uploadId",id);await request("/api/admin/internal-chat/vault",{method:"POST",body:form});setRetry(null);await load();}catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <div className={styles.vaultPanel}>
 <p className={styles.hint}>Chỉ bạn xem được tệp trong Kho riêng. Tệp không tự xóa theo thời gian.</p>
 {data&&<><strong>{size(data.usedBytes)} / {size(data.quotaBytes)}</strong><progress aria-label="Dung lượng đã sử dụng" value={data.usedBytes} max={Math.max(data.quotaBytes,1)}/><small className={styles.hint}>{data.total} tệp · {data.quotaBytes===0?(data.manageStorageHref?"Bạn chưa cấp dung lượng cho tài khoản này.":"Nhờ Admin cấp dung lượng để upload."):"Dung lượng do Admin quản lý."}</small></>}
 {data?.manageStorageHref&&<AdminAnchorAction variant="quiet" href={data.manageStorageHref}>Cấp / đổi dung lượng Kho riêng</AdminAnchorAction>}
 <div className={styles.vaultActions}><AdminButton disabled={busy||!data?.quotaBytes} onClick={()=>camera.current?.click()}><Camera/>Chụp ảnh</AdminButton><AdminButton disabled={busy||!data?.quotaBytes} onClick={()=>{resumeId.current=undefined;input.current?.click();}}><Upload/>{busy?"Đang tải lên…":"Thêm ảnh / tệp"}</AdminButton></div>
 <input ref={camera} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className={styles.hiddenFileInput} hidden onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void upload(file);}}/>
 <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,.pdf,.docx,.xlsx" className={styles.hiddenFileInput} hidden onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void upload(file,resumeId.current);resumeId.current=undefined;}}/>
 {error&&<p role="alert" className={styles.error}>{error}</p>}{retry&&!busy&&<AdminButton onClick={()=>void upload(retry.file,retry.id)}>Thử tải lại</AdminButton>}
 {!data&&!error&&<p role="status">Đang tải Kho riêng…</p>}
 {data?.items.map(file=><div className={styles.readPerson} key={file.id}>{file.ready&&file.mimeType.startsWith("image/")?<Image src={file.url+"?inline=1"} alt={file.name} width={64} height={64} unoptimized style={{objectFit:"cover",borderRadius:8}}/>:<FileText aria-hidden="true"/>}<div><strong>{file.name}</strong><small>{size(file.size)} · {new Date(file.createdAt).toLocaleDateString("vi-VN")}</small>{file.ready?<AdminAnchorAction variant="quiet" density="compact" href={file.url} download>Tải xuống</AdminAnchorAction>:<AdminButton disabled={busy} onClick={()=>{resumeId.current=file.id;input.current?.click();}}>Thử tải lại tệp</AdminButton>}</div></div>)}
 {data&&!data.total&&<p className={styles.hint}>Ảnh và tài liệu bạn lưu sẽ xuất hiện ở đây.</p>}
 {data?.nextCursor&&<AdminButton disabled={busy} onClick={()=>void load(data.nextCursor!)}>Xem thêm</AdminButton>}
 </div>;
}
