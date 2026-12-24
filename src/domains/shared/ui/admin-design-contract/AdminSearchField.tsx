"use client";
import {forwardRef,type InputHTMLAttributes,type ReactNode} from "react";
import {Search} from "lucide-react";
import styles from "./AdminSearchField.module.css";
/** Shared workspace search shape; the caller owns query state and submission. */
export const AdminSearchField=forwardRef<HTMLInputElement,InputHTMLAttributes<HTMLInputElement>&{action?:ReactNode}>(function AdminSearchField({className,action,...props},ref){return <label data-admin-search className={`${styles.root} ${className||""}`}>{action||<Search size={16} aria-hidden="true"/>}<input {...props} ref={ref} type={props.type||"search"} className={styles.input}/></label>;});
