"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminButton, AdminAnchorAction, AdminDisclosureSummary } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { ADMIN_UI, AdminPageCanvas, AdminPageHeader } from "@/domains/shared/ui/admin-design-contract";
import { VisualStatusSignal } from "@/domains/shared/ui/signals/VisualStatusSignal";
import type { VendorTechnicalItem, VendorTechnicalPage } from "../../shared/vendor-technical";

const labels: Record<VendorTechnicalItem["stage"], string> = { READY: "Chưa xử lý", PROCESSING: "Đang xử lý", WAITING_REVIEW: "Chờ shop nghiệm thu", RETURNED: "Cần bổ sung", DONE: "Đã nghiệm thu", CANCELED: "Đã hủy", WAITING_SHOP: "Chờ shop xác nhận" };
const money = (value: number | null) => value === null ? "Chưa ghi nhận" : new Intl.NumberFormat("vi-VN").format(value) + " ₫";
const date = (value: string | null) => value ? new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(value)) : "Chưa có hạn";

function VendorWatchImage({item,large=false}:{item:VendorTechnicalItem;large?:boolean}) {
  const [failed,setFailed]=useState(false);
  if(!item.imageUrl || failed) return <span className="grid h-14 w-14 shrink-0 place-items-center rounded-lg bg-slate-100 text-xs text-slate-500">Chưa có ảnh</span>;
  // eslint-disable-next-line @next/next/no-img-element -- Authenticated assignment-scoped image endpoint; no generic optimizer.
  return <img src={item.imageUrl} alt={item.watchTitle} loading="lazy" onError={()=>setFailed(true)} className={large?"mt-4 h-40 w-full rounded-lg object-contain":"h-14 w-14 shrink-0 rounded-lg object-cover"} />;
}

function ReportEditor({ item, details, onClose, onSaved }: { item: VendorTechnicalItem; details: NonNullable<VendorTechnicalPage["details"]>; onClose: () => void; onSaved: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [progressNote, setProgressNote] = useState(item.report.progressNote), [resolutionNote, setResolutionNote] = useState(item.report.resolutionNote);
  const [cost, setCost] = useState(item.report.proposedCost === null ? "" : String(item.report.proposedCost)), [days, setDays] = useState("1");
  const [detailId,setDetailId]=useState(item.technicalDetailCatalogId || "");
  const options=details.filter(option=>option.area===(item.area || "GENERAL"));
  const [parts, setParts] = useState<string[]>(item.report.replacementPartCodes || []);
  const ended = ["DONE", "CANCELED", "WAITING_REVIEW", "WAITING_SHOP"].includes(item.stage) || item.report.status === "ACCEPTED";
  useEffect(() => { const element = dialog.current; element?.showModal(); return () => element?.close(); }, []);
  async function save(action: "save" | "start" | "submit") {
    if (inFlight.current) return;
    if (!detailId && item.stage === "READY") {setError("Vui lòng chọn danh mục kỹ thuật.");return;}
    if (cost.trim() && (!Number.isSafeInteger(Number(cost)) || Number(cost) < 0)) { setError("Tiền công phải là số tiền VND hợp lệ."); return; }
    if (action === "submit" && (!resolutionNote.trim() || !cost.trim())) { setError("Cần nhập kết quả và tiền công/chi phí của bạn."); return; }
    inFlight.current = true; setBusy(true); setError("");
    try {
      const response = await fetch(`/api/vendor/technical/${encodeURIComponent(item.id)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, replacementPartCodes: parts, ...(detailId ? {technicalDetailCatalogId:detailId} : {}), issueVersion: item.issueVersion, reportVersion: item.report.version, progressNote, resolutionNote, proposedCost: cost.trim() ? Number(cost) : null, ...(item.stage === "READY" ? { expectedWorkingDays: Number(days) } : {}) }) });
      const result = await response.json();
      if (!response.ok) { setError(result.message || "Chưa cập nhật được phiếu."); return; }
      onSaved();
    } catch { setError("Chưa xác nhận được kết quả. Tải lại phiếu trước khi thử lại."); }
    finally { inFlight.current = false; setBusy(false); }
  }
  const input = ADMIN_UI.input + " min-h-11 w-full px-3 py-2 text-sm";
  return <dialog ref={dialog} aria-labelledby="vendor-report-title" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }} className="fixed inset-0 m-0 h-[100dvh] max-h-[100dvh] w-full max-w-full overflow-y-auto bg-white p-4 backdrop:bg-slate-950/30 sm:m-auto sm:h-auto sm:max-h-[90dvh] sm:max-w-xl sm:rounded-2xl sm:p-5">
    <div className="flex items-start justify-between gap-3">
      <div><h2 id="vendor-report-title" className="text-lg font-bold text-slate-950">{item.title}</h2><p className={ADMIN_UI.metadata}>{item.watchTitle} · {item.reference}</p></div>
      <AdminButton variant="quiet" density="compact" disabled={busy} onClick={onClose}>Đóng</AdminButton>
    </div>
    <VendorWatchImage item={item} large />
    <p className="mt-3 text-sm text-slate-600">{labels[item.stage]}</p>
    {item.report.instructions && <section className="mt-4 rounded-xl bg-blue-50 p-4"><h3 className={ADMIN_UI.sectionTitle}>Yêu cầu từ shop</h3><p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{item.report.instructions}</p></section>}
    {item.report.reviewNote && <p className="mt-4 whitespace-pre-wrap text-sm text-slate-700">Shop phản hồi: {item.report.reviewNote}</p>}
    {error && <div role="alert" className="mt-4 text-sm text-rose-700">{error} <AdminButton variant="quiet" density="compact" disabled={busy} onClick={onSaved}>Tải lại</AdminButton></div>}
    <form className="mt-4 space-y-4" onSubmit={event => { event.preventDefault(); void save("save"); }}>
      <label className="block text-xs font-medium text-slate-600">Danh mục kỹ thuật<select aria-label="Danh mục kỹ thuật" value={detailId} onChange={event=>{setDetailId(event.target.value);setParts([]);}} disabled={ended || busy} className={input+" mt-1.5"}><option value="">Chọn phần cần xử lý</option>{options.map(option=><option key={option.id} value={option.id}>{option.name}</option>)}</select></label>
      <label className="block text-xs font-medium text-slate-600">Cập nhật xử lý<textarea value={progressNote} onChange={event => setProgressNote(event.target.value)} disabled={ended || busy} maxLength={4000} rows={3} className={input + " mt-1.5"} /></label>
      <label className="block text-xs font-medium text-slate-600">Kết quả công việc<textarea value={resolutionNote} onChange={event => setResolutionNote(event.target.value)} disabled={ended || busy} maxLength={4000} rows={3} className={input + " mt-1.5"} /></label>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="block text-xs font-medium text-slate-600">Tiền công/chi phí của bạn (VND)<input value={cost} onChange={event => setCost(event.target.value)} inputMode="numeric" disabled={ended || busy} className={input + " mt-1.5"} /></label>
        {item.stage === "READY" && <label className="block text-xs font-medium text-slate-600">Số ngày dự kiến<input type="number" min={1} max={365} value={days} onChange={event => setDays(event.target.value)} disabled={busy} className={input + " mt-1.5"} /></label>}
      </div>
      {options.find(option=>option.id===detailId)?.code === "MOVEMENT_REPLACE_PARTS" && <details><AdminDisclosureSummary className="text-xs text-slate-600">Linh kiện thay thế (nếu có)</AdminDisclosureSummary><div className="mt-2 flex flex-wrap gap-3">{[["MOVEMENT_COMPLETE", "Bộ máy"], ["MAINSPRING", "Dây cót"], ["GEAR", "Bánh răng"], ["BALANCE_WHEEL", "Bánh lắc"], ["BALANCE_STAFF", "Trục lắc"], ["HAIRSPRING", "Dây tóc"]].map(([code, label]) => <label key={code} className="flex items-center gap-2 text-xs"><input type="checkbox" disabled={ended || busy} checked={parts.includes(code)} onChange={event => setParts(current => event.target.checked ? [...current, code] : current.filter(item => item !== code))} />{label}</label>)}</div></details>}
      {item.stage === "DONE" && <p className="text-sm font-semibold text-slate-950">Đã nghiệm thu: {money(item.finalCost)}</p>}
      {!ended && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
        <AdminButton variant="secondary" type="submit" disabled={busy}>Lưu cập nhật</AdminButton>
        {item.stage === "READY" && <AdminButton variant="primary" type="button" disabled={busy} onClick={() => void save("start")}>Bắt đầu xử lý</AdminButton>}
        {["PROCESSING", "RETURNED"].includes(item.stage) && <AdminButton variant="primary" type="button" disabled={busy} onClick={() => void save("submit")}>Báo hoàn tất</AdminButton>}
      </div>}
      <p className={ADMIN_UI.metadata}>Chi phí do bạn cập nhật. Shop kiểm tra và nghiệm thu hoặc trả lại để bạn điều chỉnh.</p>
    </form>
  </dialog>;
}

export default function VendorTechnicalWorkspace({ data }: { data: VendorTechnicalPage }) {
  const router = useRouter();
  const [selected, setSelected] = useState<VendorTechnicalItem | null>(null), [q, setQ] = useState(data.q), [loggingOut, setLoggingOut] = useState(false);
  function navigate(view = data.view, page = 1) { const params = new URLSearchParams({ view, page: String(page) }); if (q.trim()) params.set("q", q.trim()); router.push(`/vendor/technical?${params}`); }
  return <AdminPageCanvas className="!px-4 sm:!px-6">
    <AdminPageHeader title="Phiếu kỹ thuật được giao" description={data.vendorName} meta={<div className="flex gap-2"><AdminAnchorAction variant="quiet" density="compact" href="/vendor/technical">Tải lại</AdminAnchorAction><AdminButton variant="secondary" density="compact" disabled={loggingOut} onClick={async () => { setLoggingOut(true); try { const response = await fetch("/api/vendor/auth/logout", { method: "POST" }); if (response.ok) window.location.assign("/vendor/login"); } finally { setLoggingOut(false); } }}>Đăng xuất</AdminButton></div>} />
    <form className="flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); navigate(); }}>
      <input aria-label="Tìm phiếu được giao" placeholder="Tìm phiếu hoặc đồng hồ..." value={q} onChange={event => setQ(event.target.value)} className={ADMIN_UI.input + " min-h-11 min-w-0 flex-1 basis-full px-3 text-sm sm:basis-0"} />
      <select aria-label="Trạng thái" value={data.view} onChange={event => navigate(event.target.value as VendorTechnicalPage["view"])} className={ADMIN_UI.input + " min-h-11 px-3 text-sm"}><option value="ACTIVE">Đang mở ({data.counts.active})</option><option value="WAITING_REVIEW">Chờ nghiệm thu ({data.counts.waiting})</option><option value="DONE">Đã nghiệm thu ({data.counts.done})</option><option value="ALL">Tất cả</option></select>
      <AdminButton type="submit" variant="secondary">Tìm</AdminButton>
    </form>
    <div className="hidden grid-cols-[minmax(0,1fr)_140px_160px_150px] gap-4 bg-slate-50 px-3 py-2 text-xs text-slate-500 md:grid"><span>Phiếu / Đồng hồ</span><span>Hạn dự kiến</span><span>Trạng thái</span><span className="text-right">Tiền công của bạn</span></div>
    {!data.items.length && <p className="py-8 text-sm text-slate-500">Chưa có phiếu được giao trong mục này.</p>}
    <ul className="m-0 list-none divide-y divide-slate-100 p-0">{data.items.map(item => <li key={item.id}>
      <AdminButton variant="contextual" onClick={() => setSelected(item)} className="grid w-full grid-cols-2 gap-3 px-3 py-3 text-left hover:bg-blue-50 focus-visible:outline-blue-400 md:grid-cols-[minmax(0,1fr)_140px_160px_150px] md:items-center md:gap-4">
        <span className="col-span-2 flex min-w-0 items-center gap-3 md:col-span-1"><VendorWatchImage item={item} /><span className="min-w-0"><span className="block text-sm font-semibold text-slate-950">{item.title}</span><span className="mt-1 block text-xs text-slate-500">{item.watchTitle} · {item.reference}</span>{item.detail && <span className="block text-xs text-slate-500">{item.detail}</span>}</span></span>
        <span className="text-xs text-slate-500">{date(item.dueAt)}</span>
        <VisualStatusSignal variant="dot" label={labels[item.stage]} detail={labels[item.stage]} tone={item.stage === "PROCESSING" ? "blue" : "slate"} indicator={item.stage === "PROCESSING"} />
        <span className="col-span-2 text-right text-sm tabular-nums text-slate-950 md:col-span-1">{money(item.stage === "DONE" ? item.finalCost : item.report.proposedCost)}</span>
      </AdminButton>
    </li>)}</ul>
    <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500"><span>{data.total} phiếu · Trang {data.page}/{Math.max(1, Math.ceil(data.total / data.pageSize))}</span><div className="flex gap-2"><AdminButton variant="quiet" density="compact" disabled={data.page <= 1} onClick={() => navigate(data.view, data.page - 1)}>Trang trước</AdminButton><AdminButton variant="quiet" density="compact" disabled={data.page * data.pageSize >= data.total} onClick={() => navigate(data.view, data.page + 1)}>Trang sau</AdminButton></div></div>
    {selected && <ReportEditor key={selected.id} item={selected} details={data.details || []} onClose={() => setSelected(null)} onSaved={() => { setSelected(null); router.refresh(); }} />}
  </AdminPageCanvas>;
}
