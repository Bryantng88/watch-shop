"use client";
import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {ArrowLeft,RefreshCw} from "lucide-react";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {AdminAvatarImage} from "@/domains/shared/ui/admin-design-contract/AdminAvatarImage";
import {ADMIN_CHAT_SURFACE_STYLE} from "@/domains/shared/ui/admin-design-contract/AdminChatSurface";
import {resolveMediaPreviewSrc} from "@/lib/media-profile";
import type {ChatReference} from "../shared/chat.types";
import type {ChatReferenceDetail} from "../shared/chat-reference-detail";
import styles from "./ChatReferenceMobileView.module.css";
const names={WATCH:"Đồng hồ",ORDER:"Đơn hàng",WORK:"Công việc",SERVICE:"Phiếu kỹ thuật"};
/** A separate phone reading surface, without mounting desktop business forms. */
export function ChatReferenceMobileView({reference,onClose}:{reference:ChatReference;onClose:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [data,setData]=useState<ChatReferenceDetail|null>(null),[error,setError]=useState(""),[revision,setRevision]=useState(0);
  useEffect(()=>{const node=dialog.current;node?.showModal();return()=>node?.close();},[]);
  useEffect(()=>{
    const controller=new AbortController();setData(null);setError("");
    const query=new URLSearchParams({referenceDetail:reference.type,referenceId:reference.id});
    void fetch(`/api/admin/internal-chat?${query}`,{cache:"no-store",signal:controller.signal}).then(async response=>{
      const value=await response.json();if(!response.ok)throw new Error(value.error||"Chưa tải được thông tin.");
      if(!controller.signal.aborted)setData(value);
    }).catch(reason=>{if(!controller.signal.aborted)setError(reason instanceof Error?reason.message:"Chưa tải được thông tin.");});
    return()=>controller.abort();
  },[reference.id,reference.type,revision]);
  const image=resolveMediaPreviewSrc(data?.imageUrl);
  return createPortal(<dialog ref={dialog} className={styles.view} style={ADMIN_CHAT_SURFACE_STYLE} aria-label={`Xem ${names[reference.type].toLowerCase()} trên điện thoại`} onCancel={event=>{event.preventDefault();onClose();}}>
    <header className={styles.header}><AdminButton variant="quiet" iconOnly aria-label="Quay lại cuộc trò chuyện" onClick={onClose}><ArrowLeft/></AdminButton><strong>{names[reference.type]}</strong></header>
    <main className={styles.content}>
      {!data&&!error&&<p role="status">Đang tải thông tin…</p>}
      {error&&<div role="alert"><p>{error}</p><AdminButton variant="secondary" onClick={()=>setRevision(value=>value+1)}><RefreshCw size={18}/>Thử lại</AdminButton></div>}
      {data&&<>
        <section className={styles.identity}>{image&&<span className={styles.image}><AdminAvatarImage src={image} fallback="Ảnh"/></span>}<h1>{data.reference.title}</h1></section>
        <dl className={styles.facts}>{data.facts.map(fact=><div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}</dl>
        {!!data.images?.length&&<section className={styles.items}><h2>{reference.type==="WORK"?"Ảnh đính kèm":"Hình ảnh"}</h2><div className={styles.gallery}>{data.images.map((image,index)=><a key={image.url} href={resolveMediaPreviewSrc(image.url)||undefined} target="_blank" rel="noopener noreferrer" aria-label={`Mở ảnh ${index+1}: ${image.label}`}><AdminAvatarImage src={resolveMediaPreviewSrc(image.url)||""} fallback="Ảnh"/></a>)}</div></section>}
        {data.items.length>0&&<section className={styles.items}><h2>{reference.type==="WORK"?"Đầu việc":"Sản phẩm & dịch vụ"}</h2><ul>{data.items.map((item,index)=><li key={index}>{item.imageUrl&&<span className={styles.itemImage}><AdminAvatarImage src={resolveMediaPreviewSrc(item.imageUrl)||""} fallback="Ảnh"/></span>}<div><span>{item.done===undefined?null:item.done?"✓ ":"○ "}{item.title}</span>{item.detail&&<small>{item.detail}</small>}</div></li>)}</ul>{data.items.length===20&&<p>Đang hiển thị tối đa 20 mục.</p>}</section>}
      </>}
    </main>
  </dialog>,document.body);
}
