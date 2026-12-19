"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { AdminFormDialog } from "@/domains/shared/ui/admin-design-contract/AdminContentDialog";
import { AdminDataTable } from "@/domains/shared/ui/admin-design-contract/AdminDataTable";
import { useAppDialog } from "@/domains/shared/feedback/AppDialogProvider";
import PaymentStatusSignal from "./signals/PaymentStatusSignal";
import type { PaymentListItem, PaymentSummary } from "../shared/payment.types";

type Owner = { type: "ORDER" | "ACQUISITION"; id: string; label?: string };
type Data = {
  items: PaymentListItem[];
  summary: PaymentSummary;
  currency: string;
  code: string;
  direction: "IN" | "OUT";
  canComplete: boolean;
  canCreate: boolean;
  canPay: boolean;
};
const money = (value: number, currency = "VND") =>
  `${value.toLocaleString("vi-VN")} ${currency}`;

export function SourcePayments({ type, id, label = "Thu / chi" }: Owner) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <AdminButton
        type="button"
        variant="quiet"
        density="compact"
        onClick={() => setOpen(true)}
      >
        {label}
      </AdminButton>
      {open && (
        <SourcePaymentDialog
          key={`${type}-${id}`}
          type={type}
          id={id}
          label={label}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function SourcePaymentDialog({
  type,
  id,
  label,
  onClose,
}: Owner & { onClose: () => void }) {
  const router = useRouter(),
    dialog = useAppDialog();
  const [data, setData] = useState<Data | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true);
  const [method, setMethod] = useState("BANK_TRANSFER");
  const endpoint = `/api/admin/${type === "ORDER" ? "orders" : "acquisitions"}/${encodeURIComponent(id)}/payment`;
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(
        `/api/admin/payments/source/${type}/${encodeURIComponent(id)}`,
        { cache: "no-store" },
      );
      const json = await response.json();
      if (!response.ok) {
        setData(null);
        throw new Error(json.error || "Không thể tải thanh toán.");
      }
      setData(json);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Không thể tải thanh toán.",
      );
    } finally {
      setLoading(false);
    }
  }, [type, id]);
  useEffect(() => {
    void load();
  }, [load]);
  async function pay(payment?: PaymentListItem) {
    if (busy || !data?.canComplete || !data.canPay) return;
    const amount = payment
      ? Number(payment.amount)
      : Math.max(
          0,
          data.summary.totalDue -
            data.summary.paidTotal -
            data.summary.collectedTotal -
            data.summary.unpaidTotal,
        );
    if (amount <= 0) return;
    const action =
      (payment?.direction ||
        data.direction ||
        (type === "ORDER" ? "IN" : "OUT")) === "IN"
        ? "thu"
        : "chi";
    if (
      !(await dialog.confirm({
        title: `Xác nhận đã ${action} tiền?`,
        message: `${data.code || label || id}: ${money(amount, payment?.currency || data.currency)}. Chỉ xác nhận sau khi thực tế đã nhận hoặc trả tiền.`,
        confirmText: `Đã ${action} tiền`,
        tone: "warning",
      }))
    )
      return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        payment
          ? `/api/admin/payments/${encodeURIComponent(payment.id)}/complete`
          : endpoint,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            payment
              ? {
                  expectedAmount: Number(payment.amount),
                  expectedUpdatedAt: payment.updatedAt,
                }
              : { amount, method, markPaidNow: true },
          ),
        },
      );
      const json = await response.json();
      if (!response.ok)
        throw new Error(json.error || "Chưa ghi nhận được thanh toán.");
      await load();
      router.refresh();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Chưa ghi nhận được thanh toán.",
      );
      await load();
    } finally {
      setBusy(false);
    }
  }
  const paid = data ? data.summary.paidTotal + data.summary.collectedTotal : 0;
  const unallocated = data
    ? Math.max(0, data.summary.totalDue - paid - data.summary.unpaidTotal)
    : 0;
  return (
    <AdminFormDialog
      title={
        data?.code ? `Thanh toán ${data.code}` : label || "Thanh toán tại phiếu"
      }
      onClose={onClose}
      busy={busy}
      layout="workspace"
      description="Thanh toán tính theo toàn bộ chứng từ, kể cả các đồng hồ khác cùng phiếu."
    >
      {error && (
        <p role="alert" className="mb-3 text-sm text-rose-700">
          {error}
        </p>
      )}
      {loading && !data ? (
        <p role="status" className="flex items-center gap-2 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          Đang tải thanh toán…
        </p>
      ) : (
        data && (
          <>
            <dl className="mb-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt>Tổng phiếu</dt>
                <dd className="font-semibold">
                  {money(data.summary.totalDue, data.currency)}
                </dd>
              </div>
              <div>
                <dt>Đã thanh toán</dt>
                <dd className="font-semibold">{money(paid, data.currency)}</dd>
              </div>
              <div>
                <dt>Còn thanh toán</dt>
                <dd className="font-semibold">
                  {money(
                    Math.max(0, data.summary.totalDue - paid),
                    data.currency,
                  )}
                </dd>
              </div>
            </dl>
            <AdminDataTable
              label="Phiếu thu chi của chứng từ"
              items={data.items}
              rowKey={(row) => row.id}
              columns={[
                {
                  key: "ref",
                  label: "Phiếu thu / chi",
                  primary: true,
                  cell: (row) => row.refNo || row.id,
                },
                {
                  key: "amount",
                  label: "Số tiền",
                  align: "end",
                  cell: (row) =>
                    money(Number(row.amount), row.currency || "VND"),
                },
                {
                  key: "status",
                  label: "Tình trạng",
                  cell: (row) => (
                    <PaymentStatusSignal
                      variant="badge"
                      status={String(row.status)}
                      displayState={
                        ["PAID", "COLLECTED"].includes(String(row.status))
                          ? "paid"
                          : ["CANCELED", "CANCELLED"].includes(
                                String(row.status),
                              )
                            ? "cancelled"
                            : row.status === "FAILED"
                              ? "review"
                              : "unpaid"
                      }
                      totalAmount={row.amount}
                    />
                  ),
                },
                {
                  key: "action",
                  label: "",
                  cell: (row) =>
                    data.canComplete &&
                    data.canPay &&
                    row.status === "UNPAID" &&
                    row.method !== "COD" ? (
                      <AdminButton
                        type="button"
                        disabled={busy || loading}
                        variant="secondary"
                        density="compact"
                        onClick={() => void pay(row)}
                      >
                        Xác nhận đã {row.direction === "OUT" ? "chi" : "thu"}
                      </AdminButton>
                    ) : row.method === "COD" && row.status === "UNPAID" ? (
                      <span className="text-xs">Thu hộ qua vận chuyển</span>
                    ) : null,
                },
              ]}
            />
            {unallocated > 0 &&
              data.canPay &&
              data.canCreate &&
              data.canComplete && (
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <label className="text-sm">
                    Phương thức{" "}
                    <select
                      aria-label="Phương thức thanh toán"
                      className="rounded-lg border border-slate-200 p-2"
                      value={method}
                      onChange={(event) => setMethod(event.target.value)}
                      disabled={busy}
                    >
                      <option value="BANK_TRANSFER">Chuyển khoản</option>
                      <option value="CASH">Tiền mặt</option>
                    </select>
                  </label>
                  <AdminButton
                    type="button"
                    variant="primary"
                    disabled={busy || loading}
                    onClick={() => void pay()}
                  >
                    Ghi nhận đã{" "}
                    {(data.direction || (type === "ORDER" ? "IN" : "OUT")) ===
                    "IN"
                      ? "thu"
                      : "chi"}{" "}
                    {money(unallocated, data.currency)}
                  </AdminButton>
                </div>
              )}
          </>
        )
      )}
      {!data && !loading && (
        <AdminButton
          type="button"
          onClick={() => {
            setError("");
            void load();
          }}
        >
          Thử lại
        </AdminButton>
      )}
    </AdminFormDialog>
  );
}
