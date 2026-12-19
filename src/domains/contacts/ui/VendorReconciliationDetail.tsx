"use client";
import { useEffect, useState } from "react";
import { AdminContentDialog } from "@/domains/shared/ui/admin-design-contract/AdminContentDialog";
import { AdminDataTable } from "@/domains/shared/ui/admin-design-contract/AdminDataTable";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { AdminLoadingStatus } from "@/domains/shared/ui/admin-design-contract/AdminLoadingStatus";
import { AdminListThumbnail } from "@/domains/shared/ui/admin-design-contract/AdminListThumbnail";
import { AdminListFooter } from "@/domains/shared/ui/admin-design-contract/AdminListFooter";
import PaymentStatusSignal from "@/domains/payment/ui/signals/PaymentStatusSignal";
import {
  reconciliationMoney as money,
  reconciliationDate as date,
  reconciliationMethodLabel,
  reconciliationActionLabel,
  reconciliationDocumentStatus,
  reconciliationPaymentState,
  type ReconciliationPage,
  type ReconciliationRow,
} from "../shared/vendor-reconciliation";

export function VendorReconciliationDetail({
  row,
  onClose,
  onAccessDenied,
}: {
  row: ReconciliationRow;
  onClose: () => void;
  onAccessDenied: () => void;
}) {
  const [data, setData] = useState<ReconciliationPage | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(true),
    [page, setPage] = useState(1),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    setBusy(true);
    setError("");
    setData(null);
    const params = new URLSearchParams({
      documentKind: row.kind,
      documentId: row.id,
      view: "all",
      paymentPage: String(page),
    });
    void fetch(`/api/vendor/reconciliation?${params}`, {
      cache: "no-store",
      signal: abort.signal,
    })
      .then(async (response) => {
        const json = await response.json();
        if (!response.ok) {
          if (response.status === 401 || response.status === 403)
            onAccessDenied();
          throw new Error(json.message || "Chưa tải được chi tiết chứng từ.");
        }
        if (!abort.signal.aborted) setData(json);
      })
      .catch((error) => {
        if (!abort.signal.aborted)
          setError(
            error instanceof Error ? error.message : "Không thể tải chi tiết.",
          );
      })
      .finally(() => {
        if (!abort.signal.aborted) setBusy(false);
      });
    return () => abort.abort();
  }, [row.id, row.kind, page, retry, onAccessDenied]);
  const current = data?.items[0],
    details = data?.detail;
  const knownLines =
    current?.watches.length &&
    current.watches.every(
      (w) =>
        w.lineTotal != null && (!w.currency || w.currency === current.currency),
    );
  const difference =
    knownLines && current?.total != null
      ? current.total -
        current.watches.reduce((sum, w) => sum + Number(w.lineTotal), 0)
      : null;
  return (
    <AdminContentDialog
      title={`Đối chiếu ${row.reference}`}
      layout="media"
      onClose={onClose}
      description="Chi tiết đồng hồ và từng phiếu thu / chi của chứng từ."
    >
      <div className="space-y-5 p-4 sm:p-5">
        {busy && (
          <AdminLoadingStatus>Đang tải chi tiết đối chiếu…</AdminLoadingStatus>
        )}
        {error && (
          <div
            role="alert"
            className="flex items-center gap-3 text-sm text-rose-700"
          >
            {error}
            <AdminButton
              density="compact"
              onClick={() => setRetry((n) => n + 1)}
            >
              Thử lại
            </AdminButton>
          </div>
        )}
        {current && details && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">
                  {reconciliationActionLabel(current.action, data.vendorName)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {current.kind === "ACQUISITION" ||
                  current.kind === "CONSIGNMENT"
                    ? "Ngày trên phiếu mua / ký gửi"
                    : "Ngày tạo chứng từ"}
                  : {date(current.date)} (UTC+7)
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {reconciliationDocumentStatus(current.status)}
                  {current.description && current.kind === "TECHNICAL_ISSUE"
                    ? ` · ${current.description}`
                    : ""}
                </p>
              </div>
              <PaymentStatusSignal
                variant="badge"
                displayState={reconciliationPaymentState(current)}
                totalAmount={current.total}
                paidAmount={current.paid}
                remainingAmount={current.remaining}
              />
            </div>
            <dl className="grid gap-4 border-y border-slate-100 py-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-slate-500">Giá trị chứng từ</dt>
                <dd className="mt-1 font-semibold tabular-nums">
                  {money(current.total, current.currency)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">
                  Đã thanh toán thực tế
                </dt>
                <dd className="mt-1 font-semibold tabular-nums">
                  {money(current.paid, current.currency)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">
                  {current.direction === "OUT"
                    ? "Shop còn trả NCC"
                    : "NCC còn trả shop"}
                </dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">
                  {money(current.remaining, current.currency)}
                </dd>
              </div>
            </dl>
            {current.total != null && Number(current.paid) > current.total && (
              <p className="text-sm text-orange-700">
                Đã thanh toán dư{" "}
                {money(Number(current.paid) - current.total, current.currency)}.
                Khoản dư không tự bù sang chứng từ khác.
              </p>
            )}
            <section aria-label="Chi tiết đồng hồ">
              <h3 className="mb-3 text-sm font-semibold">
                Đồng hồ / sản phẩm trong chứng từ
              </h3>
              <AdminDataTable
                label="Giá từng đồng hồ"
                mobile="stack"
                items={current.watches}
                rowKey={(w) => w.id}
                empty="Chứng từ không có dòng đồng hồ."
                columns={[
                  {
                    key: "watch",
                    label: "Đồng hồ",
                    primary: true,
                    cell: (w) => (
                      <div className="flex min-w-0 gap-3">
                        <AdminListThumbnail src={w.imageUrl} label={w.title} />
                        <div className="min-w-0">
                          <p className="break-words font-semibold">{w.title}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            {w.sku || "Chưa có SKU"}
                          </p>
                        </div>
                      </div>
                    ),
                  },
                  {
                    key: "qty",
                    label: "Số lượng",
                    align: "end",
                    cell: (w) => w.quantity,
                  },
                  {
                    key: "unit",
                    label:
                      current.kind === "ORDER"
                        ? "Giá chốt bán / chiếc"
                        : "Đơn giá giao dịch",
                    align: "end",
                    cell: (w) =>
                      money(w.unitPrice, w.currency || current.currency),
                  },
                  {
                    key: "total",
                    label: "Thành tiền dòng",
                    align: "end",
                    cell: (w) =>
                      money(w.lineTotal, w.currency || current.currency),
                  },
                ]}
              />
              <p className="mt-2 text-xs text-slate-500">
                Thanh toán ghi nhận theo toàn bộ chứng từ; không tự chia số đã
                trả cho từng đồng hồ.
              </p>
              {difference != null && Math.abs(difference) > 0.005 && (
                <p className="mt-2 text-xs text-orange-700">
                  Chênh lệch giữa tổng chứng từ và tổng các dòng:{" "}
                  {money(difference, current.currency)}. Cần đối chiếu trên
                  chứng từ gốc.
                </p>
              )}
            </section>
            <section aria-label="Lịch sử thu chi">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">
                  Lịch sử phiếu thu / chi
                </h3>
                <span className="text-xs text-slate-500">
                  {details.paymentTotal} phiếu
                </span>
              </div>
              <AdminDataTable
                label="Các lần thanh toán"
                mobile="stack"
                items={details.payments}
                rowKey={(p) => p.id}
                empty="Chưa có phiếu thu / chi cho chứng từ này."
                columns={[
                  {
                    key: "receipt",
                    label: "Phiếu thu / chi",
                    primary: true,
                    cell: (p) => (
                      <div>
                        <p className="font-semibold">{p.reference}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          Tạo phiếu: {date(p.createdAt)}
                        </p>
                      </div>
                    ),
                  },
                  {
                    key: "date",
                    label: "Ngày thực thu / chi",
                    cell: (p) => date(p.paidAt),
                  },
                  {
                    key: "method",
                    label: "Phương thức",
                    cell: (p) => reconciliationMethodLabel(p.method),
                  },
                  {
                    key: "amount",
                    label: "Số tiền",
                    align: "end",
                    cell: (p) => money(p.amount, p.currency),
                  },
                  {
                    key: "status",
                    label: "Tình trạng",
                    cell: (p) => (
                      <div>
                        <PaymentStatusSignal
                          variant="badge"
                          status={p.status === "COLLECTED" ? "PAID" : p.status}
                          displayState={
                            ["PAID", "COLLECTED"].includes(p.status)
                              ? "paid"
                              : ["CANCELED", "CANCELLED"].includes(p.status)
                                ? "cancelled"
                                : p.status === "FAILED"
                                  ? "review"
                                  : "unpaid"
                          }
                          totalAmount={p.amount}
                        />
                        <p className="mt-1 text-xs text-slate-500">
                          {p.counted
                            ? "Đã tính vào số thanh toán"
                            : "Chưa tính vào số thanh toán"}
                        </p>
                      </div>
                    ),
                  },
                ]}
              />
              <AdminListFooter
                total={details.paymentTotal}
                unit="phiếu"
                page={page}
                totalPages={Math.max(
                  1,
                  Math.ceil(details.paymentTotal / details.paymentPageSize),
                )}
                pending={busy}
                onPrevious={() => setPage((p) => Math.max(1, p - 1))}
                onNext={() => setPage((p) => p + 1)}
              />
            </section>
            <p className="text-xs text-slate-500">
              Cập nhật {date(data.asOf)}. Ngày giao dịch và ngày thực thanh toán
              là hai mốc riêng.
            </p>
          </>
        )}
      </div>
    </AdminContentDialog>
  );
}
