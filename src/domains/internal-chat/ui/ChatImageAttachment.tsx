"use client";
import {useState} from "react";
import {createPortal} from "react-dom";
import Image from "next/image";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {AdminImagePreviewDialog} from "@/domains/shared/ui/media/AdminImagePreviewDialog";
import styles from "./InternalChat.module.css";

/** Keep the authorized file endpoint for both preview and explicit download. */
export function ChatImageAttachment({file}:{file:{url:string;name:string}}) {
 const [open,setOpen]=useState(false);
 const src=`${file.url}${file.url.includes("?")?"&":"?"}inline=1`;
 return <>
  <AdminButton type="button" variant="contextual" className={styles.photo} aria-label={`Xem ${file.name}`} onClick={event=>{event.stopPropagation();setOpen(true);}}>
   <Image src={src} loading="lazy" alt={file.name} width={220} height={200} unoptimized/>
  </AdminButton>
  {open&&createPortal(<AdminImagePreviewDialog src={src} name={file.name} downloadHref={file.url} onClose={()=>setOpen(false)}/>,document.body)}
 </>;
}
