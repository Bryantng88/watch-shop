"use client";
import {createContext,useContext,useMemo,useState,type ReactNode} from "react";
import Link from "next/link";
import {ArrowLeft,MessageCircle,ClipboardList,Watch,Wrench,Images} from "lucide-react";
import {MOBILE_BUSINESS_TABS,type MobileBusinessKey} from "./mobile-business-routes";
import styles from "./MobileBusinessNavigation.module.css";
const Context=createContext<{allowed:readonly MobileBusinessKey[];returnHref:string;setConversation:(id:string)=>void;pushControls?:ReactNode}>({allowed:[],returnHref:"/admin/personal-work",setConversation:()=>{}});
export function MobileBusinessProvider({permissions,admin,children,pushControls}:{permissions:readonly string[];admin:boolean;children:ReactNode;pushControls?:ReactNode}){
  const [conversation,setConversation]=useState("");
  const value=useMemo(()=>({allowed:MOBILE_BUSINESS_TABS.filter(tab=>admin||permissions.includes(tab.permission)).map(tab=>tab.key),returnHref:conversation?"/admin/personal-work?chat="+encodeURIComponent(conversation):"/admin/personal-work",setConversation,pushControls}),[permissions,admin,conversation,pushControls]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export const useMobileBusiness=()=>useContext(Context);
export function MobileChatReturn({className=""}:{className?:string}){const context=useMobileBusiness();return <><Link href={context.returnHref} className={`${styles.returnLink} ${className}`}><ArrowLeft size={18}/>Về tin nhắn</Link><Link href="/admin/ben" className={`${styles.desktopReturn} ${className}`}><ArrowLeft size={14}/>Ben</Link></>;}
export function MobileBusinessNavigation({active,unread=0,onMessages,onWork,hidden=false}:{active:"messages"|"work"|MobileBusinessKey;unread?:number;onMessages?:()=>void;onWork?:()=>void;hidden?:boolean}){
  const {allowed}=useMobileBusiness();const icons={watches:Watch,technical:Wrench,media:Images};
  const base=(key:"messages"|"work",label:string,Icon:typeof Watch,onClick:(()=>void)|undefined)=><Link key={key} href={key==="messages"?"/admin/personal-work":"/admin/personal-work?section=work"} aria-current={active===key?"page":undefined} onClick={event=>{if(onClick){event.preventDefault();onClick();}}}><Icon size={20}/><span>{label}</span>{key==="messages"&&unread>0&&<small>{unread>99?"99+":unread}</small>}</Link>;
  return <nav className={styles.tabs} hidden={hidden} aria-label="Điều hướng chính">{base("messages","Tin nhắn",MessageCircle,onMessages)}{base("work","Công việc",ClipboardList,onWork)}{MOBILE_BUSINESS_TABS.filter(tab=>allowed.includes(tab.key)).map(tab=>{const Icon=icons[tab.key];return <Link key={tab.key} href={tab.href} aria-current={active===tab.key?"page":undefined}><Icon size={20}/><span>{tab.label}</span></Link>;})}</nav>;
}
