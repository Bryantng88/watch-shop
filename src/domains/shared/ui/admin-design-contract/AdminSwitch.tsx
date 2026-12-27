"use client";
import type {ButtonHTMLAttributes} from "react";
import {AdminButton} from "./AdminButton";
import styles from "./AdminSwitch.module.css";
export function AdminSwitch({checked,busy=false,onCheckedChange,disabled,...props}:Omit<ButtonHTMLAttributes<HTMLButtonElement>,"onChange"|"role"|"aria-checked">&{checked:boolean;busy?:boolean;onCheckedChange:(checked:boolean)=>void}){
 return <AdminButton variant="contextual" {...props} type="button" role="switch" aria-checked={checked} aria-busy={busy||undefined} disabled={disabled||busy} className={styles.control} onClick={()=>onCheckedChange(!checked)}><span aria-hidden="true"/></AdminButton>;
}
