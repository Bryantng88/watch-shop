"use client";
import {useState} from "react";
import {Info,Camera,CheckCircle2,ChevronRight} from "lucide-react";
import {AdminPanel} from "@/domains/shared/ui/admin-design-contract/AdminPanel";
import {cn} from "@/lib/utils";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import WatchSearchPicker,{type WatchSearchResult} from "@/domains/watch/ui/search/WatchSearchPicker";
export function MobileTechnicalIntake({
  onClose,
  onCompleted,
}: {
  onClose: () => void;
  onCompleted: (technicalIssueId: string | null) => void | Promise<void>;
}) {
  const [step, setStep] = useState(1);
  const [selectedWatch, setSelectedWatch] = useState<WatchSearchResult | null>(null);
  const [activeServiceRequest, setActiveServiceRequest] = useState<{ id: string; refNo?: string | null; status?: string | null } | null>(null);
  const [summary, setSummary] = useState("");
  const [note, setNote] = useState("");
  const [area, setArea] = useState("GENERAL");
  const [priority, setPriority] = useState("NORMAL");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<{ serviceRequestRef?: string | null; technicalIssueId?: string | null } | null>(null);

  const steps = ["Tìm Watch", "Xác nhận", "Thông tin SR + TI", "Hoàn tất"];

  async function selectWatch(item: WatchSearchResult) {
    setSelectedWatch(item);
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/service-requests/watch-active?productId=${encodeURIComponent(item.productId)}`, { cache: "no-store" });
      const json = await response.json().catch(() => null);
      if (!response.ok || !json?.ok) throw new Error(json?.error || "Không thể kiểm tra SR đang mở.");
      setActiveServiceRequest(json.data?.serviceRequest ?? null);
    } catch (previewError) {
      setError(previewError instanceof Error ? previewError.message : "Không thể kiểm tra SR đang mở.");
    } finally {
      setLoading(false);
    }
  }

  async function submitIntake() {
    if (!selectedWatch || !summary.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const response = activeServiceRequest
        ? await fetch("/api/admin/service-requests/watch-active", {
            method: "PATCH",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ productId: selectedWatch.productId, serviceRequestId: activeServiceRequest.id, area, summary, note, issueType: "CHECK", priority }),
          })
        : await fetch("/api/admin/service-operation", {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ action: "watch_intake_with_suspicion", productId: selectedWatch.productId, suspicion: summary, area, note, priority, createIssueIfExisting: true }),
          });
      const json = await response.json().catch(() => null);
      if (!response.ok || !json?.ok) throw new Error(json?.error || "Không thể tạo phiếu kỹ thuật.");
      const data = json.data ?? {};
      setCreatedResult({
        serviceRequestRef: data.refNo ?? data.serviceRequest?.refNo ?? activeServiceRequest?.refNo ?? null,
        technicalIssueId: data.technicalIssueId ?? data.createdTechnicalIssueId ?? null,
      });
      setStep(4);
      await onCompleted(data.technicalIssueId ?? data.createdTechnicalIssueId ?? null);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Không thể tạo phiếu kỹ thuật.");
    } finally {
      setSubmitting(false);
    }
  }

  const footer=(
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-white px-6 py-4">
          <AdminButton variant="secondary" type="button" onClick={() => step === 1 ? onClose() : setStep((current) => current - 1)} className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50">
            {step === 1 ? "Hủy" : "Quay lại"}
          </AdminButton>
          {step < 4 ? (
            <AdminButton variant="primary" type="button" disabled={loading || submitting || (step === 1 && !selectedWatch) || (step === 3 && !summary.trim())} onClick={() => step === 3 ? void submitIntake() : setStep((current) => current + 1)} className="inline-flex h-10 items-center gap-2 rounded-lg bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300">
              {submitting ? "Đang tạo..." : step === 3 ? activeServiceRequest ? "Thêm TI vào SR" : "Tạo SR + TI" : "Tiếp tục"}<ChevronRight className="h-4 w-4" />
            </AdminButton>
          ) : (
            <AdminButton variant="primary" type="button" onClick={onClose} className="h-10 rounded-lg bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800">Đóng</AdminButton>
          )}
        </div>
  );
  return (
    <AdminPanel title="Tiếp nhận kỹ thuật" onClose={onClose} busy={submitting||loading} closeLabel="Đóng" footer={footer}>
        <div className="border-b border-slate-100 bg-slate-50/70 px-6 py-4">
          <div className="grid grid-cols-4 gap-2">
            {steps.map((label, index) => {
              const number = index + 1;
              const active = number === step;
              const done = number < step;
              return (
                <div key={label} className="min-w-0">
                  <div className={cn("mb-2 h-1 rounded-full", done || active ? "bg-violet-500" : "bg-slate-200")} />
                  <div className={cn("truncate text-xs font-semibold", active ? "text-violet-700" : done ? "text-slate-700" : "text-slate-400")}>
                    {number}. {label}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="overflow-y-auto px-6 py-5">
          {step === 1 ? (
            <div>
              <h4 className="text-base font-bold text-slate-950">Tìm đồng hồ cần tiếp nhận</h4>
              <p className="mt-1 text-sm text-slate-500">Tìm theo mã Watch, serial, tên sản phẩm, khách hàng hoặc số điện thoại.</p>
              <div className="mt-4"><WatchSearchPicker selectedProductId={selectedWatch?.productId} onSelect={selectWatch} placeholder="Ví dụ: W-10241, Rolex Datejust, Raymond..." /></div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="grid gap-5 md:grid-cols-[1fr_0.9fr]">
              <div>
                <h4 className="text-base font-bold text-slate-950">Xác nhận Watch và khách hàng</h4>
                <div className="mt-4 rounded-xl border border-slate-200 p-4">
                  <div className="text-sm font-bold text-slate-950">{selectedWatch?.title}</div>
                  <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div><dt className="text-xs text-slate-400">Mã Watch</dt><dd className="mt-1 font-semibold text-slate-700">{selectedWatch?.sku || selectedWatch?.productId}</dd></div>
                    <div><dt className="text-xs text-slate-400">Thương hiệu</dt><dd className="mt-1 font-semibold text-slate-700">{selectedWatch?.brandName || "-"}</dd></div>
                    <div className="col-span-2"><dt className="text-xs text-slate-400">Trạng thái service</dt><dd className="mt-1 font-semibold text-slate-700">{selectedWatch?.serviceState || "Chưa tiếp nhận"}</dd></div>
                  </dl>
                </div>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                <div className="flex items-center gap-2 font-bold text-amber-900"><Info className="h-4 w-4" /> Kiểm tra phiếu hiện tại</div>
                {activeServiceRequest ? <><p className="mt-2 text-sm leading-6 text-amber-800">Watch đang có SR <strong>{activeServiceRequest.refNo || activeServiceRequest.id}</strong>. TI mới sẽ được thêm vào phiếu này để tránh tạo SR trùng.</p><div className="mt-4 rounded-lg bg-white/70 p-3 text-xs text-amber-800">Trạng thái hiện tại: {activeServiceRequest.status || "Đang xử lý"}</div></> : <p className="mt-2 text-sm leading-6 text-amber-800">Watch chưa có Service Request đang mở. Hệ thống sẽ tạo SR mới cùng TI đầu tiên.</p>}
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div>
              <h4 className="text-base font-bold text-slate-950">Thông tin tiếp nhận</h4>
              <p className="mt-1 text-sm text-slate-500">Một lần xác nhận sẽ tạo đồng thời SR và TI ở cột Kiểm tra.</p>
              <div className="mt-5 grid gap-4 md:grid-cols-2">
                <label className="grid gap-1.5 text-xs font-semibold text-slate-600 md:col-span-2">Yêu cầu của khách hàng<textarea value={summary} onChange={(event) => setSummary(event.target.value)} placeholder="Mô tả lỗi hoặc yêu cầu cần kiểm tra..." rows={3} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-800 outline-none focus:border-violet-300" /></label>
                <label className="grid gap-1.5 text-xs font-semibold text-slate-600">Nhóm lỗi<select value={area} onChange={(event) => setArea(event.target.value)} className="h-11 rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-violet-300"><option value="GENERAL">Tổng quát</option><option value="MOVEMENT">Máy</option><option value="CASE">Vỏ</option><option value="CRYSTAL">Kính</option><option value="BRACELET">Dây</option></select></label>
                <label className="grid gap-1.5 text-xs font-semibold text-slate-600">Mức ưu tiên<select value={priority} onChange={(event) => setPriority(event.target.value)} className="h-11 rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-violet-300"><option value="NORMAL">Bình thường</option><option value="URGENT">Gấp</option></select></label>
                <label className="grid gap-1.5 text-xs font-semibold text-slate-600 md:col-span-2">Ghi chú kỹ thuật<textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Tình trạng khi nhận, phụ kiện đi kèm..." rows={2} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-800 outline-none focus:border-violet-300" /></label>
                <div data-admin-form-panel className="flex h-20 items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50 text-sm font-medium text-slate-400 md:col-span-2"><Camera className="h-5 w-5" /> Ảnh tiếp nhận sẽ bổ sung ở phiên bản tiếp theo</div>
              </div>
            </div>
          ) : null}

          {step === 4 ? (
            <div className="py-8 text-center">
              <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-emerald-600"><CheckCircle2 className="h-8 w-8" /></span>
              <h4 className="mt-4 text-xl font-bold text-slate-950">Đã tiếp nhận kỹ thuật</h4>
              <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-500">Technical Issue đã được tạo và đang được đồng bộ vào cột Kiểm tra trên board.</p>
              <div className="mx-auto mt-5 grid max-w-md grid-cols-2 gap-3 text-left text-sm">
                <div className="rounded-xl border border-slate-200 p-3"><div className="text-xs text-slate-400">Service Request</div><div className="mt-1 truncate font-bold text-slate-800">{createdResult?.serviceRequestRef || "Đã tạo"}</div></div>
                <div className="rounded-xl border border-slate-200 p-3"><div className="text-xs text-slate-400">Technical Issue</div><div className="mt-1 truncate font-bold text-slate-800">{createdResult?.technicalIssueId || "Đã tạo"}</div></div>
              </div>
            </div>
          ) : null}
        </div>

        {error ? <div className="border-t border-rose-100 bg-rose-50 px-6 py-2.5 text-sm font-medium text-rose-700">{error}</div> : null}
    </AdminPanel>
  );
}
