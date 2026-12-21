"use client";
import {useEffect,useId,useRef,type CSSProperties,type ReactNode} from "react";
import {createPortal} from "react-dom";
import {X} from "lucide-react";
import {AdminButton} from "./AdminButton";
import styles from "./AdminPanel.module.css";
export {styles as ADMIN_PANEL};
export type AdminPanelProps={title:string;children:ReactNode;onClose:()=>void;footer?:ReactNode;leading?:ReactNode;description?:ReactNode;busy?:boolean;layout?:"content"|"workspace"|"media";dismissOnBackdrop?:boolean;closeLabel?:string};
/** Feedback gets its own full-width line; actions retain their touch targets. */
export function AdminPanelFooter({feedback,children}:{feedback?:ReactNode;children:ReactNode}){
 return <div className={styles.footerContent}>{feedback&&<div>{feedback}</div>}<div className={styles.footerActions}>{children}</div></div>;
}
/** Shared native dialog: compact bottom sheet or full-screen workspace on phones. */
export function AdminPanel({title,children,onClose,footer,leading,description,busy=false,layout="content",dismissOnBackdrop=false,closeLabel="Đóng hộp thoại"}:AdminPanelProps){
 const dialog=useRef<HTMLDialogElement>(null),titleId=useId(),descriptionId=useId();
 useEffect(()=>{const node=dialog.current;if(!node)return;const previous=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow;document.body.style.overflow="hidden";node.showModal();const viewport=window.visualViewport;const measure=()=>{node.style.setProperty('--admin-panel-viewport',`${viewport?.height||window.innerHeight}px`);node.style.setProperty('--admin-panel-bottom',`${Math.max(0,window.innerHeight-(viewport?viewport.height+viewport.offsetTop:window.innerHeight))}px`);};measure();viewport?.addEventListener('resize',measure);viewport?.addEventListener('scroll',measure);return()=>{viewport?.removeEventListener('resize',measure);viewport?.removeEventListener('scroll',measure);node.close();document.body.style.overflow=overflow;requestAnimationFrame(()=>{if(previous?.isConnected)previous.focus({preventScroll:true});});};},[]);
 if(typeof document==="undefined")return null;
 return createPortal(<dialog ref={dialog} className={styles.surface} data-layout={layout} aria-modal="true" aria-labelledby={titleId} aria-describedby={description?descriptionId:undefined} aria-busy={busy||undefined} style={{'--admin-panel-max-width':layout==="media"?'1200px':layout==="workspace"?'800px':'672px'} as CSSProperties} onPointerDown={event=>event.stopPropagation()} onMouseDown={event=>event.stopPropagation()} onKeyDown={event=>{if(event.key==="Escape")event.stopPropagation();}} onCancel={event=>{event.stopPropagation();event.preventDefault();if(!busy)onClose();}} onClick={event=>{event.stopPropagation();if(!busy&&dismissOnBackdrop&&event.target===event.currentTarget)onClose();}}>
 <header className={styles.header}>{leading}<div className={styles.heading}><h2 id={titleId}>{title}</h2>{description&&<div id={descriptionId} className={styles.description}>{description}</div>}</div><AdminButton iconOnly variant="contextual" type="button" aria-label={closeLabel} disabled={busy} onClick={onClose} className={styles.close}><X aria-hidden="true"/></AdminButton></header>
 <div className={`${styles.body} ${layout==="media"?styles.mediaBody:""}`}>{children}</div>
 {footer&&<footer className={styles.footer}>{footer}</footer>}
 </dialog>,document.body);
}
