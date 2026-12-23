"use client";
import {UnreadBadge} from "@/domains/shared/ui/badge/UnreadBadge";
import {createContext,useContext,useEffect,useMemo,useState,type ReactNode} from "react";
import Link from "next/link";
import {ArrowLeft,MessageCircle,ClipboardList,Watch,Wrench,Images} from "lucide-react";
import {MOBILE_BUSINESS_TABS,type MobileBusinessKey} from "./mobile-business-routes";
import styles from "./MobileBusinessNavigation.module.css";
import {MobileTouchFeedback} from "./MobileTouchFeedback";
type Counts = Partial<Record<"work"|"technical"|"media",number|null>>;
const Context=createContext<{counts:Counts;allowed:readonly MobileBusinessKey[];returnHref:string;setConversation:(id:string)=>void;canViewWork:boolean;pushControls?:ReactNode}>({counts:{},allowed:[],canViewWork:true,returnHref:"/admin/personal-work",setConversation:()=>{}});
export function MobileBusinessProvider({permissions,admin,children,pushControls}:{permissions:readonly string[];admin:boolean;children:ReactNode;pushControls?:ReactNode}){
  const [conversation,setConversation]=useState("");
  const [counts,setCounts]=useState<Counts>({});
  useEffect(()=>{
    const mobile=matchMedia("(max-width:760px)");
    let disposed=false,controller:AbortController|undefined,timer:ReturnType<typeof setTimeout>|undefined;
    const refresh=()=>{
      clearTimeout(timer);
      if(disposed||!mobile.matches||document.visibilityState!=="visible")return;
      if(controller)return;
      controller=new AbortController();
      const timeout=setTimeout(()=>controller?.abort(),15000);
      void fetch("/api/admin/internal-chat?navigationCounts=1",{cache:"no-store",credentials:"same-origin",signal:controller.signal})
        .then(async response=>{
          if(response.status===401||response.status===403){setCounts({});return;}
          if(!response.ok)throw new Error("COUNTS_UNAVAILABLE");
          const data=await response.json();
          if(!disposed)setCounts(data.counts||{});
        }).catch(()=>{/* Preserve the last successful summary during transient failures. */})
        .finally(()=>{clearTimeout(timeout);controller=undefined;if(!disposed)timer=setTimeout(refresh,30000);});
    };
    refresh();
    window.addEventListener("focus",refresh);document.addEventListener("visibilitychange",refresh);mobile.addEventListener("change",refresh);
    return()=>{disposed=true;clearTimeout(timer);controller?.abort();window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh);mobile.removeEventListener("change",refresh);};
  },[]);
  const value=useMemo(()=>({counts,canViewWork:admin||permissions.includes("TASK_VIEW"),allowed:MOBILE_BUSINESS_TABS.filter(tab=>admin||permissions.includes(tab.permission)).map(tab=>tab.key),returnHref:conversation?"/admin/personal-work?chat="+encodeURIComponent(conversation):"/admin/personal-work",setConversation,pushControls}),[counts,permissions,admin,conversation,pushControls]);
  return <Context.Provider value={value}><MobileTouchFeedback/>{children}</Context.Provider>;
}
export const useMobileBusiness=()=>useContext(Context);
export function MobileChatReturn({className=""}:{className?:string}){return <Link href="/admin/ben" className={`${styles.desktopReturn} ${className}`}><ArrowLeft size={14}/>Ben</Link>;}
export function MobileBusinessNavigation({active,unread=0,onMessages,onWork,hidden=false}:{active:"messages"|"work"|MobileBusinessKey;unread?:number;onMessages?:()=>void;onWork?:()=>void;hidden?:boolean}){
  const {allowed,canViewWork,counts}=useMobileBusiness();
  const badge=(count:number|undefined|null,label:string)=>typeof count==="number"&&count>0?<UnreadBadge count={count} label={`${count} ${label}`} className={styles.unread}/>:null;const icons={watches:Watch,technical:Wrench,media:Images};
  const base=(key:"messages"|"work",label:string,Icon:typeof Watch,onClick:(()=>void)|undefined)=><Link key={key} href={key==="messages"?"/admin/personal-work":"/admin/personal-work?section=work"} aria-current={active===key?"page":undefined} onClick={event=>{if(onClick){event.preventDefault();onClick();}}}><Icon size={20}/><span>{label}</span>{key==="messages"?badge(unread,"tin nhắn chưa đọc"):badge(counts.work,"công việc chưa làm")}</Link>;
  return <nav className={styles.tabs} hidden={hidden} aria-label="Điều hướng chính">{base("messages","Tin nhắn",MessageCircle,onMessages)}{canViewWork&&base("work","Công việc",ClipboardList,onWork)}{MOBILE_BUSINESS_TABS.filter(tab=>allowed.includes(tab.key)).map(tab=>{const Icon=icons[tab.key];return <Link key={tab.key} href={tab.href} aria-current={active===tab.key?"page":undefined}><Icon size={20}/><span>{tab.label}</span>{tab.key==="technical"?badge(counts.technical,"phiếu kỹ thuật quá hạn"):tab.key==="media"?badge(counts.media,"mục media chờ xử lý"):null}</Link>;})}</nav>;
}
