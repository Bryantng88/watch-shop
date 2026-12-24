"use client";
import {Plus} from "lucide-react";
import {AdminButton} from "../admin-design-contract/AdminButton";
import type {Ref} from "react";
import styles from "./MobileQuickCreate.module.css";
export function MobileQuickCreate({label,onClick,disabled=false,expanded,controls,buttonRef}:{label:string;onClick:()=>void;disabled?:boolean;expanded?:boolean;controls?:string;buttonRef?:Ref<HTMLButtonElement>}){
 return <AdminButton ref={buttonRef} type="button" variant="primary" iconOnly shape="circle" className={styles.action} aria-label={label} title={label} disabled={disabled} aria-expanded={expanded} aria-controls={controls} onClick={onClick}><Plus aria-hidden="true"/></AdminButton>;
}
