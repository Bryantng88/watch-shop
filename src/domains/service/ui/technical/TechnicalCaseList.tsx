"use client";
import { AdminDataTable } from "@/domains/shared/ui/admin-design-contract/AdminDataTable";
import { AdminOverdueIcon } from "@/domains/shared/ui/admin-design-contract/AdminOverdueIcon";
import styles from "./TechnicalCaseList.module.css";
import { AdminUserAvatar } from "@/domains/shared/ui/admin-design-contract/AdminUserAvatar";
import {AdminGroupedPanel} from "@/domains/shared/ui/admin-design-contract/AdminGroupedPanel";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronRight, Plus, Pencil, Loader2, RefreshCw, Wrench } from "lucide-react";
import { ADMIN_UI } from "@/domains/shared/ui/admin-design-contract/admin-ui.tokens";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { AdminFormDialog } from "@/domains/shared/ui/admin-design-contract/AdminContentDialog";
import { ProgressMetric } from "@/domains/shared/ui/progress/ProgressMetric";
import { AdminMoney } from "@/domains/shared/ui/admin-design-contract/AdminMoney";
import { AdminListFooter } from "@/domains/shared/ui/admin-design-contract/AdminListFooter";
import { AdminRowActionMenu } from "@/domains/shared/ui/admin-design-contract/AdminRowActionMenu";
import { VisualStatusSignal } from "@/domains/shared/ui/signals/VisualStatusSignal";
import { useAppDialog } from "@/domains/shared/feedback/AppDialogProvider";
import { BusinessEntityHistoryPanel } from "@/domains/shared/ui/business/BusinessEntityHistoryPanel";
import { TechnicalCaseVendorReports } from "./TechnicalCaseVendorReports";
import { TechnicalCaseAddItem } from "./TechnicalCaseAddItem";
import { TechnicalIssueEditPanel, DoneTechnicalIssueCostPanel } from "@/domains/shared/ui/business/BusinessEntityPreview";
import type { BusinessEntityPreview } from "@/domains/shared/business/business-entity.types";
import type { TechnicalIssueListState } from "@/domains/coordination/shared/technical-issue-list";
import type { TechnicianData } from "../../shared/technician-workspace";
import { TECHNICAL_CASE_STAGES } from "../../shared/technical-cases";
import type { TechnicalCasePage, TechnicalCaseRow } from "../../shared/technical-cases";
import { updateTechnicalCaseNote } from "../../server/technician/technician-workspace.actions";
import { IssueDetail } from "../../client/technician/TechnicianWorkspace";
import { resolveMediaPreviewSrc } from "@/lib/media-profile";
import {readUiResponse,uiFeedbackMessage} from "@/domains/shared/feedback/read-ui-response";

import { TechnicalBulkVendor } from "./TechnicalBulkVendor";
const labels={ALL:"Tất cả",INSPECT:"Kiểm tra phân loại",PROCESSING:"Đang xử lý",DONE:"Đã xong"};
function Stage({stage,attention=false}:{stage:keyof typeof labels|"CANCELED";attention?:boolean}){return <VisualStatusSignal variant="dot" label={stage==="CANCELED"?"Đã hủy":labels[stage]} tone={stage==="PROCESSING"?"blue":attention&&stage==="INSPECT"?"amber":"slate"} indicator={stage==="PROCESSING"||attention&&stage==="INSPECT"}/>;}
const date=(value:string|null)=>value?new Intl.DateTimeFormat("vi-VN",{day:"2-digit",month:"2-digit",year:"numeric",timeZone:"Asia/Ho_Chi_Minh"}).format(new Date(value)):"Chưa có hạn";
function IssueOwner({item}:{item:TechnicianData["items"][number]}){const vendor=item.actionMode==="VENDOR",name=vendor?item.vendorName||"Chưa gán NCC":item.technicianName||"Chưa gán kỹ thuật",avatarUrl=vendor?item.vendorAvatarUrl:item.technicianAvatarUrl,assigned=vendor?!!item.vendorId:!!(item.technicianId||item.technicianName);return <span className="inline-flex min-w-0 items-center gap-1.5">{assigned&&<AdminUserAvatar size="xs" user={{name,avatarUrl}}/>}<span>{name}</span></span>;}
function CaseOwners({row}:{row:TechnicalCaseRow}){return <span className="inline-flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">{row.ownerDetails?row.ownerDetails.map(owner=><span key={`${owner.kind}:${owner.id||owner.label}`} className="inline-flex min-w-0 items-center gap-1.5">{(owner.id||owner.avatarUrl||owner.kind==="VENDOR")&&<AdminUserAvatar size="xs" user={{name:owner.label,avatarUrl:owner.avatarUrl}}/>}<span className="truncate">{owner.label}</span></span>):row.owners.join(", ")}</span>;}
function CaseProgress({row,compact=false}:{row:TechnicalCaseRow;compact?:boolean}){return <span className={styles.progressSummary}>{row.total>0?<ProgressMetric showPercentage={!compact} appearance="operation" tone={row.stage==="DONE"?"success":"default"} value={row.done/row.total*100} numerator={row.done} denominator={row.total} label={`Tiến độ ${row.refNo||row.title}: ${row.done}/${row.total} hạng mục hoàn thành`}/>:<span className="text-xs text-slate-500">Chưa có hạng mục</span>}{!compact&&(row.stage==="DONE"?<span className={styles.completedStage}>Đã xong</span>:<Stage stage={row.stage} attention/>)}</span>;}
function Photo({src,title}:{src:string|null;title:string}){const [failed,setFailed]=useState(false);const url=resolveMediaPreviewSrc(src);return url&&!failed?
 // eslint-disable-next-line @next/next/no-img-element -- Existing authenticated media URL; no new image access surface.
 <img src={url} alt={title} onError={()=>setFailed(true)} className="h-16 w-16 shrink-0 rounded-lg object-cover"/>:<span className="grid h-16 w-16 shrink-0 place-items-center rounded-lg bg-slate-100 text-xs text-slate-500">Đồng hồ</span>;}
async function read<T>(url:string,signal?:AbortSignal):Promise<T>{
 const fallback="Chưa tải được hồ sơ kỹ thuật. Vui lòng thử lại.";
 try{
  const response=await fetch(url,{cache:"no-store",signal});
  if(response.status===401)throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
  if(response.status===403)throw new Error("Bạn chưa có quyền xem hồ sơ kỹ thuật.");
  return await readUiResponse(response,fallback) as T;
 }catch(error){throw new Error(uiFeedbackMessage(error,fallback));}
}

function IssueExtras({autoEdit=false,id,canUpdate,canReadHistory,onSaved,onBusyChange,onDirtyChange,children}:{autoEdit?:boolean;children?:ReactNode;id:string;canUpdate:boolean;canReadHistory:boolean;onSaved:()=>void;onBusyChange:(busy:boolean)=>void;onDirtyChange:(dirty:boolean)=>void}){
 const [preview,setPreview]=useState<BusinessEntityPreview|null>(null),[error,setError]=useState(""),editPanel=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!canUpdate)return;const c=new AbortController();setPreview(null);setError("");void read<{preview:BusinessEntityPreview}>(`/api/admin/business-entity-preview?type=TECHNICAL_ISSUE&id=${encodeURIComponent(id)}`,c.signal).then(data=>setPreview(data.preview)).catch(e=>{if(!c.signal.aborted)setError(e.message);});return()=>c.abort();},[id,canUpdate]);
 useEffect(()=>{if(autoEdit&&preview?.edit)editPanel.current?.scrollIntoView({block:"start"});},[autoEdit,preview]);
 return <div ref={editPanel} className="scroll-mt-4 space-y-5">{canUpdate&&(error?<p role="alert" className="text-sm text-rose-700">{error}</p>:!preview?<p role="status" className="text-xs text-slate-500">Đang tải thông tin bổ sung…</p>:<>{preview.edit&&<TechnicalIssueEditPanel preview={preview} autoEdit={autoEdit} embedded onSaved={onSaved} onBusyChange={onBusyChange} onDirtyChange={onDirtyChange}/>} {preview.costCorrection&&<DoneTechnicalIssueCostPanel preview={preview} onSaved={onSaved}/>}</>)}{children}{canReadHistory&&<BusinessEntityHistoryPanel key={id} type="TECHNICAL_ISSUE" id={id}/>}</div>;
}

/** Probe only the opened TI; do not expose a disclosure that opens an empty panel. */
function useSupplementalAvailability(item:TechnicianData["items"][number]|undefined,canUpdate:boolean,canReadHistory:boolean){
 const [available,setAvailable]=useState(false),[error,setError]=useState(false),[retry,setRetry]=useState(0);
 const id=item?.id,version=item?.updatedAt,status=item?.executionStatus;
 const canEdit=canUpdate && !!status && !["CANCELED","CANCELLED"].includes(status);
 useEffect(()=>{
  setAvailable(false);setError(false);if(!id)return;
  const controller=new AbortController();
  const metadata=canEdit?read<{preview:BusinessEntityPreview}>(`/api/admin/business-entity-preview?type=TECHNICAL_ISSUE&id=${encodeURIComponent(id)}`,controller.signal).then(result=>!!(result.preview.edit||result.preview.costCorrection)):Promise.resolve(false);
  const history=canReadHistory?read<{items:unknown[];pagination?:{total?:number}}>(`/api/admin/business-entity-preview/activity?type=TECHNICAL_ISSUE&id=${encodeURIComponent(id)}&page=1`,controller.signal).then(result=>!!(result.items?.length||result.pagination?.total)):Promise.resolve(false);
  void Promise.all([metadata,history]).then(values=>{if(!controller.signal.aborted)setAvailable(values.some(Boolean));}).catch(()=>{if(!controller.signal.aborted)setError(true);});
  return()=>controller.abort();
 },[id,version,canEdit,canReadHistory,retry]);
 return {available,error,canEdit,retry:()=>setRetry(value=>value+1)};
}

function CaseNote({record,canUpdate,onBusyChange,onDirtyChange,onSaved}:{record:NonNullable<TechnicianData["caseNote"]>;onSaved:(note:string)=>void;canUpdate:boolean;onBusyChange:(value:boolean)=>void;onDirtyChange:(value:boolean)=>void}){
 const [editing,setEditing]=useState(false),[draft,setDraft]=useState(record.note),[original,setOriginal]=useState(record.note),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const editingRef=useRef(false),inFlight=useRef(false);
 const edit=(value:boolean)=>{editingRef.current=value;setEditing(value);setError("");};
 useEffect(()=>{if(!editingRef.current){setDraft(record.note);setOriginal(record.note);}},[record.note]);
 useEffect(()=>{onDirtyChange(editing&&draft!==original);},[editing,draft,original,onDirtyChange]);
 useEffect(()=>{onBusyChange(busy);},[busy,onBusyChange]);
 useEffect(()=>()=>{onDirtyChange(false);onBusyChange(false);},[onDirtyChange,onBusyChange]);
 async function save(){if(inFlight.current)return;inFlight.current=true;setBusy(true);setError("");try{const result=await updateTechnicalCaseNote({assessmentId:record.assessmentId,serviceRequestId:record.serviceRequestId,originalNote:original,note:draft});if(!result.ok){setError(result.error||"Chưa lưu được ghi chú chung.");return;}setOriginal(draft.trim());setDraft(draft.trim());edit(false);onSaved(draft.trim());}catch{setError("Chưa lưu được ghi chú chung. Kiểm tra rồi thử lại.");}finally{inFlight.current=false;setBusy(false);}}
 return <section className={`min-w-0 ${editing||original?`order-last basis-full ${styles.note} p-3`:""}`}>
  {editing?<><label htmlFor="technical-case-note" className="mb-2 block text-sm font-semibold">Ghi chú chung</label><textarea id="technical-case-note" value={draft} onChange={e=>setDraft(e.target.value)} rows={2} maxLength={4000} disabled={busy||!canUpdate} placeholder="Tình trạng hoặc lưu ý chung cho các hạng mục của đồng hồ này…" className="min-h-20 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"/><div className="mt-2 flex justify-end gap-2"><AdminButton variant="quiet" disabled={busy} onClick={()=>{setDraft(record.note);setOriginal(record.note);edit(false);}}>Bỏ qua</AdminButton><AdminButton variant="secondary" disabled={busy||!canUpdate||draft===original} onClick={()=>void save()}>{busy&&<Loader2 className="h-4 w-4 animate-spin"/>}Lưu ghi chú chung</AdminButton></div></>:original?<><div className="mb-1 flex items-center justify-between gap-3"><h3 className="text-sm font-semibold">Ghi chú chung</h3>{canUpdate&&<AdminButton variant="quiet" iconOnly aria-label="Sửa ghi chú chung" onClick={()=>edit(true)}><Pencil className={`h-4 w-4 ${ADMIN_UI.supportingActionIcon}`}/></AdminButton>}</div><p className="whitespace-pre-wrap text-sm text-slate-700">{original}</p></>:canUpdate?<AdminButton variant="quiet" onClick={()=>edit(true)}><Pencil aria-hidden="true" className={`h-4 w-4 ${ADMIN_UI.supportingActionIcon}`}/>Thêm ghi chú chung</AdminButton>:<p className="text-xs text-slate-500">Chưa có ghi chú chung.</p>}
  {error&&<p role="alert" className="mt-2 text-sm text-rose-700">{error}</p>}
 </section>;
}

function CaseDialog({id,focusId,onClose,onUpdated}:{id?:string;focusId?:string|null;onClose:()=>void;onUpdated:()=>void}){
 const [data,setData]=useState<TechnicianData|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true),[selected,setSelected]=useState(focusId||""),[busy,setBusy]=useState(false),[dirty,setDirty]=useState(false),[extras,setExtras]=useState(false);
 const [manualVendorUpdate,setManualVendorUpdate]=useState(false);
 const [editContent,setEditContent]=useState(0),editRequest=useRef(0);
 const [reviewFocus,setReviewFocus]=useState(0),reviewId=useId();
 const [pendingReviews,setPendingReviews]=useState<number|null>(null),reviewSection=useRef<HTMLDivElement>(null);
 const [reportBusy,setReportBusy]=useState(false),[reportDirty,setReportDirty]=useState(false);
 const [adding,setAdding]=useState(false),[addBusy,setAddBusy]=useState(false),[addDirty,setAddDirty]=useState(false);
 const [noteBusy,setNoteBusy]=useState(false),[noteDirty,setNoteDirty]=useState(false);
 const [extraBusy,setExtraBusy]=useState(false),[extraDirty,setExtraDirty]=useState(false);
 const caseId=useRef(id||"");
 const version=useRef(0),confirming=useRef(false),{confirm}=useAppDialog();
 const load=useCallback(async(page=1,issueId?:string)=>{const v=++version.current;setLoading(true);setError("");try{const p=new URLSearchParams({mode:"technical-case",page:String(page),...(issueId?{issueId}:{serviceRequestId:caseId.current})});const next=await read<TechnicianData>(`/api/admin/service-operation?${p}`);if(v!==version.current)return;caseId.current=next.items[0]?.serviceRequest.id||caseId.current;setData(next);setSelected(current=>next.items.some(item=>item.id===(issueId||current))?(issueId||current):next.items.find(item=>item.executionStatus==="IN_PROGRESS")?.id||next.items[0]?.id||"");setDirty(false);setExtraDirty(false);setBusy(false);setExtraBusy(false);}catch(e){if(v===version.current)setError(e instanceof Error?e.message:"Chưa tải được hồ sơ.");}finally{if(v===version.current){setLoading(false);setBusy(false);setExtraBusy(false);}}},[]);
 useEffect(()=>{void load(1,focusId||undefined);return()=>{void (++version.current);};},[load,focusId]);
 async function guard(action:()=>void,includeNote=false){if(busy||extraBusy||noteBusy||addBusy||reportBusy||confirming.current)return;confirming.current=true;try{if((dirty||extraDirty||addDirty||(includeNote&&(noteDirty||reportDirty))) && !await confirm({title:"Bỏ thay đổi chưa lưu?",message:"Các thay đổi hiện tại chưa được lưu.",confirmText:"Bỏ thay đổi",cancelText:"Tiếp tục sửa"}))return;setDirty(false);setExtraDirty(false);setAddDirty(false);setAdding(false);setExtras(false);setEditContent(0);setManualVendorUpdate(false);action();}finally{confirming.current=false;}}
 function saved(){setEditContent(0);setDirty(false);void load(data?.page||1);onUpdated();}
 const identity=data?.items[0]?.serviceRequest,progress=data?.caseProgress;
 const nextClassification=data?.items.find(item=>!["DONE","CANCELED","IN_PROGRESS"].includes(item.executionStatus));
 const nextProcessing=data?.items.find(item=>item.executionStatus==="IN_PROGRESS");
 const allDone=!!progress?.total&&progress.done===progress.total;
 const pendingReviewCount=data?.canUpdate&&data.caseVendorReports?.length?pendingReviews:null;
 const supplemental=useSupplementalAvailability(data?.items.find(item=>item.id===selected),!!data?.canUpdate&&!!data?.canReadActivity,!!data?.canReadHistory);
 return <AdminFormDialog layout="workspace" title={identity?.productTitle||"Hồ sơ kỹ thuật"} leading={identity?<Photo src={identity.imageUrl} title={identity.productTitle}/>:undefined} description={<span>{identity?.refNo}</span>} busy={busy||extraBusy||noteBusy||addBusy||reportBusy} onClose={()=>void guard(onClose,true)} footer={<div className="flex flex-wrap items-center justify-between gap-3"><span className="text-xs text-slate-500">{progress?`Shop hoàn tất ${progress.done}/${progress.total} hạng mục`:`${data?.total||0} hạng mục`}{progress?.canceled?` · ${progress.canceled} đã hủy`:""}</span>{progress?.cost!==null&&progress?.cost!==undefined&&<span className="text-sm font-semibold">{allDone?"Chi phí đã chốt: ":"Chi phí tạm tính: "}<AdminMoney amount={progress.cost}/>{progress.unknownCosts>0&&<small className="ml-1 font-normal text-slate-500">· {progress.unknownCosts} chưa có giá</small>}</span>}<AdminButton variant="quiet" disabled={busy||extraBusy||noteBusy||addBusy||reportBusy||loading} onClick={()=>void guard(()=>void load(data?.page||1))}><RefreshCw aria-hidden="true"/>Tải lại</AdminButton></div>}>
  {error&&<p role="alert" className="mb-4 text-sm text-rose-700">{error} <AdminButton variant="quiet" onClick={()=>void load(data?.page||1)}>Thử lại</AdminButton></p>}
  {data&&identity&&<div className="mb-2 flex flex-wrap items-center justify-end gap-2 border-b border-slate-100 pb-2">
   {progress&&<div className="mr-auto basis-full sm:basis-auto"><div className="w-32"><span className="mb-1 block text-xs text-slate-500">Shop hoàn tất</span><ProgressMetric appearance="quiet" numerator={progress.done} denominator={progress.total} value={progress.total?progress.done/progress.total*100:0} label="Tiến độ shop hoàn tất hồ sơ kỹ thuật"/></div></div>}
   {data?.caseNote&&<CaseNote key={data.caseNote.assessmentId} record={data.caseNote} onSaved={note=>setData(current=>current&&current.caseNote?{...current,caseNote:{...current.caseNote,note}}:current)} canUpdate={data.canUpdate&&!loading} onBusyChange={setNoteBusy} onDirtyChange={setNoteDirty}/>}
   {data.canUpdate&&<AdminButton variant="quiet" disabled={loading||busy||extraBusy||noteBusy||addBusy||reportBusy||adding} onClick={()=>void guard(()=>{setSelected("");setAdding(true);})}><Plus className={`h-4 w-4 ${ADMIN_UI.supportingActionIcon}`}/>Thêm hạng mục</AdminButton>}
  </div>}
  {data&&progress&&<div aria-label="Bước tiếp theo" className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2"><p className="text-sm text-slate-600">{allDone?"Hồ sơ đã hoàn tất.":progress.total===0&&progress.canceled>0?"Các hạng mục đã hủy.":pendingReviewCount?`${pendingReviewCount} báo cáo chờ shop nghiệm thu.`:data.canUpdate&&!!data.caseVendorReports?.length&&pendingReviews===null?"Xem tình trạng các hạng mục và báo cáo NCC bên dưới.":!data.canUpdate?"Theo dõi tiến độ và kết quả từng hạng mục.":nextClassification?"Phân loại và giao các hạng mục chưa bắt đầu.":nextProcessing?"Tiếp tục cập nhật các hạng mục đang xử lý.":"Hồ sơ còn hạng mục chưa hoàn tất."}</p>{!allDone&&data.canUpdate&&(pendingReviewCount?<AdminButton variant="quiet" density="compact" disabled={busy||extraBusy||noteBusy||addBusy||reportBusy} aria-controls={reviewId} onClick={()=>{setReviewFocus(value=>value+1);reviewSection.current?.focus({preventScroll:true});reviewSection.current?.scrollIntoView({block:"start",behavior:"smooth"});}}>Xem phần nghiệm thu<ChevronRight aria-hidden="true" className={`h-3.5 w-3.5 ${ADMIN_UI.supportingActionIcon}`}/></AdminButton>:nextClassification&&nextClassification.id!==selected?<AdminButton variant="quiet" density="compact" disabled={busy||extraBusy||noteBusy||addBusy||reportBusy} onClick={()=>void guard(()=>setSelected(nextClassification.id))}>Mở hạng mục cần phân loại<ChevronRight aria-hidden="true" className={`h-3.5 w-3.5 ${ADMIN_UI.supportingActionIcon}`}/></AdminButton>:null)}</div>}
  {adding&&data&&identity&&<TechnicalCaseAddItem serviceRequestId={identity.id} details={data.details} onCancel={()=>void guard(()=>setAdding(false))} onBusyChange={setAddBusy} onDirtyChange={setAddDirty} onCreated={id=>{setAdding(false);setAddDirty(false);setAddBusy(false);void load(1,id);onUpdated();}}/>}
  {loading?<p role="status" className="py-8 text-sm text-slate-500">Đang tải các hạng mục…</p>:!data?.items.length?<p className="py-8 text-sm text-slate-500">Không có TI trong phiếu.</p>:<div className="space-y-3">{data.items.map((item,index)=>{const open=selected===item.id,canManualVendor=data.canUpdate&&item.executionStatus==="IN_PROGRESS"&&item.actionMode==="VENDOR"&&item.vendorPortalActive&&!item.vendorReportIssueId,stage=item.executionStatus==="CANCELED"?"CANCELED":item.executionStatus==="DONE"?"DONE":item.executionStatus==="IN_PROGRESS"?"PROCESSING":"INSPECT";return <AdminGroupedPanel key={item.id} title={`${(data.page-1)*data.pageSize+index+1}. ${item.summary}`} layout="rows" className={styles.issuePanel} header={
   <div className="flex items-center gap-3">
    <div className="flex min-w-0 flex-1 items-start gap-2">
     <AdminButton type="button" variant="contextual" aria-expanded={open} disabled={busy||extraBusy||noteBusy||addBusy||reportBusy} onClick={()=>void guard(()=>setSelected(open?"":item.id))} className="min-w-0 text-left"><span className="min-w-0 flex-1"><span><span className="block text-sm font-semibold text-slate-950">{(data.page-1)*data.pageSize+index+1}. {item.summary}</span><span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500"><IssueOwner item={item}/><span>· {date(item.expectedCompletionAt)}</span></span></span></span></AdminButton>

    </div>
    {open&&data.canUpdate&&data.canReadActivity&&!["DONE","CANCELED","CANCELLED"].includes(item.executionStatus)&&<AdminButton type="button" variant="quiet" density="compact" iconOnly iconLevel={2} aria-label="Sửa nội dung TI" title="Sửa nội dung TI" disabled={busy||extraBusy||noteBusy||addBusy||reportBusy} onClick={()=>void guard(()=>{setExtras(true);setEditContent(++editRequest.current);})}><Pencil aria-hidden="true" className="h-3.5 w-3.5"/></AdminButton>}
    <AdminButton type="button" variant="contextual" aria-label={open?"Thu gọn hạng mục":"Mở hạng mục"} aria-expanded={open} disabled={busy||extraBusy||noteBusy||addBusy||reportBusy} onClick={()=>void guard(()=>setSelected(open?"":item.id))} className="flex shrink-0 items-center gap-3 text-left"><span className="shrink-0 space-y-1 text-right">{stage==="PROCESSING"&&item.vendorReportedComplete?<VisualStatusSignal variant="dot" label="NCC đã làm xong" tone="slate" indicator={false}/>:<Stage stage={stage}/>}<span className="block text-xs text-slate-500">{item.actualCost!==null||item.vendorReportedCost!=null||item.estimatedCost!==null?<>{item.actualCost!==null?"Đã chốt: ":item.vendorReportedCost!=null?"NCC đề nghị: ":"Dự kiến: "}<AdminMoney amount={item.actualCost??item.vendorReportedCost??item.estimatedCost}/></>:"Chưa có chi phí"}</span></span><ChevronRight aria-hidden="true" strokeWidth={1.5} className={`h-3.5 w-3.5 shrink-0 self-center text-slate-400 transition-transform duration-150 motion-reduce:transition-none ${open?"rotate-90":""}`}/></AdminButton>
   </div>}>

   {open&&<div className={styles.issueBody}><IssueDetail key={item.id+item.updatedAt} item={item} data={data} embedded onClose={()=>{}} onSaved={saved} onReload={()=>void load(data.page)} onBusyChange={setBusy} onDirtyChange={setDirty} confirmCompletion={cost=>confirm({title:"Hoàn thành TI?",message:`Xác nhận hoàn tất hạng mục với chi phí ${new Intl.NumberFormat("vi-VN").format(cost)} ₫.`,confirmText:"Hoàn thành",cancelText:"Kiểm tra lại"})}/>{(editContent||supplemental.available||canManualVendor)&&<div className="mt-2"><AdminButton type="button" variant="contextual" density="compact" className="inline-flex items-center justify-start gap-1 text-left text-xs text-slate-600" aria-label="Thông tin bổ sung & lịch sử" disabled={busy||extraBusy||noteBusy||addBusy||reportBusy} aria-expanded={extras} onClick={()=>extras?void guard(()=>setExtras(false)):setExtras(true)}><ChevronRight aria-hidden="true" strokeWidth={1.5} className={`h-3 w-3 shrink-0 text-slate-500 transition-transform motion-reduce:transition-none ${extras?"rotate-90":""}`}/><span>Thông tin thêm</span></AdminButton>{extras&&<div className="mt-2 rounded-lg bg-slate-50 p-3"><IssueExtras key={`${item.id}:edit:${editContent}`} autoEdit={!!editContent} id={item.id} canUpdate={supplemental.canEdit&&!manualVendorUpdate} canReadHistory={!!data.canReadHistory} onSaved={saved} onBusyChange={setExtraBusy} onDirtyChange={setExtraDirty}>
 {canManualVendor&&<section className="space-y-3"><AdminButton variant="quiet" disabled={extraBusy} aria-expanded={manualVendorUpdate} onClick={()=>void guard(()=>{setExtras(true);setManualVendorUpdate(!manualVendorUpdate);})}><Pencil aria-hidden="true" className={`h-4 w-4 ${ADMIN_UI.supportingActionIcon}`}/>{manualVendorUpdate?"Thu gọn cập nhật thay NCC":"Cập nhật thay NCC"}</AdminButton>{manualVendorUpdate&&<IssueDetail key={`manual-${item.id}-${item.updatedAt}`} item={item} data={data} embedded manualVendorOnly onClose={()=>{}} onSaved={saved} onReload={()=>void load(data.page)} onBusyChange={setExtraBusy} onDirtyChange={setExtraDirty} confirmCompletion={cost=>confirm({title:"Hoàn thành TI thay NCC?",message:`Xác nhận chi phí ${new Intl.NumberFormat("vi-VN").format(cost)} ₫.`,confirmText:"Hoàn thành",cancelText:"Kiểm tra lại"})}/>}</section>}
 </IssueExtras></div>}</div>}{supplemental.error&&<p className="mt-2 text-xs text-slate-500">Chưa kiểm tra được thông tin bổ sung. <AdminButton variant="quiet" density="compact" onClick={supplemental.retry}>Thử lại</AdminButton></p>}</div>}
  </AdminGroupedPanel>;})}{data.total>data.pageSize&&<AdminListFooter total={data.total} unit="TI trong phiếu" page={data.page} totalPages={Math.ceil(data.total/data.pageSize)} onPrevious={()=>void guard(()=>void load(data.page-1))} onNext={()=>void guard(()=>void load(data.page+1))}/> }</div>}
  {data?.canUpdate&&!!data.caseVendorReports?.length&&<div ref={reviewSection} id={reviewId} tabIndex={-1} className="scroll-mt-4"><TechnicalCaseVendorReports reports={data.caseVendorReports} onSaved={saved} onBusyChange={setReportBusy} onDirtyChange={setReportDirty} onPendingReviewChange={setPendingReviews} focusRequest={reviewFocus}/></div>}
 </AdminFormDialog>;
}

export default function TechnicalCaseList({state,onStateChange,query="",priorityFilter="ALL",doneRange,onDoneRangeChange,onUpdated,focusedIssueId,stageNavigation="inline",onCountsChange}:{stageNavigation?:"inline"|"external";onCountsChange?:(counts:Record<string,number>)=>void;state:TechnicalIssueListState;onStateChange:(state:TechnicalIssueListState)=>void;query?:string;priorityFilter?:string;doneRange:string;onDoneRangeChange:(range:"14D"|"30D"|"ALL")=>void;onUpdated:()=>void;focusedIssueId?:string|null}){
 const [data,setData]=useState<TechnicalCasePage|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(""),[refresh,setRefresh]=useState(0),[selected,setSelected]=useState<string|null>(null),[focus,setFocus]=useState<string|null>(null);
 const [checked,setChecked]=useState<string[]>([]),[bulk,setBulk]=useState<string[]|null>(null);
 useEffect(()=>setChecked([]),[query,state.scope,state.page,priorityFilter]);
 const filterKey=[query,priorityFilter,state.attention,doneRange].join("|");const previousFilter=useRef(filterKey);
 useEffect(()=>{if(previousFilter.current!==filterKey){previousFilter.current=filterKey;if(state.page!==1)onStateChange({...state,page:1});}},[filterKey,state,onStateChange]);
 const change=(patch:Partial<TechnicalIssueListState>)=>onStateChange({...state,...patch,page:1});
 useEffect(()=>{const c=new AbortController();setLoading(true);setError("");const params=new URLSearchParams({mode:"technical-cases",scope:state.scope,sort:state.sort,attention:state.attention,page:String(state.page),q:query,priority:priorityFilter,doneRange});const timer=setTimeout(()=>void read<TechnicalCasePage>(`/api/admin/service-operation?${params}`,c.signal).then(next=>{setData(next);onCountsChange?.(next.counts);}).catch(e=>{if(!c.signal.aborted)setError(e.message);}).finally(()=>{if(!c.signal.aborted)setLoading(false);}),150);return()=>{clearTimeout(timer);c.abort();};},[state.scope,state.sort,state.attention,state.page,query,priorityFilter,doneRange,refresh,onCountsChange]);
 useEffect(()=>{if(focusedIssueId){setFocus(focusedIssueId);setSelected(null);}},[focusedIssueId]);
 function updated(){setRefresh(value=>value+1);onUpdated();}
 return <div className={`space-y-4 ${styles.caseList}`} aria-busy={loading}>
  {stageNavigation==="inline"&&<div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-2" role="group" aria-label="Tình trạng hồ sơ kỹ thuật">{TECHNICAL_CASE_STAGES.map(({key,label})=><AdminButton key={key} variant="quiet" density="compact" aria-pressed={state.scope===key} onClick={()=>change({scope:key as TechnicalIssueListState["scope"]})}>{label}<span className="tabular-nums text-slate-500">{data?.counts[key as keyof typeof labels]??0}</span></AdminButton>)}</div><div className="flex flex-wrap gap-2"><select className="min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm" aria-label="Sắp xếp hồ sơ kỹ thuật" value={state.sort} onChange={e=>change({sort:e.target.value as TechnicalIssueListState["sort"]})}><option value="PRIORITY">Ưu tiên trước</option><option value="DUE">Hạn gần nhất</option><option value="UPDATED">Mới cập nhật</option></select>{["ALL","DONE"].includes(state.scope)&&<select className="min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm" aria-label="Thời gian đã xong" value={doneRange} onChange={e=>onDoneRangeChange(e.target.value as "14D"|"30D"|"ALL")}><option value="14D">14 ngày</option><option value="30D">30 ngày</option><option value="ALL">Tất cả</option></select>}</div></div>}
  {error&&<p role="alert" className="text-sm text-rose-700">{error} <AdminButton variant="quiet" onClick={()=>setRefresh(value=>value+1)}>Thử lại</AdminButton></p>}
  {loading&&<p role="status" className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-4 w-4 animate-spin"/>Đang tải hồ sơ kỹ thuật…</p>}
  {checked.length>0&&<div className="flex items-center gap-3" data-technical-bulk-toolbar><AdminButton variant="primary" disabled={loading} onClick={()=>setBulk([...checked])}>Giao NCC · {checked.length} watch</AdminButton></div>}{bulk&&<TechnicalBulkVendor ids={bulk} onClose={()=>setBulk(null)} onSaved={()=>{setBulk(null);setChecked([]);updated();}}/>}
  <AdminDataTable
    label="Hồ sơ kỹ thuật theo đồng hồ"
    items={data?.items ?? []}
    rowKey={(row) => row.id}
    loading={loading}
    mobile="stack"
    minWidth={1200}
    empty={error ? "" : "Không có hồ sơ khớp bộ lọc."}
    selection={{
      selectedKeys: new Set(checked),
      onChange: (keys) => setChecked([...keys]),
      isDisabled: (row) => row.stage === "DONE",
      label: (row) => `Chọn ${row.refNo || row.title}`,
      pageLabel: "Chọn các watch trên trang",
    }}
    columns={[
      {
        key: "identity",
        label: "Đồng hồ / Phiếu dịch vụ",
        primary: true,
        width: "38%",
        cell: (row) => (
          <>
            <AdminButton
              variant="contextual"
              aria-label={`Mở hồ sơ ${row.refNo || row.title}`}
              className={`${styles.mobileIdentity} flex w-full items-center gap-3 text-left`}
              onClick={() => {
                setFocus(null);
                setSelected(row.id);
              }}
            >
              <Photo src={row.imageUrl} title={row.title} />
              <span className="min-w-0 flex-1">
                <span className={`block font-semibold text-slate-950 ${styles.rowTitle}`}>
                  {row.title || row.sku || "Đồng hồ"}
                </span>
                <span className={`mt-1 block text-xs text-slate-500 ${styles.caseReference}`}>
                  {row.refNo || "Chưa có mã phiếu"} · {row.total} TI
                </span>
                <span className={styles.mobileSummary}>
                  <span className={styles.mobileBand}><CaseProgress row={row} compact/>
                  <span className={styles.mobileOwner}>{(row.ownerDetails?.some(owner=>owner.id||owner.avatarUrl||owner.kind==="VENDOR")||!row.ownerDetails&&row.owners.some(owner=>owner!=="Kỹ thuật"&&owner!=="Nội bộ"))&&<CaseOwners row={row}/>}</span></span>
                </span>
              </span>
              {row.dueAt&&<span className={styles.mobileDue}><span>{date(row.dueAt)}</span>{row.overdue&&<AdminOverdueIcon/>}</span>}
              <ChevronRight className={styles.mobileChevron} size={16} aria-hidden="true"/>
            </AdminButton>
          </>
        ),
      },
      {
        key: "progress",
        label: "Tiến độ",
        width: "18%",
        cell: (row) => (
          <CaseProgress row={row}/>
        ),
      },
      {
        key: "owner",
        label: "Người xử lý / NCC",
        width: "22%",
        cell: (row) => (
          <>
            <CaseOwners row={row}/>
          </>
        ),
      },
      {
        key: "due",
        label: "Hạn gần nhất",
        width: "12%",
        cell: (row) => (
          <>
            <span className="inline-flex items-center gap-1.5">
              {date(row.dueAt)}
              {row.overdue && <AdminOverdueIcon />}
            </span>
          </>
        ),
      },
      {
        key: "cost",
        label: "Chi phí",
        width: "10%",
        align: "end",
        cell: (row) => (
          <>
            {row.cost === null ? (
              <span className="text-xs text-slate-500">Chưa xác định</span>
            ) : (
              <AdminMoney amount={row.cost} />
            )}{" "}
            {!!row.unknownCosts && row.cost !== null && (
              <span className="mt-1 block text-xs text-slate-500">
                {row.unknownCosts} TI chưa có giá
              </span>
            )}
          </>
        ),
      },
      {
        key: "actions",
        label: "Thao tác",
        width: 80,
        align: "end",
        sticky: true,
        cell: (row) => (
          <>
            <AdminRowActionMenu
              iconOnly
              status={null}
              label={`Thao tác hồ sơ ${row.refNo}`}
              actions={[
                {
                  key: "open",
                  label: "Mở hồ sơ kỹ thuật",
                  icon: <Wrench />,
                  onSelect: () => {
                    setFocus(null);
                    setSelected(row.id);
                  },
                },
              ]}
            />
          </>
        ),
      },
    ]}
  />

  {data&&<AdminListFooter total={data.total} unit="hồ sơ kỹ thuật" page={data.page} totalPages={Math.max(1,Math.ceil(data.total/data.pageSize))} onPrevious={()=>onStateChange({...state,page:data.page-1})} onNext={()=>onStateChange({...state,page:data.page+1})}/>}
  {(selected||focus)&&<CaseDialog key={selected||focus} id={selected||undefined} focusId={focus} onClose={()=>{setSelected(null);setFocus(null);}} onUpdated={updated}/>}
 </div>;
}

