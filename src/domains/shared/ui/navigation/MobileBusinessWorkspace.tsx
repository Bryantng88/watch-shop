"use client";
import type {ReactNode} from "react";
import {AdminPageCanvas,AdminFlatToolbar} from "@/domains/shared/ui/admin-design-contract/AdminPage";
import styles from "./MobileBusinessWorkspace.module.css";
export const mobileBusinessPageClassName=styles.page;
export function MobileBusinessPage({children,className=""}:{children:ReactNode;className?:string}){return <AdminPageCanvas className={`${styles.page} ${className}`}>{children}</AdminPageCanvas>;}
/** Shared presentation only. Each business screen retains its own query/actions. */
export function MobileBusinessHeader({title,summary,description,actions,compact=false}:{title:string;summary?:ReactNode;description?:string;actions?:ReactNode;compact?:boolean}){
 const Heading=compact?"h2":"h1";
 return <header className={styles.header} data-compact={compact||undefined}><div className={styles.identity}><Heading>{title}</Heading>{summary&&<div className={styles.summary}>{summary}</div>}{description&&<p className={styles.description}>{description}</p>}</div>{actions&&<div className={styles.actions}>{actions}</div>}</header>;
}
export function MobileBusinessToolbar({children,plain=false}:{children:ReactNode;plain?:boolean}){return plain?<div className={styles.toolbar}>{children}</div>:<AdminFlatToolbar className={styles.toolbar}>{children}</AdminFlatToolbar>;}
export function MobileBusinessViews({children,label}:{children:ReactNode;label:string}){return <nav className={styles.views} aria-label={label}>{children}</nav>;}
