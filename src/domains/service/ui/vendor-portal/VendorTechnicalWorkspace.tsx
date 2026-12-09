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
  const dialog=useRef<HTMLDialogElement>(null),inFlight=useRef(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const [progressNote,setProgressNote]=useState(item.report.progressNote),[resolutionNote,setResolutionNote]=useState(item.report.resolutionNote),[days,setDays]=useState("1");
  const [lines,setLines]=useState(()=>item.report.items?.length?item.report.items.map(line=>({detailId:line.technicalDetailCatalogId,cost:line.cost===null?"":String(line.cost),completed:line.completed,parts:line.replacementPartCodes as string[]})):[{detailId:item.technicalDetailCatalogId || "",cost:item.report.proposedCost===null?"":String(item.report.proposedCost),completed:item.stage==="DONE" || item.stage==="WAITING_REVIEW",parts:item.report.replacementPartCodes || []}]);
  const ended=["DONE","CANCELED","WAITING_REVIEW","WAITING_SHOP"].includes(item.stage) || item.report.status==="ACCEPTED";
  const proposal=item.report.shopProposal;
  const total=lines.every(line=>line.cost.trim() && Number.isSafeInteger(Number(line.cost)) && Number(line.cost)>=0)?lines.reduce((sum,line)=>sum+Number(line.cost),0):null;
  const ready=lines.every(line=>line.detailId && line.completed && line.cost.trim()) && total!==null;
  const areas:Record<string,string>={MOVEMENT:"Máy",CASE:"Vỏ",DIAL:"Mặt số",STRAP:"Dây",GLASS:"Kính",GENERAL:"Khác",BRACELET:"Dây"};
  const groups=Array.from(new Set(details.map(detail=>detail.area)));
  function patch(index:number,change:Partial<typeof lines[number]>){setLines(current=>current.map((line,i)=>i===index?{...line,...change}:line));}
  useEffect(()=>{const element=dialog.current;element?.showModal();return()=>element?.close();},[]);
  async function save(action:"save"|"submit"){
    if(inFlight.current)return;
    if(lines.some(line=>!line.detailId) || new Set(lines.map(line=>line.detailId)).size!==lines.length){setError("Chọn hạng mục và không chọn trùng.");return;}
    if(lines.some(line=>line.cost.trim() && (!Number.isSafeInteger(Number(line.cost)) || Number(line.cost)<0))){setError("Chi phí phải là số tiền VND hợp lệ.");return;}
    if(action==="submit" && !ready){setError("Cần nhập giá và hoàn thành tất cả hạng mục trước khi gửi shop.");return;}
    inFlight.current=true;setBusy(true);setError("");
    try{
      const response=await fetch(`/api/vendor/technical/${encodeURIComponent(item.id)}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,issueVersion:item.issueVersion,reportVersion:item.report.version,progressNote,resolutionNote,proposedCost:total,items:lines.map(line=>({technicalDetailCatalogId:line.detailId,cost:line.cost.trim()?Number(line.cost):null,completed:line.completed,replacementPartCodes:line.parts})),...(item.stage==="READY"?{expectedWorkingDays:Number(days)}:{})})});
      const result=await response.json();if(!response.ok){setError(result.message || "Chưa cập nhật được phiếu.");return;}onSaved();
    }catch{setError("Chưa xác nhận được kết quả. Tải lại phiếu trước khi thử lại.");}finally{inFlight.current=false;setBusy(false);}
  }
  const input=ADMIN_UI.input+" min-h-11 w-full px-3 py-2 text-sm";
  return <dialog ref={dialog} aria-labelledby="vendor-report-title" onCancel={event=>{event.preventDefault();if(!busy)onClose();}} className="fixed inset-0 m-0 h-[100dvh] max-h-[100dvh] w-full max-w-full overflow-y-auto bg-white p-4 backdrop:bg-slate-950/30 sm:m-auto sm:h-auto sm:max-h-[90dvh] sm:max-w-2xl sm:rounded-2xl sm:p-5">
    <div className="flex items-start justify-between gap-3"><div><h2 id="vendor-report-title" className="text-lg font-bold text-slate-950">{item.watchTitle}</h2><p className={ADMIN_UI.metadata}>{item.reference} · {labels[item.stage]}</p></div><AdminButton variant="quiet" density="compact" disabled={busy} onClick={onClose}>Đóng</AdminButton></div>
    <VendorWatchImage item={item} large />
    <section className="mt-4 border-b border-slate-100 pb-4"><h3 className={ADMIN_UI.sectionTitle}>Đề xuất từ shop</h3><p className="mt-1 text-sm text-slate-700">{proposal?.summary || item.title}{proposal?.name && proposal.name!==proposal.summary?` · ${proposal.name}`:""}</p>{item.report.instructions && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{item.report.instructions}</p>}</section>
    {item.report.reviewNote && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">Shop phản hồi: {item.report.reviewNote}</p>}
    {error && <div role="alert" className="mt-3 text-sm text-rose-700">{error} <AdminButton variant="quiet" density="compact" disabled={busy} onClick={onSaved}>Tải lại</AdminButton></div>}
    <form className="mt-4 space-y-4" onSubmit={event=>{event.preventDefault();void save("save");}}>
      <div className="flex items-center justify-between gap-3"><h3 className={ADMIN_UI.sectionTitle}>Hạng mục thực hiện</h3>{!ended && <AdminButton type="button" variant="quiet" density="compact" disabled={busy || lines.length>=20} onClick={()=>setLines(current=>[...current,{detailId:"",cost:"",completed:false,parts:[]}])}>+ Thêm hạng mục</AdminButton>}</div>
      <div className="divide-y divide-slate-100">{lines.map((line,index)=><div key={index} className="space-y-2 py-3">
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3"><label className="flex min-h-11 items-center"><input type="checkbox" aria-label={`Hoàn thành hạng mục ${index+1}`} checked={line.completed} disabled={ended || busy} onChange={event=>patch(index,{completed:event.target.checked})} className="h-4 w-4 accent-blue-600" /></label>
          <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_150px_auto]">
            <label className="min-w-0 text-xs text-slate-600">Hạng mục {index+1}<select aria-label={`Hạng mục ${index+1}`} value={line.detailId} disabled={ended || busy} onChange={event=>patch(index,{detailId:event.target.value,parts:[]})} className={input+" mt-1"}><option value="">Chọn hạng mục</option>{groups.map(area=><optgroup key={area} label={areas[area] || area}>{details.filter(detail=>detail.area===area).map(detail=><option key={detail.id} value={detail.id} disabled={lines.some((other,i)=>i!==index && other.detailId===detail.id)}>{detail.name}</option>)}</optgroup>)}</select></label>
            <label className="text-xs text-slate-600">Chi phí (VND)<input aria-label={`Chi phí hạng mục ${index+1} (VND)`} value={line.cost} inputMode="numeric" disabled={ended || busy} onChange={event=>patch(index,{cost:event.target.value})} className={input+" mt-1 tabular-nums"} /></label>
            {!ended && <AdminButton type="button" variant="quiet" density="compact" disabled={busy || lines.length===1} onClick={()=>setLines(current=>current.filter((_,i)=>i!==index))} aria-label={`Bỏ hạng mục ${index+1}`} className="self-end">Bỏ</AdminButton>}
            <p className="text-xs text-slate-500 sm:col-span-3">{line.detailId===proposal?.technicalDetailCatalogId?"Đề xuất từ shop":"NCC bổ sung"} · {line.completed?"Đã hoàn thành":"Chưa hoàn thành"}</p>
          </div>
        </div>
        {details.find(detail=>detail.id===line.detailId)?.code==="MOVEMENT_REPLACE_PARTS" && <details><AdminDisclosureSummary className="text-xs text-slate-600">Linh kiện cần thay</AdminDisclosureSummary><div className="mt-2 flex flex-wrap gap-3">{[["MOVEMENT_COMPLETE","Bộ máy"],["MAINSPRING","Dây cót"],["GEAR","Bánh răng"],["BALANCE_WHEEL","Bánh lắc"],["BALANCE_STAFF","Trục lắc"],["HAIRSPRING","Dây tóc"]].map(([code,label])=><label key={code} className="flex items-center gap-2 text-xs"><input type="checkbox" disabled={ended || busy} checked={line.parts.includes(code)} onChange={event=>patch(index,{parts:event.target.checked?[...line.parts,code]:line.parts.filter(part=>part!==code)})} />{label}</label>)}</div></details>}
      </div>)}</div>
      <p className="flex justify-between text-sm font-semibold text-slate-950"><span>Tổng chi phí</span><span className="tabular-nums">{total===null?"Chưa đủ chi phí":money(total)}</span></p>
      {item.stage==="READY" && <label className="block text-xs text-slate-600">Số ngày dự kiến<input type="number" min={1} max={365} value={days} onChange={event=>setDays(event.target.value)} disabled={busy} className={input+" mt-1"} /></label>}
      <label className="block text-xs text-slate-600">Cập nhật xử lý<textarea value={progressNote} onChange={event=>setProgressNote(event.target.value)} disabled={ended || busy} maxLength={4000} rows={2} className={input+" mt-1"} /></label>
      <label className="block text-xs text-slate-600">Kết quả / ghi chú thêm<textarea value={resolutionNote} onChange={event=>setResolutionNote(event.target.value)} disabled={ended || busy} maxLength={4000} rows={2} className={input+" mt-1"} /></label>
      {!ended && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4"><AdminButton type="submit" variant="secondary" disabled={busy}>Lưu cập nhật</AdminButton><AdminButton type="button" variant="primary" disabled={busy || !ready} onClick={()=>void save("submit")}>Gửi shop nghiệm thu</AdminButton><p className="w-full text-xs text-slate-500">Lưu để ghi nhận giá và tình trạng từng mục. Shop nghiệm thu cả phiếu sau khi mọi mục hoàn tất.</p></div>}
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
