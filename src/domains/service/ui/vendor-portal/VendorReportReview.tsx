"use client";
import { ChevronDown, Pencil } from "lucide-react";
import { TECHNICAL_PART_LABELS } from "../../shared/vendor-technical";
import { useCallback, useEffect, useId, useState } from "react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { ADMIN_UI } from "@/domains/shared/ui/admin-design-contract";
import type { getStaffVendorReport } from "../../server/vendor-portal/vendor-review.service";

type ReviewData = Awaited<ReturnType<typeof getStaffVendorReport>>;
export default function VendorReportReview({ issueId, onSaved,onBusyChange,onDirtyChange,onReviewStatusChange,focusRequest=0,embedded=false,scope="issue" }: { issueId: string; onSaved?: () => void;onBusyChange?:(busy:boolean)=>void;onDirtyChange?:(dirty:boolean)=>void;onReviewStatusChange?:(pending:boolean)=>void;focusRequest?:number;embedded?:boolean;scope?:"issue"|"case" }) {
  const endpoint = `/api/admin/technical-issues/${encodeURIComponent(issueId)}/vendor-report`;
  const [data, setData] = useState<ReviewData | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const [editingInstructions,setEditingInstructions]=useState(false);
  const [detailsOpen,setDetailsOpen]=useState<boolean|null>(null),detailsId=useId();
  const [instructions, setInstructions] = useState(""), [note, setNote] = useState("");
  useEffect(()=>{onBusyChange?.(busy);},[busy,onBusyChange]);
  useEffect(()=>{onDirtyChange?.(!!data && (instructions!==(data.report?.instructions||"") || !!note.trim()));},[data,instructions,note,onDirtyChange]);
  const pendingReview=!!data&&data.report?.status==="SUBMITTED"&&!["DONE","CANCELED"].includes(data.executionStatus);
  useEffect(()=>{if(data)onReviewStatusChange?.(pendingReview);},[data,pendingReview,onReviewStatusChange]);
  useEffect(()=>{if(focusRequest&&pendingReview)setDetailsOpen(true);},[focusRequest,pendingReview]);
  const load = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch(endpoint, { cache: "no-store", signal });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Chưa tải được báo cáo vendor.");
    setData(result); setInstructions(result.report?.instructions || ""); setNote("");
  }, [endpoint]);
  useEffect(() => { const controller = new AbortController(); void load(controller.signal).catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Chưa tải được báo cáo."); }); return () => controller.abort(); }, [load]);
  async function save(action: "instructions" | "return" | "accept") {
    if (!data || busy) return;

    if (action === "return" && !note.trim()) { setError("Cần nhập nội dung yêu cầu vendor bổ sung."); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, issueVersion: data.issueVersion, reportVersion: data.report?.version || 0, note: action === "instructions" ? instructions : note }) });
      const result = await response.json();
      if (!response.ok) { setError(result.message || "Chưa lưu được kết quả nghiệm thu."); return; }
      await load(); if(action==="instructions")setEditingInstructions(false);else setDetailsOpen(null); onSaved?.();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Chưa xác nhận được kết quả. Tải lại trước khi thử lại."); }
    finally { setBusy(false); }
  }
  const ended = data && ["DONE", "CANCELED"].includes(data.executionStatus);
  const expanded=scope!=="case"||(detailsOpen??pendingReview);
  const reportDirty=!!data&&(instructions!==(data.report?.instructions||"")||!!note.trim());
  const input = ADMIN_UI.input + " mt-1.5 min-h-11 w-full px-3 py-2 text-sm";
  return <section className={scope==="case"?"space-y-4 border-b border-slate-100 pb-5 last:border-0 last:pb-0":embedded?"space-y-4 border-t border-slate-100 pt-4":"space-y-4 rounded-xl border border-blue-100 bg-blue-50/50 p-4"}>
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><h3 className={ADMIN_UI.sectionTitle}>{scope==="case"?(data?.vendorName||"Nhà cung cấp"):"Cập nhật từ vendor"}</h3>{data && scope!=="case" && <p className="mt-1 text-sm font-medium text-slate-950">{data.title}</p>}{data && <p className={ADMIN_UI.sectionDescription}>{scope!=="case"&&`${data.vendorName || "Vendor được giao"} · `}{data.executionStatus === "CANCELED" ? "Đã hủy" : data.report?.status === "ACCEPTED" ? "Đã nghiệm thu" : data.executionStatus === "DONE" ? "Shop đã hoàn tất" : data.report?.status === "SUBMITTED" ? "Chờ shop nghiệm thu" : data.report?.status === "RETURNED" ? "Đã yêu cầu bổ sung" : "Chưa báo hoàn tất"}</p>}{scope==="case"&&data&&<p className="mt-1 text-sm font-semibold tabular-nums text-slate-900">{(data.finalCost??data.report?.proposedCost)!=null?`${new Intl.NumberFormat("vi-VN").format((data.finalCost??data.report?.proposedCost)!)} ₫`:"Chưa có chi phí"}{!!data.report?.items.length&&<span className="ml-2 text-xs font-normal text-slate-500">· NCC đã làm {data.report.items.filter(item=>item.completed).length}/{data.report.items.length} hạng mục</span>}</p>}</div>{scope==="case"&&<AdminButton type="button" variant={!expanded&&pendingReview?"primary":"secondary"} density="compact" aria-expanded={expanded} aria-controls={detailsId} disabled={!data||busy||reportDirty||editingInstructions} onClick={()=>setDetailsOpen(!expanded)}>{expanded?"Thu gọn báo cáo":pendingReview?"Mở nghiệm thu":"Xem báo cáo"}<ChevronDown aria-hidden="true" className={`h-3.5 w-3.5 transition-transform ${expanded?"rotate-180":""}`}/></AdminButton>}</div>
    {error && <p role="alert" className="text-sm text-rose-700">{error} <AdminButton density="compact" variant="quiet" disabled={busy} onClick={() => void load().catch(cause => setError(cause.message))}>Tải lại</AdminButton></p>}
    {!data ? <p className={ADMIN_UI.metadata}>Đang tải báo cáo...</p> : expanded&&<div id={detailsId} className="space-y-4">
      {scope==="case"&&!ended&&!editingInstructions&&<div className="flex justify-end"><AdminButton variant="quiet" disabled={busy} onClick={()=>setEditingInstructions(true)}><Pencil aria-hidden="true" className={`h-4 w-4 ${ADMIN_UI.supportingActionIcon}`}/>{instructions?"Sửa hướng dẫn NCC":"Thêm hướng dẫn NCC"}</AdminButton></div>}
      {scope==="case"&&!editingInstructions ? <>
        {instructions && <div><h4 className="text-xs font-medium text-slate-600">Hướng dẫn cho NCC</h4><p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{instructions}</p></div>}
      </> : <div className={scope==="case"?"space-y-3 rounded-lg bg-white p-3":"contents"}>
        <label className="block text-xs text-slate-600">Hướng dẫn dành cho vendor<textarea value={instructions} onChange={event => setInstructions(event.target.value)} rows={2} maxLength={4000} disabled={busy || Boolean(ended)} className={input} /></label>
        {!ended && <div className={scope==="case"?"flex justify-end gap-2":"contents"}>{scope==="case"&&<AdminButton variant="quiet" disabled={busy} onClick={()=>{setInstructions(data.report?.instructions||"");setEditingInstructions(false);}}>Bỏ qua</AdminButton>}<AdminButton variant={scope==="case"?"primary":"secondary"} density="compact" disabled={busy || instructions === (data.report?.instructions || "")} onClick={() => void save("instructions")}>Lưu hướng dẫn</AdminButton></div>}
      </div>}
      {data.report?.progressNote && <div><h4 className="text-xs font-medium text-slate-600">{scope==="case"?"Cập nhật từ NCC":"Tiến độ vendor"}</h4><p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{data.report.progressNote}</p></div>}
      {data.report?.replacementPartCodes?.length ? <p className={ADMIN_UI.metadata}>Linh kiện NCC cập nhật: {data.report.replacementPartCodes.map(code=>TECHNICAL_PART_LABELS[code] || code).join(", ")}</p> : null}
      {data.report?.resolutionNote && <div><h4 className="text-xs font-medium text-slate-600">Kết quả đề nghị nghiệm thu</h4><p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{data.report.resolutionNote}</p></div>}
      {!!data.report?.items.length && <ul data-admin-rows className="divide-y divide-slate-100">{data.report.items.map((item,index)=><li key={index} className="flex items-start justify-between gap-3 py-2 text-sm"><span>{item.name}<span className="block text-xs text-slate-500">{scope==="case"?(item.completed?"NCC đã làm xong":"NCC chưa làm xong"):(item.completed?"Đã hoàn thành":"Chưa hoàn thành")}</span></span><span className="shrink-0 tabular-nums">{item.cost===null?"Chưa có giá":new Intl.NumberFormat("vi-VN").format(item.cost)+" ₫"}</span></li>)}</ul>}
      {scope!=="case"&&data.report?.proposedCost != null && <p className="text-sm text-slate-700">Chi phí NCC cập nhật: <strong className="tabular-nums">{new Intl.NumberFormat("vi-VN").format(data.report.proposedCost)} ₫</strong></p>}
      {scope!=="case"&&data.executionStatus === "DONE" && data.finalCost != null && <p className="text-sm font-semibold tabular-nums text-slate-950">Đã nghiệm thu: {new Intl.NumberFormat("vi-VN").format(data.finalCost)} ₫</p>}
      {!ended && data.report?.status === "SUBMITTED" && <div className={scope==="case"?"space-y-4 rounded-lg bg-white p-3":"space-y-4 border-t border-blue-100 pt-4"}>

        <label className="block text-xs text-slate-600">Nhận xét / nội dung cần bổ sung<textarea value={note} onChange={event => setNote(event.target.value)} rows={3} maxLength={4000} disabled={busy} className={input} /></label>
        <div className="flex flex-wrap justify-end gap-2"><AdminButton variant="secondary" disabled={busy||(scope==="case"&&instructions!==(data.report?.instructions||""))} onClick={() => void save("return")}>Yêu cầu bổ sung</AdminButton><AdminButton variant="primary" disabled={busy||(scope==="case"&&instructions!==(data.report?.instructions||""))} onClick={() => void save("accept")}>Xác nhận nghiệm thu</AdminButton></div>
        <p className={ADMIN_UI.metadata}>Nghiệm thu sẽ hoàn tất các hạng mục thuộc báo cáo và tạo khoản thanh toán theo quy trình hiện tại.</p>
      </div>}
    </div>}
  </section>;
}
