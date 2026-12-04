"use client";
import {readUiResponse} from "@/domains/shared/feedback/read-ui-response";
import {INBOX_CHANGED} from "../shared/inbox";
export function inboxChanged(change:{userId:string;id?:string;isRead?:boolean;all?:boolean;unreadCount:number}){const detail={...change,at:Date.now()};window.dispatchEvent(new CustomEvent(INBOX_CHANGED,{detail}));try{localStorage.setItem(INBOX_CHANGED,JSON.stringify(detail));}catch{/* Cross-tab sync is optional. */}}
export async function writeRead(id:string,isRead:boolean){const result=await readUiResponse(await fetch("/api/admin/notifications/read",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,isRead})}),"Chưa lưu được trạng thái đọc.");if(!Number.isSafeInteger(result.unreadCount)||typeof result.userId!=="string")throw new Error("Chưa xác nhận được trạng thái đọc. Vui lòng tải lại.");inboxChanged({id,isRead,userId:result.userId,unreadCount:Number(result.unreadCount)});return Number(result.unreadCount);}
