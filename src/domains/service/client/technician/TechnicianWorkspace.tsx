"use client";
import {MobileQuickCreate} from "@/domains/shared/ui/navigation/MobileQuickCreate";
import {MobileTechnicalIntake} from "../../ui/technical/MobileTechnicalIntake";
import {ADMIN_PANEL} from "@/domains/shared/ui/admin-design-contract/AdminPanel";
import {MobileBusinessPage,MobileBusinessHeader,MobileBusinessToolbar,MobileBusinessShortcut} from "@/domains/shared/ui/navigation/MobileBusinessWorkspace";
import {MobileChatReturn} from "@/domains/shared/ui/navigation/MobileBusinessNavigation";
import { TechnicalDetailOptions } from "../../ui/technical/TechnicalDetailOptions";
import { VisualStatusSignal } from "@/domains/shared/ui/signals/VisualStatusSignal";
import VendorReportReview from "../../ui/vendor-portal/VendorReportReview";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Search,
  ChevronRight,
  Clock3,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import {
  ADMIN_UI,
  ADMIN_DOMAIN_TONE,
} from "@/domains/shared/ui/admin-design-contract";
import { resolveMediaPreviewSrc } from "@/lib/media-profile";
import { getTechnicalIssueOperationStage } from "../../server/shared/technical-issue-stage.policy";
import {
  technicianViewLabels,
  technicianViews,
  type TechnicianView,
  type TechnicianData,
  type TechnicianIssue,
  type TechnicianCommand,
} from "../../shared/technician-workspace";
import { updateTechnicianIssue } from "../../server/technician/technician-workspace.actions";

const stageLabel = {
  INSPECT: "Chờ xác nhận",
  READY: "Sẵn sàng",
  IN_PROGRESS: "Đang làm",
  DONE: "Đã xong",
};
const parts = [
  ["MOVEMENT_COMPLETE", "Nguyên bộ máy"],
  ["MAINSPRING", "Dây cót"],
  ["GEAR", "Bánh răng"],
  ["BALANCE_WHEEL", "Bánh lắc"],
  ["BALANCE_STAFF", "Trục lắc"],
  ["HAIRSPRING", "Dây tóc"],
];
const date = (value: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Bangkok",
  }).format(new Date(value));
const money = (value: number | null) =>
  value === null
    ? "Chưa có"
    : new Intl.NumberFormat("vi-VN").format(value) + " ₫";
function IssuePhoto({ item }: { item: TechnicianIssue }) {
  const src = resolveMediaPreviewSrc(item.serviceRequest.imageUrl);
  return (
    <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-50 text-xs text-slate-400">
      {src ? (
        <Image
          src={src}
          alt=""
          width={48}
          height={48}
          unoptimized
          className="h-full w-full object-cover"
        />
      ) : (
        "TI"
      )}
    </span>
  );
}
export function IssueDetail({
  item,
  data,
  embedded=false,
  manualVendorOnly=false,
  onBusyChange,onDirtyChange,confirmCompletion,
  onClose,
  onSaved,
  onReload,
}: {
  embedded?:boolean;
  manualVendorOnly?:boolean;
  confirmCompletion?:(cost:number)=>Promise<boolean>;
  onBusyChange?:(busy:boolean)=>void;onDirtyChange?:(dirty:boolean)=>void;
  item: TechnicianIssue;
  data: TechnicianData;
  onClose: () => void;
  onSaved: () => void;
  onReload: () => void;
}) {
  const portalPending=embedded && item.actionMode==="VENDOR" && item.vendorPortalActive && !item.vendorReportIssueId;
  const [reportBusy,setReportBusy]=useState(false),[reportDirty,setReportDirty]=useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    inFlight = useRef(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [note, setNote] = useState(item.note),
    [resolution, setResolution] = useState(item.resolutionNote);
  const [cost, setCost] = useState(
    item.actualCost === null ? "" : String(item.actualCost / 1000),
  );
  const [detail, setDetail] = useState(item.technicalDetailCatalogId ?? ""),
    [days, setDays] = useState(String(item.expectedWorkingDays ?? 1)),
    [mode, setMode] = useState(
      item.actionMode === "VENDOR" ? "VENDOR" : "INTERNAL",
    ),
    [vendor, setVendor] = useState(item.vendorId ?? ""),
    [replacement, setReplacement] = useState<string[]>([]),
    [startedNote, setStartedNote] = useState("");
  const stage = getTechnicalIssueOperationStage(item),
    ended = stage === "DONE" || item.executionStatus === "CANCELED";
  const preparing=stage==="INSPECT" || stage==="READY";
  const selectedDetail = data.details.find((option) => option.id === detail);
  useEffect(() => {
    if(embedded)return;
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, [embedded]);
  const dirty=note!==item.note || resolution!==item.resolutionNote || cost!==(item.actualCost===null?"":String(item.actualCost/1000)) || detail!==(item.technicalDetailCatalogId||"") || days!==String(item.expectedWorkingDays||1) || mode!==(item.actionMode==="VENDOR"?"VENDOR":"INTERNAL") || vendor!==(item.vendorId||"") || replacement.length>0 || !!startedNote;
  useEffect(()=>{onBusyChange?.(busy||reportBusy);},[busy,reportBusy,onBusyChange]);
  useEffect(()=>{onDirtyChange?.(dirty||reportDirty);},[dirty,reportDirty,onDirtyChange]);
  async function run(command: TechnicianCommand) {
    if (inFlight.current) return;
    inFlight.current = true;
    if(command.action==="complete" && confirmCompletion && !await confirmCompletion(command.actualCost)){inFlight.current=false;return;}
    setBusy(true);
    setError("");
    try {
      const result = await updateTechnicianIssue(command);
      if (!result.ok) {
        setError(result.error ?? "Chưa lưu được phiếu.");
        return;
      }
      onSaved();
    } catch {
      setError(
        "Chưa xác nhận được kết quả. Đóng và mở lại phiếu để kiểm tra trước khi thử lại.",
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  const base = {
    id: item.id,
    version: item.updatedAt,
    ...(note !== item.note ? { note } : {}),
  };
  const input =
    ADMIN_UI.input + " min-h-11 w-full px-3 text-sm disabled:bg-slate-50";
  const body=(      <div className={embedded?"space-y-3":"space-y-5 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"}>
        {!embedded && <div className="flex flex-wrap items-center gap-2 text-xs">
          <VisualStatusSignal variant="dot" label={item.executionStatus==="CANCELED"?"Đã hủy":stageLabel[stage]} tone={stage==="IN_PROGRESS"?"blue":"slate"} indicator={stage==="IN_PROGRESS"} />
          {item.expectedCompletionAt && (
            <span className="text-slate-500">
              Dự kiến {date(item.expectedCompletionAt)}
            </span>
          )}
          {item.technicianName && (
            <span className="text-slate-500">{item.technicianName}</span>
          )}
        </div>}
        {error && (
          <div
            role="alert"
            className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700"
          >
            <p>{error}</p>
            <AdminButton variant="secondary"
              type="button"
              disabled={busy}
              onClick={onReload}
              className="mt-1 min-h-11 underline"
            >
              Tải lại danh sách
            </AdminButton>
          </div>
        )}
        {!manualVendorOnly && <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:gap-3"><div className="min-w-0 flex-1">
        {embedded ? ((note && note!==item.summary || !preparing && selectedDetail?.name && selectedDetail.name!==item.summary) && <dl aria-label="Thông tin hạng mục" className="grid grid-cols-[5rem_minmax(0,1fr)] items-baseline gap-x-2 gap-y-1 text-sm leading-5">
          {!preparing && selectedDetail?.name && selectedDetail.name!==item.summary && <><dt className="text-xs text-slate-500">Hạng mục</dt><dd className="min-w-0 break-words font-medium text-slate-900">{selectedDetail.name}</dd></>}
          {note && note!==item.summary && <><dt className="text-xs text-slate-500">Yêu cầu</dt><dd className="min-w-0 whitespace-pre-wrap break-words text-slate-700">{note}</dd></>}
        </dl>) : <section className="space-y-2">
          <label htmlFor="ti-note" className="block text-xs font-medium text-slate-600">Ghi chú kỹ thuật</label>
          <textarea id="ti-note" value={note} onChange={event=>setNote(event.target.value)} disabled={!data.canUpdate||ended||busy} rows={2} maxLength={4000} className={input+" py-2"}/>
        {data.canUpdate && !ended && note!==item.note && <AdminButton variant="quiet" disabled={busy} onClick={()=>void run({...base,action:"note",note})}>Lưu ghi chú</AdminButton>}
        </section>}
        </div></div>}
        {data.canUpdate && !ended && !(stage==="IN_PROGRESS" && item.vendorReportIssueId) && (!portalPending || stage!=="IN_PROGRESS" || manualVendorOnly) && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (stage === "INSPECT" && !embedded) void run({ ...base, action: "confirm" });
              else if (stage === "READY" || (embedded && stage === "INSPECT"))
                void run({
                  ...base,
                  action: "start",
                  ...(embedded?{classifyAndStart:true}:{}),
                  technicalDetailCatalogId: detail,
                  expectedWorkingDays: Number(days),
                  actionMode: mode as "INTERNAL" | "VENDOR",
                  vendorId: mode === "VENDOR" ? vendor : null,
                  replacementPartCodes: replacement,
                  startedNote,
                });
              else if (stage === "IN_PROGRESS")
                void run({
                  ...base,
                  action: "complete",
                  actualCost:
                    Math.round(Number(cost.replace(",", ".")) * 100000) / 100,
                  resolutionNote: resolution,
                });
            }}
            className={embedded&&stage!=="IN_PROGRESS"?"space-y-4 rounded-lg bg-slate-50 p-3":"space-y-4"}
          >
            {(stage === "READY" || (embedded && stage === "INSPECT")) && (
              <>
                {embedded && <h3 className="text-sm font-semibold text-slate-950">Phân loại & giao xử lý</h3>}
                <label className="block text-xs text-slate-500">
                  Chi tiết xử lý
                  <select
                    required
                    disabled={busy}
                    aria-label="Chi tiết xử lý"
                    value={detail}
                    onChange={(event) => {
                      setDetail(event.target.value);
                      setReplacement([]);
                    }}
                    className={input + " mt-1"}
                  >
                    <option value="">Chọn chi tiết kỹ thuật</option>
                    <TechnicalDetailOptions details={data.details} />
                  </select>
                </label>
                {selectedDetail?.code === "MOVEMENT_REPLACE_PARTS" && (
                  <fieldset className="grid grid-cols-2 gap-1">
                    <legend className="mb-1 text-xs text-slate-500">
                      Linh kiện cần thay
                    </legend>
                    {parts.map(([code, label]) => (
                      <label
                        key={code}
                        className="flex min-h-11 items-center gap-2 text-sm"
                      >
                        <input
                          disabled={busy}
                          type="checkbox"
                          checked={replacement.includes(code)}
                          onChange={(event) =>
                            setReplacement((old) =>
                              event.target.checked
                                ? [...old, code]
                                : old.filter((value) => value !== code),
                            )
                          }
                        />
                        {label}
                      </label>
                    ))}
                  </fieldset>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs text-slate-500">
                    Số ngày dự kiến
                    <input
                      aria-label="Số ngày dự kiến"
                      required
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={365}
                      step={1}
                      disabled={busy}
                      value={days}
                      onChange={(event) => setDays(event.target.value)}
                      className={input + " mt-1"}
                    />
                  </label>
                  <label className="text-xs text-slate-500">
                    Thực hiện
                    <select
                      aria-label="Thực hiện"
                      disabled={busy}
                      value={mode}
                      onChange={(event) => setMode(event.target.value)}
                      className={input + " mt-1"}
                    >
                      <option value="INTERNAL">Nội bộ</option>
                      <option value="VENDOR">Nhà cung cấp</option>
                    </select>
                  </label>
                </div>
                {mode === "VENDOR" && (
                  <label className="block text-xs text-slate-500">
                    Nhà cung cấp
                    <select
                      aria-label="Nhà cung cấp"
                      required
                      disabled={busy}
                      value={vendor}
                      onChange={(event) => setVendor(event.target.value)}
                      className={input + " mt-1"}
                    >
                      <option value="">Chọn nhà cung cấp</option>
                      {data.vendors.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {!embedded && <label className="block text-xs text-slate-500">
                  Ghi chú bắt đầu
                  <textarea
                    disabled={busy}
                    value={startedNote}
                    maxLength={4000}
                    onChange={(event) => setStartedNote(event.target.value)}
                    rows={2}
                    className={input + " mt-1 py-2"}
                  />
                </label>}
              </>
            )}
            {stage === "IN_PROGRESS" && !embedded && (
              <div className={embedded?"grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]":"space-y-4"}>
                <label className="block text-xs text-slate-500">Kết quả xử lý
                  <textarea aria-label="Kết quả xử lý" disabled={busy} rows={3} value={resolution} maxLength={4000} onChange={event=>setResolution(event.target.value)} className={input+" mt-1 py-2"}/>
                </label>
                <div><label className="block text-xs text-slate-500">Chi phí thực tế · nghìn ₫
                  <input required aria-label="Chi phí thực tế · nghìn ₫" inputMode="decimal" disabled={busy} value={cost} onChange={event=>setCost(event.target.value)} pattern="[0-9]+([.,][0-9]{1,3})?" placeholder="Ví dụ: 750" className={input+" mt-1 text-right tabular-nums"}/>
                </label>{cost && <p className="mt-2 text-right text-xs tabular-nums text-slate-500">{money(Number(cost.replace(",","."))*1000)}</p>}</div>
              </div>
            )}
            <div className={embedded?(stage==="IN_PROGRESS"?"flex flex-wrap items-end gap-3":"flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4"):"sticky bottom-0 bg-white py-3"}>
              {embedded && stage==="IN_PROGRESS" && <div className="w-48 max-w-full"><label className="block text-xs text-slate-500">Chi phí thực tế · nghìn ₫
                <input required aria-label="Chi phí thực tế · nghìn ₫" inputMode="decimal" disabled={busy} value={cost} onChange={event=>setCost(event.target.value)} pattern="[0-9]+([.,][0-9]{1,3})?" placeholder="Ví dụ: 750" className={input+" mt-1 text-right tabular-nums"}/>
              </label>{cost && <p className="mt-1 text-right text-xs tabular-nums text-slate-500">{money(Number(cost.replace(",","."))*1000)}</p>}</div>}
              <AdminButton variant="primary"
                disabled={busy}
                type="submit"
                className={
                  ADMIN_UI.primaryAction +
                  (embedded?" inline-flex min-h-10 items-center justify-center gap-2 px-4 text-sm":" flex min-h-11 w-full items-center justify-center gap-2 px-4 text-sm")
                }
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {stage === "INSPECT" && !embedded
                  ? "Xác nhận phiếu"
                  : preparing
                    ? "Bắt đầu xử lý"
                    : embedded?"Hoàn thành hạng mục":"Hoàn tất xử lý"}
              </AdminButton>
              {stage === "IN_PROGRESS" && !embedded && (
                <p className="mt-2 text-xs text-slate-500">
                  Hoàn tất sẽ ghi nhận chi phí và tạo thanh toán theo quy trình
                  hiện tại.
                </p>
              )}
            </div>
          </form>
        )}
        {ended && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 space-y-2 text-sm">
            <p>
              Chi phí thực tế: <strong>{money(item.actualCost)}</strong>
            </p>
            {item.resolutionNote && (
              <p className="whitespace-pre-wrap text-slate-600">
                {item.resolutionNote}
              </p>
            )}
          </div>
          </div>
        )}
        {!embedded && data.canUpdate && item.actionMode === "VENDOR" && item.vendorId && (!item.vendorReportIssueId || item.vendorReportIssueId===item.id) && <VendorReportReview issueId={item.id} onSaved={onSaved} embedded={embedded} onBusyChange={setReportBusy} onDirtyChange={setReportDirty} />}
        {!embedded && item.vendorReportIssueId && item.vendorReportIssueId!==item.id && <p className="text-sm text-slate-500">Hạng mục thuộc báo cáo NCC. Nghiệm thu cả phiếu tại hạng mục chính.</p>}
        {!embedded && <Link
          href={"/admin/services/" + encodeURIComponent(item.serviceRequest.id)}
          className="inline-flex min-h-11 items-center gap-1 text-sm text-blue-700"
        >
          Mở phiếu dịch vụ
          <ChevronRight className="h-4 w-4" />
        </Link>}
      </div>);
  if(embedded)return body;
  return (
    <dialog
      ref={dialog}
      aria-labelledby="technician-detail-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
      className={`${ADMIN_PANEL.businessScreen} fixed inset-0 m-0 h-[100dvh] max-h-[100dvh] w-full max-w-full overflow-y-auto bg-white p-0 text-slate-900 backdrop:bg-slate-950/30 sm:m-auto sm:h-auto sm:max-h-[90dvh] sm:max-w-lg sm:rounded-2xl`}
    >
      <div className={`${ADMIN_PANEL.businessHeader} sticky top-0 z-10 bg-white px-4 pb-3 pt-[max(0.5rem,env(safe-area-inset-top))]`} data-stacked>
        <AdminButton variant="secondary"
          type="button"
          disabled={busy}
          onClick={onClose}
          className="flex min-h-11 items-center gap-1 text-sm text-slate-600 disabled:opacity-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Danh sách phiếu
        </AdminButton>
        <div className="flex gap-3">
          <IssuePhoto item={item} />
          <div className="min-w-0">
            <h2
              id="technician-detail-title"
              className="text-base font-bold text-slate-950"
            >
              {item.summary}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {item.serviceRequest.productTitle} · {item.serviceRequest.refNo}
            </p>
          </div>
        </div>
      </div>
      {body}
    </dialog>
  );
}
export default function TechnicianWorkspace({
  data,
}: {
  data: TechnicianData;
}) {
  const [intakeOpen,setIntakeOpen]=useState(false);
  useEffect(()=>{const media=matchMedia("(max-width:760px)");const closeOnDesktop=()=>{if(!media.matches)setIntakeOpen(false);};media.addEventListener("change",closeOnDesktop);return()=>media.removeEventListener("change",closeOnDesktop);},[]);
  const router = useRouter();
  const fromBen = useSearchParams().get("from") === "ben";
  const [pending, startTransition] = useTransition(),
    [query, setQuery] = useState(data.q),
    [selected, setSelected] = useState<TechnicianIssue | null>(null),
    [notice, setNotice] = useState("");
  useEffect(() => setQuery(data.q), [data.q]);
  function navigate(view: TechnicianView, q = query, page = 1) {
    const params = new URLSearchParams({ view, page: String(page) });
    if (fromBen) params.set("from", "ben");
    if (q.trim()) params.set("q", q.trim());
    startTransition(() =>
      router.push("/admin/services/technician?" + params.toString(), {
        scroll: false,
      }),
    );
  }
  return (
    <MobileBusinessPage activeFilters={!!data.q || data.view!=="ACTIVE"} className="min-w-0 w-full !px-4 pb-24 lg:!px-6 lg:pb-8">
      {fromBen ? <MobileChatReturn/> : <>
      <Link
        href={fromBen ? "/admin/ben" : "/admin/dashboard"}
        className={`hidden min-[761px]:inline-flex min-h-9 items-center gap-1 text-xs text-slate-500 ${fromBen ? "" : "lg:hidden"}`}
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        {fromBen ? "Ben" : "Admin"}
      </Link>
      </>}
      {data.canCreate&&<MobileQuickCreate label="Tiếp nhận kỹ thuật" expanded={intakeOpen} onClick={()=>setIntakeOpen(true)}/>}
      {intakeOpen&&data.canCreate&&<MobileTechnicalIntake onClose={()=>setIntakeOpen(false)} onCompleted={()=>router.refresh()}/>}
      <MobileBusinessHeader
        title="Phiếu kỹ thuật"
        summary={
          <><MobileBusinessShortcut active={data.view==="ACTIVE"} disabled={pending} onClick={()=>navigate("ACTIVE")}><b>{data.counts.active}</b> đang mở</MobileBusinessShortcut><MobileBusinessShortcut active={data.view==="IN_PROGRESS"} disabled={pending} onClick={()=>navigate("IN_PROGRESS")}><b>{data.counts.processing}</b> đang làm</MobileBusinessShortcut></>
        }
      />
      <MobileBusinessToolbar>
        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            navigate(data.view);
          }}
          className="flex min-w-0 items-center gap-2"
        >
          <input
            aria-label="Tìm phiếu kỹ thuật"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Đồng hồ, SKU, mã phiếu…"
            className="h-11 min-w-0 flex-1 bg-transparent px-1 text-sm outline-none"
          />
          <AdminButton iconOnly variant="secondary"
            disabled={pending}
            type="submit"
            aria-label="Tìm kiếm"
            className="grid h-11 w-9 shrink-0 place-items-center rounded text-slate-500 hover:bg-slate-100"
          >
            <Search className="h-4 w-4" />
          </AdminButton>

        </form>
          <select
            aria-label="Trạng thái phiếu"
            disabled={pending}
            value={data.view}
            onChange={(event) => navigate(event.target.value as TechnicianView)}
            className="h-11 max-w-[132px] rounded-lg bg-white px-2 text-xs text-slate-700 outline-none focus:ring-2 focus:ring-blue-200"
          >
            {technicianViews.map((view) => (
              <option key={view} value={view}>
                {technicianViewLabels[view]}
              </option>
            ))}
          </select>
      </MobileBusinessToolbar>
      <div className="hidden min-[761px]:flex items-center justify-between text-xs text-slate-500">
        <p>
          {data.total} phiếu · {technicianViewLabels[data.view]}
        </p>
        {pending && <span role="status">Đang tải…</span>}
      </div>
      {notice && (
        <p role="status" className="text-sm text-emerald-700">
          {notice}
        </p>
      )}
      <div data-admin-rows
        role="list"
        aria-label="Danh sách phiếu kỹ thuật"
        aria-busy={pending}
        className="min-[761px]:divide-y min-[761px]:divide-slate-100"
      >
        <div aria-hidden="true" className="hidden grid-cols-[48px_minmax(0,2fr)_minmax(0,1.4fr)_112px_96px_116px_16px] items-center gap-3 py-3 text-xs font-medium text-slate-500 lg:grid">
          <span />
          <span>Đồng hồ</span>
          <span>Nội dung kỹ thuật</span>
          <span>Trạng thái</span>
          <span>Hạn xử lý</span>
          <span>Mã phiếu</span>
          <span />
        </div>
        {data.items.map((item) => {
          const stage = getTechnicalIssueOperationStage(item);
          const late =
            !["DONE", "CANCELED"].includes(item.executionStatus) &&
            item.expectedCompletionAt &&
            new Date(item.expectedCompletionAt).getTime() < Date.now();
          return (
            <div role="listitem" key={item.id}>
              <AdminButton variant="contextual"
                type="button"
                disabled={pending}
                data-technician-row={item.id}
                onClick={() => {
                  setNotice("");
                  setSelected(item);
                }}
                className="flex min-h-24 w-full items-center gap-3 py-3 text-left transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-300 disabled:opacity-60 lg:grid lg:min-h-20 lg:grid-cols-[48px_minmax(0,2fr)_minmax(0,1.4fr)_112px_96px_116px_16px]"
              >
                <IssuePhoto item={item} />
                <span className="min-w-0 flex-1 lg:contents">
                  <span className="block truncate text-sm font-semibold text-slate-950 lg:col-start-2">
                    {item.serviceRequest.productTitle}
                  </span>
                  <span className="mt-1 block truncate text-xs text-slate-600 lg:col-start-3 lg:mt-0 lg:text-sm">
                    {item.summary}
                  </span>
                  <span className="mt-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 lg:contents">
                    <span
                      className={
                        "rounded px-1.5 py-0.5 lg:col-start-4 lg:w-fit " +
                        (stage === "IN_PROGRESS"
                          ? ADMIN_DOMAIN_TONE.TECHNICAL.soft
                          : "bg-slate-100 text-slate-600")
                      }
                    >
                      {item.executionStatus === "CANCELED"
                        ? "Đã hủy"
                        : stageLabel[stage]}
                    </span>
                    {item.expectedCompletionAt && (
                      <span
                        className={
                          "inline-flex items-center gap-1 lg:col-start-5 " +
                          (late ? "text-amber-700" : "")
                        }
                      >
                        <Clock3 className="h-3 w-3" />
                        {date(item.expectedCompletionAt)}
                        {late && (
                          <AlertTriangle
                            aria-label="Quá hạn"
                            className="h-3 w-3"
                          />
                        )}
                      </span>
                    )}
                    {!item.expectedCompletionAt && <span aria-label="Chưa có hạn xử lý" className="hidden text-slate-400 lg:col-start-5 lg:block">—</span>}
                    <span className="max-w-[120px] truncate font-mono text-[10px] text-slate-400 lg:col-start-6 lg:text-xs lg:text-slate-500">
                      {item.serviceRequest.refNo}
                    </span>
                  </span>
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-slate-300 lg:col-start-7"
                />
              </AdminButton>
            </div>
          );
        })}
      </div>
      {!data.items.length && (
        <p className="py-12 text-center text-sm text-slate-500">
          Không có phiếu phù hợp.
        </p>
      )}
      {data.total > data.pageSize && (
        <nav
          aria-label="Phân trang phiếu"
          className="flex items-center justify-between py-2 text-xs text-slate-500"
        >
          <AdminButton variant="secondary"
            disabled={pending || data.page === 1}
            onClick={() => navigate(data.view, data.q, data.page - 1)}
            className="min-h-11 rounded px-3 disabled:opacity-40"
          >
            Trước
          </AdminButton>
          <span>
            {data.page}/{Math.ceil(data.total / data.pageSize)}
          </span>
          <AdminButton variant="secondary"
            disabled={pending || data.page * data.pageSize >= data.total}
            onClick={() => navigate(data.view, data.q, data.page + 1)}
            className="min-h-11 rounded px-3 disabled:opacity-40"
          >
            Sau
          </AdminButton>
        </nav>
      )}
      {selected && (
        <IssueDetail
          key={selected.id}
          item={selected}
          data={data}
          onClose={() => setSelected(null)}
          onReload={() => {
            setSelected(null);
            router.refresh();
          }}
          onSaved={() => {
            setSelected(null);
            setNotice("Đã cập nhật phiếu.");
            router.refresh();
          }}
        />
      )}
    </MobileBusinessPage>
  );
}
