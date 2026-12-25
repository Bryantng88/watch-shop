"use client";
import {AdminWorkspaceControlsTarget,AdminWorkspaceControls,AdminWorkspaceManagementMenu,useWorkspaceChromeActive} from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceChrome";

import {createContext,useContext,useEffect,useId,useLayoutEffect,useRef,useState,type ReactNode,type RefObject} from "react";
import {createPortal} from "react-dom";
import {AdminWorkspaceIcon} from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceIcon";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {Search,SlidersHorizontal,X} from "lucide-react";
import {AdminPageCanvas,AdminFlatToolbar} from "@/domains/shared/ui/admin-design-contract/AdminPage";
import {ADMIN_CHAT_SURFACE_STYLE} from "@/domains/shared/ui/admin-design-contract/AdminChatSurface";
import styles from "./MobileBusinessWorkspace.module.css";
import mobileHeader from "./MobileTabHeader.module.css";
type Panel="search"|"menu"|null;
export function MobileBusinessShortcut({children,active=false,onClick,disabled=false}:{children:ReactNode;active?:boolean;onClick:()=>void;disabled?:boolean}){return <AdminButton variant="contextual" density="compact" type="button" className={styles.shortcut} aria-pressed={active} disabled={disabled} onClick={onClick}>{children}</AdminButton>;}
const Chrome=createContext<{panel:Panel;setPanel:(panel:Panel)=>void;id:string;searchable:boolean;active:boolean;header:RefObject<HTMLElement|null>;controls:RefObject<HTMLDivElement|null>;desktopControls:HTMLDivElement|null;setDesktopControls:(node:HTMLDivElement|null)=>void}|null>(null);
export function useMobileBusinessControls(){const chrome=useContext(Chrome);return {closeAfterSelection:()=>{if(chrome&&matchMedia("(max-width:760px)").matches){chrome.setPanel(null);requestAnimationFrame(()=>chrome.header.current?.querySelector<HTMLElement>('[aria-controls]')?.focus());}}};}
export function MobileBusinessChrome({children,searchable=true,active=false}:{children:ReactNode;searchable?:boolean;active?:boolean}){
 const [desktopControls,setDesktopControls]=useState<HTMLDivElement|null>(null);
 const [panel,setPanel]=useState<Panel>(null),id=useId(),header=useRef<HTMLElement>(null),controls=useRef<HTMLDivElement>(null),previous=useRef<HTMLElement|null>(null);
 useEffect(()=>{if(!panel)return;previous.current=document.activeElement as HTMLElement;const frame=requestAnimationFrame(()=>{if(matchMedia("(max-width:760px)").matches)(panel==="search"?controls.current?.querySelector<HTMLInputElement>('input:not([type="hidden"])'):controls.current?.querySelector<HTMLElement>('select,button'))?.focus();});const escape=(event:KeyboardEvent)=>{if(event.key==="Escape"){setPanel(null);previous.current?.focus();}};document.addEventListener("keydown",escape);return()=>{cancelAnimationFrame(frame);document.removeEventListener("keydown",escape);};},[panel]);
 return <Chrome.Provider value={{panel,setPanel,id,searchable,active,header,controls,desktopControls,setDesktopControls}}>{children}</Chrome.Provider>;
}
export const mobileBusinessPageClassName=styles.page;
export function MobileBusinessPage({children,className="",activeFilters=false}:{children:ReactNode;className?:string;activeFilters?:boolean}){return <MobileBusinessChrome active={activeFilters}><AdminPageCanvas className={`${styles.page} ${className}`}>{children}</AdminPageCanvas></MobileBusinessChrome>;}
/** Presentation only: each screen retains its existing queries, permissions and actions. */
export function MobileBusinessHeader({title,summary,description,actions,compact=false,workspace=false,localControls=false,hideActionsOnMobile=false}:{title:string;summary?:ReactNode;description?:string;actions?:ReactNode;compact?:boolean;workspace?:boolean;localControls?:boolean;hideActionsOnMobile?:boolean}){
 const Heading=compact?"h2":"h1",chrome=useContext(Chrome),workspaceChrome=useWorkspaceChromeActive();
 return <header data-mobile-business-header data-admin-workspace-heading data-mobile-tab-header ref={chrome?.header} style={ADMIN_CHAT_SURFACE_STYLE} className={`${styles.header} ${mobileHeader.root}`} data-compact={compact||undefined} data-workspace-header={workspace||undefined}><div className={styles.identity}><AdminWorkspaceIcon/><div className={styles.identityCopy}><Heading data-mobile-header-title>{title}</Heading>{summary&&<div data-mobile-header-secondary className={styles.summary}>{summary}</div>}{description&&<p className={styles.description}>{description}</p>}</div></div><div ref={chrome?.setDesktopControls} className={styles.desktopControls}/><AdminWorkspaceControlsTarget/><div data-mobile-header-actions className={styles.headerTools}>{chrome&&(!workspaceChrome||localControls)&&<div className={styles.mobileTools}>{chrome.searchable&&<AdminButton iconOnly variant="contextual" type="button" aria-label="Mở tìm kiếm" aria-expanded={chrome.panel==="search"} aria-controls={chrome.id} onClick={()=>chrome.setPanel(chrome.panel==="search"?null:"search")}><Search/></AdminButton>}<AdminButton iconOnly variant="contextual" type="button" aria-label="Bộ lọc và thao tác" aria-expanded={chrome.panel==="menu"} aria-controls={chrome.id} onClick={()=>chrome.setPanel(chrome.panel==="menu"?null:"menu")}><SlidersHorizontal/>{chrome.active&&<i aria-label="Đang áp dụng bộ lọc"/>}</AdminButton></div>}{actions&&<div data-hide-mobile-actions={hideActionsOnMobile||undefined} className={styles.actions}>{actions}{workspaceChrome&&<AdminWorkspaceManagementMenu/>}</div>}</div></header>;
}
/** Local tools can share the desktop heading while retaining their mobile panel. */
export function MobileBusinessToolbar({children,plain=false,workspace=false,localControls=false,desktopInHeader=false}:{children:ReactNode;plain?:boolean;workspace?:boolean;localControls?:boolean;desktopInHeader?:boolean}){
 const chrome=useContext(Chrome),workspaceChrome=useWorkspaceChromeActive();
 const [desktop,setDesktop]=useState(false);
 useLayoutEffect(()=>{if(!desktopInHeader)return;const media=matchMedia("(min-width:761px)"),update=()=>setDesktop(media.matches);update();media.addEventListener("change",update);return()=>media.removeEventListener("change",update);},[desktopInHeader]);
 const content=plain?<div className={styles.toolbar}>{children}</div>:<AdminFlatToolbar className={styles.toolbar}>{children}</AdminFlatToolbar>;
 if(desktopInHeader&&desktop&&chrome?.desktopControls)return createPortal(content,chrome.desktopControls);
 if(workspaceChrome&&!localControls)return <AdminWorkspaceControls><div data-workspace-filter>{children}</div></AdminWorkspaceControls>;
 return <div ref={chrome?.controls} id={chrome?.id} className={styles.controls} data-workspace-tools={workspace||undefined} data-mode={chrome?.panel||"closed"}><div className={styles.panelHeading}><b>{chrome?.panel==="search"?"Tìm kiếm":"Bộ lọc và thao tác"}</b><AdminButton iconOnly variant="contextual" type="button" aria-label="Đóng tìm kiếm và bộ lọc" onClick={()=>{chrome?.setPanel(null);chrome?.header.current?.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus();}}><X/></AdminButton></div>{content}</div>;
}
export function MobileBusinessViews({children,label}:{children:ReactNode;label:string}){const chrome=useContext(Chrome);return <nav className={styles.views} data-open={chrome?.panel==="menu"||undefined} onClick={event=>{if(matchMedia("(max-width:760px)").matches&&(event.target as HTMLElement).closest("button")){chrome?.setPanel(null);chrome?.header.current?.querySelector<HTMLElement>('[aria-controls]')?.focus();}}} aria-label={label}>{children}</nav>;}


