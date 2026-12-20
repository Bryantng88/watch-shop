"use client";
import type {ReactNode} from "react";
import {AdminPanel} from "./AdminPanel";
type DialogProps={title:string;children:ReactNode;footer?:ReactNode;onClose:()=>void;layout?:"content"|"workspace"|"media";leading?:ReactNode;description?:ReactNode};
/** Shared geometry and focus contract for read-only business content. */
export function AdminContentDialog(props:DialogProps){return <AdminPanel {...props} dismissOnBackdrop={!props.layout||props.layout==="content"} closeLabel={!props.layout||props.layout==="content"?"Đóng xem nhanh":"Đóng hộp thoại"}/>;}
/** Editable business forms retain guarded dismissal. */
export function AdminFormDialog(props:DialogProps&{busy?:boolean}){return <AdminPanel {...props}/>;}
