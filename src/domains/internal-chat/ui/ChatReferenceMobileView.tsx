"use client";
import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {ArrowLeft,ChevronLeft,ChevronRight,ImageIcon,RefreshCw,ZoomIn} from "lucide-react";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {AdminAvatarImage} from "@/domains/shared/ui/admin-design-contract/AdminAvatarImage";
import {ADMIN_CHAT_SURFACE_STYLE} from "@/domains/shared/ui/admin-design-contract/AdminChatSurface";
import {resolveMediaPreviewSrc} from "@/lib/media-profile";
import type {ChatReference} from "../shared/chat.types";
import type {ChatReferenceDetail} from "../shared/chat-reference-detail";
import styles from "./ChatReferenceMobileView.module.css";
const names={WATCH:"Đồng hồ",ORDER:"Đơn hàng",WORK:"Công việc",SERVICE:"Phiếu kỹ thuật"};
const itemNames={WATCH:"Thông tin liên quan",ORDER:"Sản phẩm & dịch vụ",WORK:"Đầu việc",SERVICE:"Hạng mục kỹ thuật"};
function Facts({facts}:{facts:ChatReferenceDetail["facts"]}){
  return <dl className={styles.facts}>{facts.map(fact=><div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}</dl>;
}
/** A separate phone reading surface, without mounting desktop business forms. */
export function ChatReferenceMobileView({reference,onClose}:{reference:ChatReference;onClose:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [data,setData]=useState<ChatReferenceDetail|null>(null),[error,setError]=useState(""),[revision,setRevision]=useState(0);
  const [selected,setSelected]=useState(0),[zoom,setZoom]=useState(false);
  useEffect(()=>{const node=dialog.current;node?.showModal();return()=>node?.close();},[]);
  useEffect(()=>{
    const controller=new AbortController();setData(null);setError("");setSelected(0);setZoom(false);
    const query=new URLSearchParams({referenceDetail:reference.type,referenceId:reference.id});
    void fetch(`/api/admin/internal-chat?${query}`,{cache:"no-store",signal:controller.signal}).then(async response=>{
      const value=await response.json();if(!response.ok)throw new Error(value.error||"Chưa tải được thông tin.");
      if(!controller.signal.aborted)setData(value);
    }).catch(reason=>{if(!controller.signal.aborted)setError(reason instanceof Error?reason.message:"Chưa tải được thông tin.");});
    return()=>controller.abort();
  },[reference.id,reference.type,revision]);
  const photos=Array.from(new Map([
    ...(data?.imageUrl?[{url:data.imageUrl,label:data.reference.title}]:[]),
    ...(data?.images||[]),
  ].map(image=>({url:resolveMediaPreviewSrc(image.url),label:image.label})).filter((image):image is {url:string;label:string}=>Boolean(image.url)).map(image=>[image.url,image])).values());
  const active=photos[Math.min(selected,Math.max(0,photos.length-1))];
  const back=()=>zoom?setZoom(false):onClose();
  const photoGallery=active&&(<section className={styles.gallery} aria-label={reference.type==="WORK"?"Ảnh đính kèm":"Hình ảnh"}>
          {reference.type==="WORK"&&<h2>Ảnh đính kèm</h2>}
          <AdminButton type="button" variant="quiet" className={styles.hero} onClick={()=>setZoom(true)} aria-label={`Phóng to ảnh ${selected+1}`}><AdminAvatarImage src={active.url} alt={active.label} fallback={<ImageIcon/>}/><span className={styles.zoomHint}><ZoomIn size={16}/>{photos.length>1?`${selected+1} / ${photos.length}`:"Xem ảnh"}</span></AdminButton>
          {photos.length>1&&<div className={styles.thumbnails}>{photos.map((photo,index)=><AdminButton type="button" variant="quiet" key={photo.url} aria-label={`Chọn ảnh ${index+1}`} aria-pressed={selected===index} onClick={()=>setSelected(index)}><AdminAvatarImage src={photo.url} fallback={<ImageIcon/>}/></AdminButton>)}</div>}
        </section>);
  return createPortal(<dialog ref={dialog} className={styles.view} style={ADMIN_CHAT_SURFACE_STYLE} aria-label={`Xem ${names[reference.type].toLowerCase()} trên điện thoại`} onCancel={event=>{event.preventDefault();back();}}>
    <header className={styles.header}><AdminButton variant="quiet" iconOnly aria-label={zoom?"Đóng ảnh phóng lớn":"Quay lại cuộc trò chuyện"} onClick={back}><ArrowLeft/></AdminButton><strong>{zoom?`Ảnh ${selected+1} / ${photos.length}`:names[reference.type]}</strong></header>
    {zoom&&active?<section className={styles.zoom} aria-label="Ảnh phóng lớn">
      <AdminAvatarImage src={active.url} alt={active.label} fallback="Không tải được ảnh"/>
      {photos.length>1&&<div className={styles.zoomControls}><AdminButton variant="quiet" iconOnly aria-label="Ảnh trước" disabled={selected===0} onClick={()=>setSelected(value=>value-1)}><ChevronLeft/></AdminButton><span>{selected+1} / {photos.length}</span><AdminButton variant="quiet" iconOnly aria-label="Ảnh tiếp theo" disabled={selected===photos.length-1} onClick={()=>setSelected(value=>value+1)}><ChevronRight/></AdminButton></div>}
    </section>:<main className={styles.content}>
      {!data&&!error&&<div className={styles.loading} role="status"><div/><p>Đang tải thông tin…</p></div>}
      {error&&<div className={styles.error} role="alert"><p>{error}</p><AdminButton variant="secondary" onClick={()=>setRevision(value=>value+1)}><RefreshCw size={18}/>Thử lại</AdminButton></div>}
      {data&&<>
        {reference.type!=="WORK"&&photoGallery}
        <section className={styles.identity}>
          {(data.code||data.status)&&<div className={styles.identityMeta}>{data.code&&<span className={styles.code}>{data.code}</span>}{data.status&&<span className={styles.status}>{data.status}</span>}</div>}
          <h1>{data.reference.title}</h1>
          {data.amount&&<div className={styles.amount}><span>{data.amount.label}</span><strong>{data.amount.value}</strong></div>}
        </section>
        {data.facts.length>0&&<section className={styles.section}><h2>Thông tin chính</h2><Facts facts={data.facts}/></section>}
        {data.sections?.map(section=><section key={section.title} className={styles.section}><h2>{section.title}</h2><Facts facts={section.facts}/></section>)}
        {data.items.length>0&&<section className={styles.section}><div className={styles.sectionTitle}><h2>{itemNames[reference.type]}</h2><span>{data.items.length}{data.items.length===20?"+":""} mục</span></div><ul className={styles.items}>{data.items.map((item,index)=><li key={index}>{item.imageUrl&&<span className={styles.itemImage}><AdminAvatarImage src={resolveMediaPreviewSrc(item.imageUrl)||""} fallback={<ImageIcon/>}/></span>}<div><span className={styles.itemTitle}>{item.done===undefined?null:item.done?"✓ ":"○ "}{item.title}</span>{item.detail&&<small>{item.detail}</small>}</div></li>)}</ul>{data.items.length===20&&<p className={styles.limit}>Đang hiển thị tối đa 20 mục.</p>}</section>}
        {reference.type==="WORK"&&photoGallery}
      </>}
    </main>}
  </dialog>,document.body);
}
