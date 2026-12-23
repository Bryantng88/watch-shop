"use client";
import {createContext,isValidElement,useCallback,useContext,useEffect,useLayoutEffect,useMemo,useId,useRef,useState,type ReactNode,type RefObject} from "react";
import {createPortal} from "react-dom";
import {Search,X,MoreHorizontal} from "lucide-react";
import {AdminRowActionMenu,type AdminRowMenuAction} from "./AdminRowActionMenu";
import {AdminLinkAction} from "./AdminLinkAction";
import {AdminButton} from "./AdminButton";
import {ADMIN_OPERATION_LIST,ADMIN_OPERATION_LIST_STYLE} from "./AdminOperationList";
import {ADMIN_UI_FOUNDATION as F} from "./admin-ui.foundation";
import styles from "./AdminWorkspaceChrome.module.css";

type CreateLink={href:string;label:string};
const EMPTY_LINKS:CreateLink[]=[];
const CreationPolicy=createContext<{links:CreateLink[];trading:boolean}|null>(null);
export function AdminWorkspaceCreationPolicy({actor,pathname,children}:{actor:{roles?:string[];permissions:string[]};pathname:string;children:ReactNode}){
 const admin=actor.roles?.includes("ADMIN"),has=(...codes:string[])=>admin||codes.some(code=>actor.permissions.includes(code));
 const trading=["/admin/acquisitions","/admin/orders","/admin/consignments"].some(route=>pathname===route);
 const links:CreateLink[]=trading?[
  ...(has("ACQUISITION_CREATE_ALL","WATCH_ACQUISITION_CREATE")?[{href:"/admin/acquisitions/new",label:"Tạo phiếu nhập"}]:has("ACCESSORY_ACQUISITION_CREATE")?[{href:"/admin/acquisitions/accessories/new",label:"Tạo phiếu phụ kiện"}]:[]),
  ...(has("ORDER_CREATE")?[{href:"/admin/orders/new",label:"Tạo đơn hàng"}]:[]),
  ...(pathname!=="/admin/consignments"&&has("ACQUISITION_CREATE_ALL","WATCH_ACQUISITION_CREATE")&&has("PRODUCT_COST_VIEW")&&has("ACQUISITION_PAYMENT_VIEW","PAYMENT_VIEW_ALL")?[{href:"/admin/consignments?new=IN",label:"Nhận ký gửi"},{href:"/admin/consignments?new=OUT",label:"Gửi đối tác"}]:[]),
 ]:[];
 return <CreationPolicy.Provider value={{links,trading}}>{children}</CreationPolicy.Provider>;
}
type Chrome={management:HTMLElement|null;setManagement:(node:HTMLDivElement|null)=>void;managementCount:number;registerManagement:()=>()=>void;managementTrigger:RefObject<HTMLButtonElement|null>;trigger:RefObject<HTMLButtonElement|null>;onReveal?:()=>void;links:CreateLink[];hasLinkPolicy:boolean;create:HTMLElement|null;controls:HTMLElement|null;setCreate:(node:HTMLDivElement|null)=>void;claimControls:(node:HTMLDivElement)=>()=>void;registerCreate:()=>()=>void;createCount:number;controlsCount:number;registerControls:()=>()=>void};
const Context=createContext<Chrome|null>(null);
/** Each split workspace owns its slots; nested workspaces cannot capture each other's controls. */
export function AdminWorkspaceChromeProvider({children,onReveal}:{children:ReactNode;onReveal?:()=>void}){
 const policy=useContext(CreationPolicy),links=policy?.links||EMPTY_LINKS,hasLinkPolicy=Boolean(policy?.trading);
 const [create,setCreate]=useState<HTMLDivElement|null>(null),[controls,setControls]=useState<HTMLDivElement|null>(null),[createCount,setCount]=useState(0),[controlsCount,setControlsCount]=useState(0);
 const [management,setManagement]=useState<HTMLDivElement|null>(null),[managementCount,setManagementCount]=useState(0);
 const registerManagement=useCallback(()=>{setManagementCount(n=>n+1);return()=>setManagementCount(n=>n-1);},[]);
 const owner=useRef<HTMLDivElement|null>(null),trigger=useRef<HTMLButtonElement|null>(null),managementTrigger=useRef<HTMLButtonElement|null>(null);
 const claimControls=useCallback((node:HTMLDivElement)=>{if(!owner.current){owner.current=node;setControls(node);}return()=>{if(owner.current===node){owner.current=null;setControls(null);}};},[]);
 const registerCreate=useCallback(()=>{setCount(n=>n+1);return()=>setCount(n=>n-1);},[]);
 const registerControls=useCallback(()=>{setControlsCount(n=>n+1);return()=>setControlsCount(n=>n-1);},[]);
 const value=useMemo(()=>({management,setManagement,managementCount,registerManagement,managementTrigger,trigger,onReveal,links,hasLinkPolicy,create,controls,setCreate,claimControls,registerCreate,createCount,controlsCount,registerControls}),[management,managementCount,registerManagement,onReveal,links,hasLinkPolicy,create,controls,claimControls,registerCreate,createCount,controlsCount,registerControls]);
 return <Context.Provider value={value}>{children}</Context.Provider>;
}
/** Callers keep their existing permission conditions, native links, callbacks and dialogs. */
export function AdminWorkspaceCreate({children,anchorRef,reveal=false,mobileInline=false}:{children:ReactNode;anchorRef?:RefObject<HTMLButtonElement|null>;reveal?:boolean;mobileInline?:boolean}){
 const [inline,setInline]=useState(false);
 useLayoutEffect(()=>{if(!mobileInline)return;const media=matchMedia("(max-width:760px)"),update=()=>setInline(media.matches);update();media.addEventListener("change",update);return()=>media.removeEventListener("change",update);},[mobileInline]);
 const chrome=useContext(Context),register=chrome?.registerCreate,href=isValidElement<{href?:string}>(children)?children.props.href:undefined,visible=children!==null&&children!==undefined&&children!==false&&!(chrome?.hasLinkPolicy&&href&&["/admin/acquisitions/new","/admin/acquisitions/accessories/new","/admin/orders/new"].includes(href))&&!chrome?.links.some(link=>link.href===href);
 useLayoutEffect(()=>visible&&!inline&&register?register():undefined,[register,visible,inline]);
 useLayoutEffect(()=>{if(!inline&&anchorRef&&chrome?.trigger.current)anchorRef.current=chrome.trigger.current;},[anchorRef,chrome?.create,chrome?.trigger,inline]);
 if(!visible)return null;
 return chrome&&!inline?chrome.create?createPortal(reveal?<div onClickCapture={()=>chrome.onReveal?.()}>{children}</div>:children,chrome.create):null:<>{children}</>;
}
export function AdminWorkspaceControls({children}:{children:ReactNode}){
 const chrome=useContext(Context),register=chrome?.registerControls;
 useLayoutEffect(()=>register?register():undefined,[register]);
 return chrome?chrome.controls?createPortal(children,chrome.controls):null:<>{children}</>;
}
/** A flat, accessible header menu. The host stays mounted so moving commands never owns form state. */
function WorkspaceCommandMenu(){
 const id=useId(),chrome=useContext(Context),[mounted,setMounted]=useState(false),[open,setOpen]=useState(false),[position,setPosition]=useState({top:0,left:0});
 const fallbackTrigger=useRef<HTMLButtonElement>(null),menu=useRef<HTMLDivElement|null>(null),trigger=chrome?.trigger||fallbackTrigger;
 useLayoutEffect(()=>setMounted(true),[]);
 useLayoutEffect(()=>{if(!open||!menu.current||!trigger.current)return;const box=trigger.current.getBoundingClientRect(),gutter=F.floating.viewportGutter;setPosition({top:Math.max(gutter,Math.min(box.bottom+F.floating.popoverGap,innerHeight-menu.current.offsetHeight-gutter)),left:Math.max(gutter,Math.min(box.right-menu.current.offsetWidth,innerWidth-menu.current.offsetWidth-gutter))});},[open,trigger]);
 const attach=chrome?.setCreate,attachManagement=chrome?.setManagement;
 const ref=useCallback((node:HTMLDivElement|null)=>{menu.current=node;},[]);
 useEffect(()=>{if(!open)return;const close=(event:Event)=>{if(event.target instanceof Node&&(menu.current?.contains(event.target)||trigger.current?.contains(event.target)))return;setOpen(false);};const key=(event:KeyboardEvent)=>{if(event.key==="Escape"){event.preventDefault();setOpen(false);trigger.current?.focus({preventScroll:true});}};document.addEventListener("pointerdown",close,true);document.addEventListener("focusin",close);document.addEventListener("keydown",key);window.addEventListener("resize",close);window.addEventListener("scroll",close,true);const first=menu.current?.querySelector<HTMLElement>('button:not(:disabled),a[href]');first?.focus({preventScroll:true});return()=>{document.removeEventListener("pointerdown",close,true);document.removeEventListener("focusin",close);document.removeEventListener("keydown",key);window.removeEventListener("resize",close);window.removeEventListener("scroll",close,true);};},[open,trigger]);
 if(!chrome)return null;
 return <><AdminButton ref={trigger} hidden={!chrome.managementCount&&!chrome.createCount&&!chrome.links.length} className={styles.flatAction} variant="quiet" shape="circle" iconOnly type="button" aria-label="Thao tác khu vực" aria-controls={id} aria-expanded={open} onClick={()=>{const box=trigger.current!.getBoundingClientRect();setPosition({top:box.bottom+8,left:Math.max(8,Math.min(box.right-240,innerWidth-248))});setOpen(v=>!v);}}>{<MoreHorizontal/>}</AdminButton>{mounted&&createPortal(<div id={id} ref={ref} hidden={!open} className={`${ADMIN_OPERATION_LIST.actionMenu} ${styles.createMenu}`} data-command-menu style={{...ADMIN_OPERATION_LIST_STYLE,...position,zIndex:F.layers.popover}} role="group" aria-label="Thao tác khu vực" onClickCapture={event=>{if((event.target as HTMLElement).closest('button,a[href]'))trigger.current?.focus({preventScroll:true});}} onClick={event=>{if((event.target as HTMLElement).closest('button,a[href]'))setOpen(false);}} onKeyDown={event=>{const items=Array.from(menu.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href]')||[]);const current=items.indexOf(document.activeElement as HTMLElement);const next=event.key==="ArrowDown"?(current+1)%items.length:event.key==="ArrowUp"?(current-1+items.length)%items.length:event.key==="Home"?0:event.key==="End"?items.length-1:-1;if(next>=0){event.preventDefault();items[next]?.focus({preventScroll:true});}}}>{chrome.links.map(link=><AdminLinkAction key={link.href} variant="quiet" href={link.href}>{link.label}</AdminLinkAction>)}<div ref={attach} data-workspace-create-commands/><div ref={attachManagement} data-workspace-management-commands/></div>,document.body)}</>;
}
export function AdminWorkspaceControlsTarget(){
 const chrome=useContext(Context),claim=chrome?.claimControls,ref=useRef<HTMLDivElement>(null),button=useRef<HTMLButtonElement>(null),root=useRef<HTMLDivElement>(null),[open,setOpen]=useState(false);
 useLayoutEffect(()=>ref.current&&claim?claim(ref.current):undefined,[claim]);
 useEffect(()=>{if(!open)return;const key=(event:KeyboardEvent)=>{if(event.key==="Escape"&&!ref.current?.querySelector('[aria-expanded="true"]')){setOpen(false);button.current?.focus();}};const outside=(event:PointerEvent)=>{if(!(event.target instanceof Node)||root.current?.contains(event.target))return;const target=event.target;const owned=Array.from(ref.current?.querySelectorAll('[aria-controls]')||[]).some(control=>(control.getAttribute("aria-controls")||"").split(/\s+/).some(id=>document.getElementById(id)?.contains(target)));if(!owned)setOpen(false);};document.addEventListener("keydown",key);document.addEventListener("pointerdown",outside);ref.current?.querySelector<HTMLInputElement>('input')?.focus();return()=>{document.removeEventListener("keydown",key);document.removeEventListener("pointerdown",outside);};},[open]);
 if(!chrome)return null;
 return <div ref={root} data-mobile-header-controls className={styles.controls} data-owner={chrome.controls===ref.current||undefined} data-present={chrome.controlsCount>0||undefined} data-open={open||undefined}><AdminButton ref={button} className={styles.mobileSearch} variant="quiet" iconOnly type="button" aria-label={open?"Đóng tìm kiếm và lọc":"Tìm kiếm và lọc"} aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?<X/>:<Search/>}</AdminButton><div ref={ref} className={styles.controlHost} data-workspace-header-controls/></div>;
}

export function AdminWorkspaceMoreActions({label,actions}:{label:string;actions:AdminRowMenuAction[]}){return actions.length?<AdminRowActionMenu label={label} status={null} actions={actions} iconOnly triggerShape="circle" triggerIcon={<MoreHorizontal/>} triggerClassName={styles.flatAction}/>:null;}

export function useWorkspaceChromeActive(){return useContext(Context)!==null;}

export function AdminWorkspaceCreateMenu(){return <WorkspaceCommandMenu/>;}
export function AdminWorkspaceManagementMenu(){return <WorkspaceCommandMenu/>;}
export function AdminWorkspaceManagement({children}:{children:ReactNode}){const chrome=useContext(Context),register=chrome?.registerManagement;useLayoutEffect(()=>register?register():undefined,[register]);return chrome?chrome.management?createPortal(children,chrome.management):null:<>{children}</>;}

