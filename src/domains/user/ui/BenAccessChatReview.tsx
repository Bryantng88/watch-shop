"use client";
import {useCallback,useEffect,useState} from "react";
import type {BenAccessDraft,BenAccessJob,BenAccessChatReviewData} from "../shared/ben-access";
import type {ReviewBinding} from "@/domains/ai-assistant/review-approval";
import {BenAccessReview} from "./BenAccessReview";
export function BenAccessChatReview({value}:{value:BenAccessChatReviewData}){
 const [current,setCurrent]=useState(value),[busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>setCurrent(value),[value]);
 const requestId=value.draft?.requestId||value.job?.draft.requestId;
 const update=useCallback((row:{benAccessDraft?:BenAccessDraft;benAccessJob?:BenAccessJob;pendingReview?:ReviewBinding;benAccessAudit?:BenAccessJob[]})=>{const draft=row.benAccessDraft?.requestId===requestId?row.benAccessDraft:undefined;const job=row.benAccessJob?.draft.requestId===requestId?row.benAccessJob:row.benAccessAudit?.find(item=>item.draft.requestId===requestId);setCurrent({conversationId:value.conversationId,draft,job,review:draft&&row.pendingReview?.kind==="ben-access"?row.pendingReview:undefined});},[requestId,value.conversationId]);
 const jobStatus=current.job?.status;
 useEffect(()=>{
  if(!jobStatus||!["QUEUED","PROCESSING"].includes(jobStatus))return;
  const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
  const poll=async()=>{if(document.visibilityState!=="visible"||!navigator.onLine){timer=setTimeout(()=>void poll(),5000);return;}try{const response=await fetch("/api/admin/customer-assistant?id="+encodeURIComponent(value.conversationId),{cache:"no-store",signal:controller.signal});const data=await response.json();if(!response.ok||!data.conversations?.[0])throw Error(data.error||"Chưa kiểm tra được kết quả.");if(controller.signal.aborted)return;update(data.conversations[0]);if(["QUEUED","PROCESSING"].includes(data.conversations[0].benAccessJob?.status))timer=setTimeout(()=>void poll(),3000);}catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Chưa kiểm tra được kết quả.");}};
  timer=setTimeout(()=>void poll(),1500);return()=>{controller.abort();clearTimeout(timer);};
 },[jobStatus,value.conversationId,update]);
 async function approve(){if(busy||!current.review)return;setBusy(true);setError("");try{const response=await fetch("/api/admin/customer-assistant",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"approve-ben-access",id:value.conversationId,review:{kind:current.review.kind,revision:current.review.revision,token:current.review.token}})});const data=await response.json();if(!response.ok)throw Error(data.error||"Chưa xác nhận được yêu cầu.");update(data);}catch(e){setError(e instanceof Error?e.message:"Chưa xác nhận được yêu cầu.");}finally{setBusy(false);}}
 return <div onClick={event=>event.stopPropagation()}><BenAccessReview draft={current.draft} job={current.job} busy={busy||!current.review} onApprove={()=>void approve()}/>{error&&<p role="alert">{error}</p>}</div>;
}
