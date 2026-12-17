"use client";
import { AdminDataTable } from "@/domains/shared/ui/admin-design-contract/AdminDataTable";
import { AdminFormFields } from "@/domains/shared/ui/admin-design-contract/AdminFormSection";
import {ProgressMetric} from "@/domains/shared/ui/progress/ProgressMetric";
import {TechnicalDetailOptions} from "../technical/TechnicalDetailOptions";
import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminButton, AdminAnchorAction, AdminDisclosureSummary } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { ADMIN_UI, AdminPageCanvas, AdminPageHeader } from "@/domains/shared/ui/admin-design-contract";
import { CheckCheck, Plus, Save, Trash2 } from "lucide-react";
import { AdminFormDialog } from "@/domains/shared/ui/admin-design-contract/AdminContentDialog";
import { AdminMoney } from "@/domains/shared/ui/admin-design-contract/AdminMoney";
import { VisualStatusSignal } from "@/domains/shared/ui/signals/VisualStatusSignal";
import type { VendorTechnicalItem, VendorTechnicalPage } from "../../shared/vendor-technical";

const labels: Record<VendorTechnicalItem["stage"], string> = { READY: "Chưa xử lý", PROCESSING: "Đang xử lý", WAITING_REVIEW: "Đã báo hoàn tất", RETURNED: "Cần bổ sung", DONE: "Đã hoàn tất", CANCELED: "Đã hủy", WAITING_SHOP: "Chờ shop xác nhận" };
const money = (value: number | null) => value === null ? "Chưa ghi nhận" : new Intl.NumberFormat("vi-VN").format(value) + " ₫";
const date = (value: string | null) => value ? new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(value)) : "Chưa có hạn";

function VendorWatchImage({item,detail=false}:{item:VendorTechnicalItem;detail?:boolean}) {
  const [failed,setFailed]=useState(false);
  if(!item.imageUrl || failed) return <span className={(detail?"h-16 w-16":"h-14 w-14")+" grid shrink-0 place-items-center rounded-lg bg-slate-100 text-xs text-slate-500"}>Chưa có ảnh</span>;
  // eslint-disable-next-line @next/next/no-img-element -- Authenticated assignment-scoped image endpoint; no generic optimizer.
  return <img src={item.imageUrl} alt={item.watchTitle} loading="lazy" onError={()=>setFailed(true)} className={detail?"h-16 w-16 shrink-0 rounded-lg object-cover":"h-14 w-14 shrink-0 rounded-lg object-cover"} />;
}

function ReportEditor({ item, details, onClose, onSaved }: { item: VendorTechnicalItem; details: NonNullable<VendorTechnicalPage["details"]>; onClose: () => void; onSaved: () => void }) {
  const formId=useId(),inFlight=useRef(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const [progressNote,setProgressNote]=useState(item.report.progressNote),[resolutionNote,setResolutionNote]=useState(item.report.resolutionNote),[days,setDays]=useState("1");
  const [lines,setLines]=useState(()=>item.report.items?.length?item.report.items.map(line=>({detailId:line.technicalDetailCatalogId,cost:line.cost===null?"":String(line.cost),completed:line.completed,parts:line.replacementPartCodes as string[]})):[{detailId:item.technicalDetailCatalogId || "",cost:item.report.proposedCost===null?"":String(item.report.proposedCost),completed:item.stage==="DONE" || item.stage==="WAITING_REVIEW",parts:item.report.replacementPartCodes || []}]);
  const ended=["DONE","CANCELED","WAITING_REVIEW","WAITING_SHOP"].includes(item.stage) || item.report.status==="ACCEPTED";
  const proposal=item.report.shopProposal;
  const total=lines.every(line=>line.cost.trim() && Number.isSafeInteger(Number(line.cost)) && Number(line.cost)>=0)?lines.reduce((sum,line)=>sum+Number(line.cost),0):null;
  const ready=lines.every(line=>line.detailId && line.completed && line.cost.trim()) && total!==null;
  function patch(index:number,change:Partial<typeof lines[number]>){setLines(current=>current.map((line,i)=>i===index?{...line,...change}:line));}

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
  const completed=lines.filter(line=>line.completed).length;
  const footer=<div className="space-y-3">
    {error && <div role="alert" className="mt-3 text-sm text-rose-700">{error} <AdminButton variant="quiet" density="compact" disabled={busy} onClick={onSaved}>Tải lại</AdminButton></div>}
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"><span className="text-sm font-semibold text-slate-700">Tổng chi phí</span>{total===null?<span className={ADMIN_UI.metadata}>Chưa đủ chi phí</span>:<AdminMoney amount={total} className="ml-auto text-xl font-bold text-slate-950" />}</div>
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><p className={ADMIN_UI.metadata}>{completed}/{lines.length} hạng mục hoàn thành{busy?" · Đang lưu…":""}</p>{!ended && <div className="grid grid-cols-2 gap-2 sm:flex"><AdminButton form={formId} type="submit" variant="secondary" disabled={busy}><Save aria-hidden="true" className="hidden sm:block" />Lưu cập nhật</AdminButton><AdminButton type="button" variant="primary" disabled={busy || !ready} onClick={()=>void save("submit")}><CheckCheck aria-hidden="true" className="hidden sm:block" />Báo hoàn tất</AdminButton></div>}</div>
    {!ended && !ready && <p className={ADMIN_UI.metadata}>Nhập giá và đánh dấu hoàn thành từng hạng mục để báo hoàn tất.</p>}
  </div>;
  return <AdminFormDialog layout="workspace" title={item.watchTitle} leading={<VendorWatchImage item={item} detail />} description={<div className="flex flex-wrap items-center gap-x-3 gap-y-1"><span>{item.reference}</span><VisualStatusSignal variant="dot" label={labels[item.stage]} detail={labels[item.stage]} tone={item.stage==="PROCESSING"?"blue":"slate"} indicator={item.stage==="PROCESSING"} /></div>} busy={busy} onClose={onClose} footer={footer}>
    <section className="mb-5 rounded-lg bg-blue-50 p-3"><h3 className="text-xs font-semibold text-blue-700">Đề xuất từ shop</h3><p className="mt-1 text-sm leading-5 text-slate-700">{proposal?.summary || item.title}{proposal?.name && proposal.name!==proposal.summary?` · ${proposal.name}`:""}</p>{item.report.instructions && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{item.report.instructions}</p>}</section>
    {item.report.reviewNote && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">Shop phản hồi: {item.report.reviewNote}</p>}

    <form id={formId} className="mt-4 space-y-5" onSubmit={event=>{event.preventDefault();void save("save");}}>
      <div className="flex items-center justify-between gap-3"><h3 className={ADMIN_UI.sectionTitle}>Hạng mục thực hiện</h3>{!ended && <AdminButton type="button" variant="quiet" density="compact" disabled={busy || lines.length>=20} onClick={()=>setLines(current=>[...current,{detailId:"",cost:"",completed:false,parts:[]}])}><Plus aria-hidden="true" />Thêm hạng mục</AdminButton>}</div>
      <div data-admin-rows className="divide-y divide-slate-100">{lines.map((line,index)=><div key={index} className="space-y-3 py-4 first:pt-3 last:pb-0">
        <div className="flex items-center justify-between gap-3"><span className={ADMIN_UI.metadata}>{String(index+1).padStart(2,"0")} · {line.detailId===proposal?.technicalDetailCatalogId?"Đề xuất từ shop":"NCC bổ sung"}</span><label className="flex min-h-8 cursor-pointer items-center gap-2 text-xs text-slate-600">{!ended && <input type="checkbox" aria-label={`Hoàn thành hạng mục ${index+1}`} checked={line.completed} disabled={ended || busy} onChange={event=>patch(index,{completed:event.target.checked})} className="h-4 w-4 accent-blue-600" />}{line.completed?"Đã hoàn thành":"Hoàn thành"}</label></div>
        <div className="grid grid-cols-[minmax(0,1fr)_44px] items-end gap-3 sm:grid-cols-[minmax(0,1fr)_160px_44px]">
          <label className="col-span-2 min-w-0 text-xs font-medium text-slate-600 sm:col-span-1">Hạng mục{ended?<span className="mt-1.5 block min-h-11 py-2 text-sm font-normal text-slate-950">{details.find(detail=>detail.id===line.detailId)?.name || item.report.items?.find(detail=>detail.technicalDetailCatalogId===line.detailId)?.name || item.detail || "Chưa chọn"}</span>:<select aria-label={`Hạng mục ${index+1}`} value={line.detailId} disabled={ended || busy} onChange={event=>patch(index,{detailId:event.target.value,parts:[]})} className={input+" mt-1.5"}><option value="">Chọn hạng mục</option><TechnicalDetailOptions details={details} disabledIds={lines.filter((_,i)=>i!==index).map(other=>other.detailId)}/></select>}</label>
          <label className="text-xs font-medium text-slate-600">Chi phí (VND){ended?<span className="mt-1.5 block min-h-11 py-2 text-right text-sm text-slate-950">{line.cost.trim()?<AdminMoney amount={Number(line.cost)} />:"Chưa ghi nhận"}</span>:<VendorPriceInput label={`Chi phí hạng mục ${index+1} (VND)`} value={line.cost} disabled={ended || busy} onChange={cost=>patch(index,{cost})} className={input+" mt-1.5 text-right font-semibold tabular-nums"} />}</label>
          {!ended && <AdminButton type="button" variant="quiet" iconOnly disabled={busy || lines.length===1} onClick={()=>setLines(current=>current.filter((_,i)=>i!==index))} aria-label={`Bỏ hạng mục ${index+1}`} title="Bỏ hạng mục"><Trash2 aria-hidden="true" /></AdminButton>}
        </div>
        {details.find(detail=>detail.id===line.detailId)?.code==="MOVEMENT_REPLACE_PARTS" && <details><AdminDisclosureSummary className="text-xs text-slate-600">Linh kiện cần thay</AdminDisclosureSummary><div className="mt-2 flex flex-wrap gap-3">{[["MOVEMENT_COMPLETE","Bộ máy"],["MAINSPRING","Dây cót"],["GEAR","Bánh răng"],["BALANCE_WHEEL","Bánh lắc"],["BALANCE_STAFF","Trục lắc"],["HAIRSPRING","Dây tóc"]].map(([code,label])=><label key={code} className="flex items-center gap-2 text-xs"><input type="checkbox" disabled={ended || busy} checked={line.parts.includes(code)} onChange={event=>patch(index,{parts:event.target.checked?[...line.parts,code]:line.parts.filter(part=>part!==code)})} />{label}</label>)}</div></details>}
      </div>)}</div>

      {item.stage==="READY" && <label className="block text-xs text-slate-600">Số ngày dự kiến<input type="number" min={1} max={365} value={days} onChange={event=>setDays(event.target.value)} disabled={busy} className={input+" mt-1"} /></label>}
      {ended?<section data-admin-content-divider className="space-y-4 border-t border-slate-100 pt-5" aria-label="Ghi chú xử lý">{[["Cập nhật xử lý",progressNote],["Kết quả / ghi chú thêm",resolutionNote]].filter(([,value])=>value).map(([label,value])=><div key={label}><h3 className="text-xs font-medium text-slate-600">{label}</h3><p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-700">{value}</p></div>)}</section>:<section data-admin-content-divider className="pt-5" aria-label="Ghi chú xử lý"><AdminFormFields>
        <label className="block text-xs font-medium text-slate-600">
          Cập nhật xử lý
          <textarea
            aria-label="Cập nhật xử lý"
            value={progressNote}
            onChange={(event) => setProgressNote(event.target.value)}
            disabled={ended || busy}
            placeholder="Tiến độ, vấn đề cần trao đổi…"
            maxLength={4000}
            rows={3}
            className={input + " mt-1.5 resize-y"}
          />
        </label>
        <label className="block text-xs font-medium text-slate-600">
          Kết quả / ghi chú thêm
          <textarea
            aria-label="Kết quả / ghi chú thêm"
            value={resolutionNote}
            onChange={(event) => setResolutionNote(event.target.value)}
            disabled={ended || busy}
            placeholder="Kết quả kiểm tra, lưu ý sau xử lý…"
            maxLength={4000}
            rows={3}
            className={input + " mt-1.5 resize-y"}
          />
        </label>
      </AdminFormFields></section>}
    </form>
  </AdminFormDialog>;
}

function VendorPriceInput({value,label,disabled,className,onChange}:{value:string;label:string;disabled:boolean;className:string;onChange:(value:string)=>void}) {
  const [focused,setFocused]=useState(false);
  const display=!focused && /^\d+$/.test(value)?new Intl.NumberFormat("vi-VN").format(Number(value)):value;
  return <input aria-label={label} value={display} inputMode="numeric" disabled={disabled} placeholder="Chưa nhập" onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)} onChange={event=>onChange(/^\d{1,3}(\.\d{3})+$/.test(event.target.value)?event.target.value.replaceAll(".",""):event.target.value)} className={className} />;
}

export default function VendorTechnicalWorkspace({ data }: { data: VendorTechnicalPage }) {
  const router = useRouter();
  const [selected, setSelected] = useState<VendorTechnicalItem | null>(null), [q, setQ] = useState(data.q), [loggingOut, setLoggingOut] = useState(false);
  function navigate(view = data.view, page = 1) { const params = new URLSearchParams({ view, page: String(page) }); if (q.trim()) params.set("q", q.trim()); router.push(`/vendor/technical?${params}`); }
  return <AdminPageCanvas className="!px-4 sm:!px-6">
    <AdminPageHeader title="Phiếu kỹ thuật được giao" description={data.vendorName} meta={<div className="flex gap-2"><AdminAnchorAction variant="quiet" density="compact" href="/vendor/profile">Hồ sơ của tôi</AdminAnchorAction><AdminAnchorAction variant="quiet" density="compact" href="/vendor/technical">Tải lại</AdminAnchorAction><AdminButton variant="secondary" density="compact" disabled={loggingOut} onClick={async () => { setLoggingOut(true); try { const response = await fetch("/api/vendor/auth/logout", { method: "POST" }); if (response.ok) window.location.assign("/vendor/login"); } finally { setLoggingOut(false); } }}>Đăng xuất</AdminButton></div>} />
    <form className="flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); navigate(); }}>
      <input aria-label="Tìm phiếu được giao" placeholder="Tìm phiếu hoặc đồng hồ..." value={q} onChange={event => setQ(event.target.value)} className={ADMIN_UI.input + " min-h-11 min-w-0 flex-1 basis-full px-3 text-sm sm:basis-0"} />
      <select aria-label="Trạng thái" value={data.view} onChange={event => navigate(event.target.value as VendorTechnicalPage["view"])} className={ADMIN_UI.input + " min-h-11 px-3 text-sm"}><option value="ACTIVE">Đang mở ({data.counts.active})</option><option value="WAITING_REVIEW">Đã báo hoàn tất ({data.counts.waiting})</option><option value="DONE">Đã hoàn tất ({data.counts.done})</option><option value="ALL">Tất cả</option></select>
      <AdminButton type="submit" variant="secondary">Tìm</AdminButton>
    </form>
    <AdminDataTable
      label="Phiếu kỹ thuật được giao"
      items={data.items}
      rowKey={(item) => item.id}
      mobile="stack"
      empty="Chưa có phiếu được giao trong mục này."
      columns={[
        {
          key: "identity",
          label: "Phiếu / Đồng hồ",
          primary: true,
          cell: (item) => {
            return (
              <AdminButton
                variant="contextual"
                className="w-full text-left"
                onClick={() => setSelected(item)}
              >
                <span className="col-span-2 flex min-w-0 items-center gap-3 lg:col-span-1">
                  <VendorWatchImage item={item} />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-950">
                      {item.title}
                    </span>
                    <span className="mt-1 block text-xs text-slate-500">
                      {item.watchTitle} · {item.reference}
                    </span>
                    {item.detail && (
                      <span className="block text-xs text-slate-500">
                        {item.detail}
                      </span>
                    )}
                  </span>
                </span>
              </AdminButton>
            );
          },
        },
        {
          key: "due",
          label: "Hạn dự kiến",
          width: 112,
          cell: (item) => {
            return (
              <span className="text-xs text-slate-500">{date(item.dueAt)}</span>
            );
          },
        },
        {
          key: "progress",
          label: "Tiến độ",
          width: 140,
          cell: (item) => {
            const total = item.report.items?.length || 1;
            const done = item.report.items?.length
              ? item.report.items.filter((line) => line.completed).length
              : ["WAITING_REVIEW", "DONE"].includes(item.stage)
                ? 1
                : 0;
            return (
              <span className="w-28 max-w-full">
                <ProgressMetric
                  appearance="quiet"
                  value={(done / total) * 100}
                  numerator={done}
                  denominator={total}
                  label={`Tiến độ ${item.title}: ${done}/${total} hạng mục hoàn thành`}
                  tone={
                    ["DONE", "CANCELED"].includes(item.stage)
                      ? "neutral"
                      : "default"
                  }
                />
              </span>
            );
          },
        },
        {
          key: "status",
          label: "Trạng thái",
          width: 160,
          cell: (item) => {
            return (
              <VisualStatusSignal
                variant="dot"
                label={labels[item.stage]}
                detail={labels[item.stage]}
                tone={item.stage === "PROCESSING" ? "blue" : "slate"}
                indicator={item.stage === "PROCESSING"}
              />
            );
          },
        },
        {
          key: "cost",
          label: "Tiền công của bạn",
          width: 150,
          align: "end",
          cell: (item) => {
            return (
              <span className="col-span-2 text-right text-sm tabular-nums text-slate-950 lg:col-span-1">
                {money(
                  item.stage === "DONE"
                    ? item.finalCost
                    : item.report.proposedCost,
                )}
              </span>
            );
          },
        },
      ]}
      rowProps={(item) => ({ onClick: () => setSelected(item) })}
    />
    <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500"><span>{data.total} phiếu · Trang {data.page}/{Math.max(1, Math.ceil(data.total / data.pageSize))}</span><div className="flex gap-2"><AdminButton variant="quiet" density="compact" disabled={data.page <= 1} onClick={() => navigate(data.view, data.page - 1)}>Trang trước</AdminButton><AdminButton variant="quiet" density="compact" disabled={data.page * data.pageSize >= data.total} onClick={() => navigate(data.view, data.page + 1)}>Trang sau</AdminButton></div></div>
    {selected && <ReportEditor key={selected.id} item={selected} details={data.details || []} onClose={() => setSelected(null)} onSaved={() => { setSelected(null); router.refresh(); }} />}
  </AdminPageCanvas>;
}
