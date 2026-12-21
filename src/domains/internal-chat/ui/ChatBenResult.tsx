"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {AdminPanel} from "@/domains/shared/ui/admin-design-contract/AdminPanel";
import {boundedAssistantRequest} from "@/domains/ai-assistant/live-request";
import type {Conversation} from "@/domains/ai-assistant/simulation";
import type {ReviewBinding} from "@/domains/ai-assistant/review-approval";
import OrderDraftReview from "@/domains/ai-assistant/OrderDraftReview";
import OrderServicesDraftReview from "@/domains/ai-assistant/OrderServicesDraftReview";
import PersonalWorkDraftReview from "@/domains/ai-assistant/PersonalWorkDraftReview";
import PersonalWorkUpdateReview from "@/domains/ai-assistant/PersonalWorkUpdateReview";
import MediaPostDraftReview from "@/domains/ai-assistant/MediaPostDraftReview";
import CustomerRequestDemo from "@/domains/ai-assistant/CustomerRequestDemo";
import {BenAccessReview} from "@/domains/user/ui/BenAccessReview";

type Result={sourceText:string;conversation:Conversation};
const running=(row?:Conversation)=>!!row&&(["QUEUED","RUNNING"].includes(row.runStatus||"")||["QUEUED","PROCESSING"].includes(row.benAccessJob?.status||""));
/** A request-scoped sheet inside the current chat, not the retired Ben workspace. */
export function ChatBenResult({messageId,onClose}:{messageId:string;onClose:()=>void}){
 const [data,setData]=useState<Result|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[text,setText]=useState(""),[retry,setRetry]=useState(0);
 const input=useRef<HTMLTextAreaElement>(null),mounted=useRef(true);
 const pending=useRef<{key:string;text:string;reviewApproval?:ReviewBinding}|null>(null);
 const load=useCallback(async(signal:AbortSignal)=>{
  const response=await fetch("/api/admin/internal-chat?benResult="+encodeURIComponent(messageId),{cache:"no-store",signal});
  const result=await response.json();
  if(!response.ok||!result.conversation)throw Error(result.error||result.message||"Chưa tải được kết quả của yêu cầu này.");
  if(!signal.aborted){setData(result);setError("");}
  return result as Result;
 },[messageId]);
 useEffect(()=>{
  mounted.current=true;const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
  const poll=async()=>{try{if(document.visibilityState!=="visible"||!navigator.onLine){timer=setTimeout(()=>void poll(),5000);return;}const result=await load(controller.signal);timer=setTimeout(()=>void poll(),running(result.conversation)?2000:15000);}catch(e){if(!controller.signal.aborted){setData(null);setError(e instanceof Error?e.message:"Chưa tải được kết quả.");}}};
  void poll();return()=>{mounted.current=false;controller.abort();clearTimeout(timer);};
 },[load,retry]);
 async function send(value:string,reviewApproval?:ReviewBinding){
  if(busy||running(data?.conversation)||!value.trim())return;
  if(!pending.current||pending.current.text!==value||JSON.stringify(pending.current.reviewApproval)!==JSON.stringify(reviewApproval))pending.current={key:crypto.randomUUID(),text:value,reviewApproval};
  const submission=pending.current;setBusy(true);setError("");
  try{
   const result=await boundedAssistantRequest(async signal=>{
    const response=await fetch("/api/admin/internal-chat",{method:"POST",headers:{"Content-Type":"application/json"},signal,body:JSON.stringify({action:"benResult",messageId,requestKey:submission.key,text:submission.text,...(submission.reviewApproval?{reviewApproval:submission.reviewApproval}:{})})});
    const body=await response.json();if(!response.ok)throw Error(body.error||body.message||"Chưa xác nhận được kết quả. Tải lại trước khi thử tiếp.");return body as Result;
   });
   if(!mounted.current)return;pending.current=null;setText("");setData(result);setRetry(n=>n+1);
  }catch(e){if(mounted.current)setError(e instanceof Error?e.message:"Chưa xác nhận được kết quả. Hãy tải lại trước khi thử tiếp.");}
  finally{if(mounted.current)setBusy(false);}
 }
 const row=data?.conversation,waiting=busy||running(row),review=row?.pendingReview;
 const approve=async(kind:ReviewBinding["kind"])=>{if(review?.kind===kind)await send("Xác nhận",{kind:review.kind,revision:review.revision,token:review.token});};
 const edit=()=>input.current?.focus();
 return <AdminPanel title="Yêu cầu với Ben" description="Chỉ bạn xem phần trao đổi này. Cuộc trò chuyện hiện tại được giữ nguyên." layout="workspace" onClose={onClose} busy={busy}
  footer={<form onSubmit={e=>{e.preventDefault();void send(text);}} className="flex items-end gap-2"><textarea ref={input} aria-label="Nhắn thêm cho yêu cầu này" placeholder="Nhắn thêm để làm rõ hoặc điều chỉnh…" rows={1} maxLength={1500} value={text} onChange={e=>setText(e.target.value)} disabled={!row||waiting} className="min-h-11 min-w-0 flex-1 resize-none rounded-lg border p-3 text-base"/><AdminButton variant="primary" disabled={!row||waiting||!text.trim()} type="submit">Gửi</AdminButton></form>}>
  {error&&<div role="alert" className="space-y-2"><p>{error}</p><AdminButton variant="secondary" disabled={busy} onClick={()=>setRetry(n=>n+1)}>Tải lại kết quả</AdminButton></div>}
  {!data&&!error&&<p role="status">Đang tải đúng yêu cầu…</p>}
  {data&&row&&<div className="space-y-4 text-sm leading-6">
   <blockquote className="border-l-2 pl-3"><b>Yêu cầu gốc</b><p className="whitespace-pre-wrap break-words">{data.sourceText}</p></blockquote>
   {row.messages.map(message=><article key={message.id}><b>{message.role==="assistant"?"Ben":"Bạn"}</b><p className="whitespace-pre-wrap break-words">{message.text}</p></article>)}
   {waiting&&<p role="status">Ben đang xử lý…</p>}
   {row.orderDraft&&<OrderDraftReview draft={row.orderDraft} busy={waiting||review?.kind!=="order"} canCreate={review?.kind==="order"} onApprove={()=>approve("order")} onEdit={edit}/>}
   {row.orderServicesDraft&&<OrderServicesDraftReview draft={row.orderServicesDraft} busy={waiting||review?.kind!=="order-services"} onApprove={()=>void approve("order-services")}/>}
   {(row.benAccessDraft||row.benAccessJob)&&<BenAccessReview draft={row.benAccessDraft} job={row.benAccessJob} busy={waiting||review?.kind!=="ben-access"} onApprove={()=>void approve("ben-access")}/>}
   {row.personalWorkDraft&&<PersonalWorkDraftReview draft={row.personalWorkDraft} busy={waiting||review?.kind!=="personal-work"} onApprove={()=>void approve("personal-work")} onEdit={edit}/>}
   {row.personalWorkUpdateDraft&&<PersonalWorkUpdateReview draft={row.personalWorkUpdateDraft} busy={waiting||review?.kind!=="personal-update"} onApprove={()=>void approve("personal-update")} onEdit={edit}/>}
   {row.customerRequest&&<CustomerRequestDemo request={row.customerRequest} canManage={review?.kind==="business"} busy={waiting||review?.kind!=="business"} live onChange={()=>undefined} onEdit={edit} onApprove={()=>approve("business")}/>}
   {row.mediaPostDraft&&<MediaPostDraftReview draft={row.mediaPostDraft} busy={waiting||review?.kind!=="media-post"} onApprove={()=>void approve("media-post")}/>}
   {row.permissionRequest&&<section><h3>Nhờ Long hỗ trợ quyền hạn</h3><p>{row.permissionRequest.summary}</p><AdminButton variant="primary" disabled={waiting||review?.kind!=="permission-support"} onClick={()=>void approve("permission-support")}>Tạo công việc cho Long</AdminButton></section>}
   {row.codeDraft&&<section className="space-y-2"><h3 className="font-semibold">{row.codeDraft.title}</h3><p className="whitespace-pre-wrap">{row.codeDraft.request}</p><p className="break-all">Mã gốc: {row.codeDraft.baseSha}</p><AdminButton variant="primary" disabled={waiting||review?.kind!=="code"} onClick={()=>void approve("code")}>{review?.label||"Duyệt yêu cầu quản trị"}</AdminButton></section>}
  </div>}
 </AdminPanel>;
}
