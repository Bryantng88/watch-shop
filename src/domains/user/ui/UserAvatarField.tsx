"use client";
import {useEffect,useRef,useState} from "react";
import {ImagePlus} from "lucide-react";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {AdminUserAvatar} from "@/domains/shared/ui/admin-design-contract/AdminUserAvatar";
import {USER_AVATAR_ACCEPT,USER_AVATAR_MAX_BYTES,USER_AVATAR_TYPES} from "../shared/user-avatar";
import styles from "./UserAvatarField.module.css";
export function UserAvatarField({name,avatarUrl,file,disabled,onChange}:{name:string;avatarUrl?:string|null;file?:File|null;disabled:boolean;onChange:(value:{avatarUrl?:string|null;avatarFile:File|null})=>void}){
 const input=useRef<HTMLInputElement>(null),[preview,setPreview]=useState<string|null>(null),[error,setError]=useState("");
 useEffect(()=>{if(!file){setPreview(null);return;}const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url);},[file]);
 return <div className={styles.field}><AdminUserAvatar user={{name,avatarUrl:preview||avatarUrl}} size="lg" className={styles.avatar}/><div><span className={styles.label}>Ảnh đại diện</span><div className={styles.actions}><AdminButton type="button" variant="quiet" density="compact" disabled={disabled} onClick={()=>input.current?.click()}><ImagePlus size={16}/> {avatarUrl||file?"Thay ảnh":"Tải ảnh lên"}</AdminButton>{(avatarUrl||file)&&<AdminButton type="button" variant="quiet" density="compact" disabled={disabled} onClick={()=>{setError("");onChange({avatarUrl:null,avatarFile:null});}}>Bỏ ảnh</AdminButton>}</div><input ref={input} type="file" accept={USER_AVATAR_ACCEPT} hidden aria-label="Chọn ảnh đại diện" disabled={disabled} onChange={event=>{const next=event.target.files?.[0];event.target.value="";if(!next)return;if(!(USER_AVATAR_TYPES as readonly string[]).includes(next.type)){setError("Chọn ảnh JPG, PNG hoặc WebP.");return;}if(next.size>USER_AVATAR_MAX_BYTES){setError("Ảnh đại diện tối đa 5 MB.");return;}setError("");onChange({avatarFile:next});}}/><small className={styles.hint}>{file?file.name:"JPG, PNG hoặc WebP · tối đa 5 MB"}</small>{error&&<p role="alert" className={styles.error}>{error}</p>}</div></div>;
}
