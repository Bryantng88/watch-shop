"use client";
import { AdminDataTable } from "@/domains/shared/ui/admin-design-contract/AdminDataTable";
import { useCallback, useEffect, useState } from "react";
import {
  AdminButton,
  AdminAnchorAction,
  AdminPageCanvas,
  AdminPageHeader,
  ADMIN_UI,
} from "@/domains/shared/ui/admin-design-contract";
import { AdminLoadingStatus } from "@/domains/shared/ui/admin-design-contract/AdminLoadingStatus";
import { AdminListFooter } from "@/domains/shared/ui/admin-design-contract/AdminListFooter";
import { AdminListThumbnail } from "@/domains/shared/ui/admin-design-contract/AdminListThumbnail";
import PaymentStatusSignal from "@/domains/payment/ui/signals/PaymentStatusSignal";
import {
  reconciliationMoney as money,
  reconciliationDate as date,
  type ReconciliationRow,
  reconciliationSourceLabel,
  reconciliationPaymentState,
  reconciliationActionLabel,
  type ReconciliationPage,
  type ReconciliationQuery,
} from "../shared/vendor-reconciliation";

import { VendorReconciliationDetail } from "./VendorReconciliationDetail";
export default function VendorReconciliationWorkspace() {
  const [selected, setSelected] = useState<ReconciliationRow | null>(null);
  const accessDenied = useCallback(() => {
    setSelected(null);
    setData(null);
    setError("Tài khoản không còn quyền xem công nợ.");
  }, []);
  const [query, setQuery] = useState<ReconciliationQuery>({
    page: 1,
    view: "all",
    source: "all",
    direction: "all",
    q: "",
  });
  const [data, setData] = useState<ReconciliationPage | null>(null),
    [busy, setBusy] = useState(true),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0),
    [search, setSearch] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError("");
    const params = new URLSearchParams(
      Object.entries({ ...query, page: String(query.page) }).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    );
    void fetch(`/api/vendor/reconciliation?${params}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) {
          setData(null);
          if (
            !controller.signal.aborted &&
            (response.status === 401 || response.status === 403)
          )
            setData(null);
          throw new Error(result.message || "Chưa tải được công nợ.");
        }
        if (!controller.signal.aborted) setData(result);
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(e instanceof Error ? e.message : "Chưa tải được công nợ.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [query, retry]);
  function filter(patch: Partial<ReconciliationQuery>) {
    setSelected(null);
    setQuery((q) => ({ ...q, ...patch, page: 1 }));
  }
  const select = ADMIN_UI.input + " min-h-11 px-3 text-sm";
  return (
    <AdminPageCanvas className="!px-4 sm:!px-6">
      <AdminPageHeader
        title="Đối chiếu công nợ"
        description={
          data?.vendorName ?? "Giao dịch của vendor được liên kết với tài khoản"
        }
        meta={
          <div className="flex flex-wrap gap-2">
            <AdminButton
              variant="secondary"
              density="compact"
              disabled={busy}
              onClick={() => setRetry((n) => n + 1)}
            >
              Tải lại
            </AdminButton>
            <AdminAnchorAction
              variant="quiet"
              density="compact"
              href="/vendor/profile"
            >
              Hồ sơ
            </AdminAnchorAction>
            <AdminButton
              variant="quiet"
              density="compact"
              onClick={async () => {
                const response = await fetch("/api/vendor/auth/logout", {
                  method: "POST",
                });
                if (response.ok) window.location.assign("/vendor/login");
              }}
            >
              Đăng xuất
            </AdminButton>
          </div>
        }
      />
      {selected && data && (
        <VendorReconciliationDetail
          row={selected}
          onClose={() => setSelected(null)}
          onAccessDenied={accessDenied}
        />
      )}
      <p className="text-xs text-slate-500">
        Chỉ xem và đối chiếu; liên hệ shop khi số liệu chưa khớp. Trang này
        không xác nhận thanh toán hoặc tự bù trừ công nợ.
      </p>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          filter({ q: search.trim() });
        }}
      >
        <label className="min-w-0 basis-full text-xs text-slate-600 sm:basis-0 sm:flex-1">
          Tìm giao dịch hoặc đồng hồ
          <input
            value={search}
            maxLength={200}
            onChange={(e) => setSearch(e.target.value)}
            className={select + " mt-1.5 w-full"}
            placeholder="Mã phiếu, tên đồng hồ, SKU…"
          />
        </label>
        <label className="text-xs text-slate-600">
          Loại giao dịch
          <select
            aria-label="Loại giao dịch"
            value={query.source}
            onChange={(e) =>
              filter({
                source: e.target.value as ReconciliationQuery["source"],
              })
            }
            className={select + " mt-1.5 block"}
          >
            <option value="all">Tất cả</option>
            {[
              "ACQUISITION",
              "ORDER",
              "CONSIGNMENT",
              "TECHNICAL_ISSUE",
              "SERVICE",
            ].map((s) => (
              <option key={s} value={s}>
                {reconciliationSourceLabel(s)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-600">
          Chiều công nợ
          <select
            aria-label="Chiều công nợ"
            value={query.direction}
            onChange={(e) =>
              filter({
                direction: e.target.value as ReconciliationQuery["direction"],
              })
            }
            className={select + " mt-1.5 block"}
          >
            <option value="all">Hai chiều</option>
            <option value="OUT">Shop cần trả</option>
            <option value="IN">NCC cần trả</option>
          </select>
        </label>
        <label className="text-xs text-slate-600">
          Từ ngày
          <input
            aria-label="Từ ngày"
            type="date"
            value={query.from || ""}
            onChange={(e) => filter({ from: e.target.value || undefined })}
            className={select + " mt-1.5 block"}
          />
        </label>
        <label className="text-xs text-slate-600">
          Đến ngày
          <input
            aria-label="Đến ngày"
            type="date"
            value={query.to || ""}
            onChange={(e) => filter({ to: e.target.value || undefined })}
            className={select + " mt-1.5 block"}
          />
        </label>
        <AdminButton type="submit" variant="secondary" disabled={busy}>
          Tìm
        </AdminButton>
      </form>
      {data && (
        <section
          aria-label="Tổng hợp công nợ"
          className="border-y border-slate-100 py-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {data.summaries.map((s) => (
              <div key={s.direction + s.currency}>
                <p className="text-xs text-slate-500">
                  {s.direction === "OUT"
                    ? "Shop cần trả NCC"
                    : "NCC cần trả shop"}{" "}
                  · {s.currency}
                </p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-slate-950">
                  {money(
                    s.remaining ?? (s.currency === "MIXED" ? null : 0),
                    s.currency,
                  )}
                </p>
                {(s.total != null || s.paid != null) && (
                  <p className="mt-2 text-xs text-slate-500">
                    Giá trị đã chốt: {money(s.total, s.currency)} · Đã thanh
                    toán: {money(s.paid, s.currency)} · {s.count} giao dịch
                  </p>
                )}
                {s.unpriced > 0 && (
                  <p className="mt-1 text-xs text-orange-700">
                    Chưa gồm {s.unpriced} khoản chưa chốt/cần đối chiếu.
                  </p>
                )}
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Công nợ hiện tại của giao dịch trong bộ lọc, không phụ thuộc tab
            thanh toán. Khoảng ngày lọc ngày mua/bán, không phải mốc khóa sổ
            thanh toán. Không cộng khác loại tiền. Cập nhật {date(data.asOf)}.
          </p>
        </section>
      )}
      {data && !data.customerLinked && (
        <p className="text-sm text-slate-600">
          Shop chưa liên kết hồ sơ khách hàng: hiện chưa có dữ liệu đơn bán cho
          vendor trong báo cáo này.
        </p>
      )}
      <div className="flex flex-wrap gap-2" aria-label="Lọc thanh toán">
        {(
          [
            ["unpaid", "Còn phải thanh toán"],
            ["paid", "Đã thanh toán"],
            ["all", "Tất cả"],
          ] as const
        ).map(([value, label]) => (
          <AdminButton
            key={value}
            variant={query.view === value ? "secondary" : "quiet"}
            density="compact"
            aria-pressed={query.view === value}
            onClick={() => filter({ view: value })}
          >
            {label}
          </AdminButton>
        ))}
      </div>
      {busy && <AdminLoadingStatus>Đang tải danh sách…</AdminLoadingStatus>}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 text-sm text-rose-700"
        >
          {error}
          <AdminButton
            variant="secondary"
            density="compact"
            onClick={() => setRetry((n) => n + 1)}
          >
            Thử lại
          </AdminButton>
        </div>
      )}
      <AdminDataTable
        label="Danh sách đối chiếu"
        items={data?.items ?? []}
        rowKey={(row) => row.kind + row.id}
        mobile="stack"
        loading={busy}
        empty={error ? "" : "Không có giao dịch trong bộ lọc này."}
        columns={[
          {
            key: "0",
            label: "Giao dịch / đồng hồ",
            primary: true,
            cell: (row) => (
              <div className="min-w-0">
                <h2 className="break-words text-sm font-semibold text-slate-950">
                  <AdminButton
                    variant="quiet"
                    density="compact"
                    onClick={() => setSelected(row)}
                    aria-label={`Đối chiếu ${row.reference}`}
                  >
                    {row.reference}
                  </AdminButton>
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {reconciliationSourceLabel(row.kind)} · {date(row.date)}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  {row.direction === "OUT" ? "Shop trả NCC" : "NCC trả shop"}
                </p>
                <ul
                  className="mt-3 space-y-3"
                  aria-label={`Watch trong ${row.reference}`}
                >
                  {row.watches.map((watch) => (
                    <li
                      key={watch.id}
                      className="flex min-w-0 items-start gap-3"
                    >
                      <AdminListThumbnail
                        src={watch.imageUrl}
                        label={watch.title || "Đồng hồ"}
                      />
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold text-slate-950">
                          {watch.title || "Đồng hồ"}
                        </p>
                        <p className="mt-1 break-words text-xs text-slate-500">
                          {watch.sku || "Chưa có SKU"} · SL {watch.quantity}
                          {watch.unitPrice != null && (
                            <>
                              {" "}
                              ·{" "}
                              {money(
                                watch.unitPrice,
                                watch.currency || row.currency,
                              )}{" "}
                              / chiếc
                            </>
                          )}
                        </p>
                        <p
                          className={`mt-1 text-xs font-medium ${row.action === "SELL_TO_VENDOR" ? "text-blue-700" : "text-slate-600"}`}
                        >
                          {reconciliationActionLabel(
                            row.action,
                            data?.vendorName ?? "Vendor",
                          )}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
                {!row.watches.length && (
                  <p className="mt-2 text-xs text-slate-600">
                    {reconciliationActionLabel(
                      row.action,
                      data?.vendorName ?? "Vendor",
                    )}
                  </p>
                )}
              </div>
            ),
          },
          {
            key: "1",
            label: "Giá trị giao dịch",
            width: "20%",
            cell: (row) => (
              <div>
                <span className="text-sm tabular-nums text-slate-950">
                  {money(row.total, row.currency)}
                </span>
              </div>
            ),
          },
          {
            key: "2",
            label: "Đã thanh toán",
            width: "20%",
            cell: (row) => (
              <div>
                <span className="text-sm tabular-nums text-slate-700">
                  {money(row.paid, row.currency)}
                </span>
              </div>
            ),
          },
          {
            key: "3",
            label: "Còn phải thanh toán",
            width: "20%",
            cell: (row) => (
              <div>
                <span className="text-sm font-semibold tabular-nums text-slate-950">
                  {money(row.remaining, row.currency)}
                </span>
                <div className="mt-2">
                  <PaymentStatusSignal
                    variant="badge"
                    displayState={reconciliationPaymentState(row)}
                    totalAmount={row.total}
                    remainingAmount={row.remaining}
                    paidAmount={row.paid}
                  />
                </div>
              </div>
            ),
          },
        ]}
      />
      {data && (
        <AdminListFooter
          total={data.total}
          unit="giao dịch"
          page={data.query.page}
          totalPages={Math.max(1, Math.ceil(data.total / data.pageSize))}
          pending={busy}
          onPrevious={() => setQuery((q) => ({ ...q, page: q.page - 1 }))}
          onNext={() => setQuery((q) => ({ ...q, page: q.page + 1 }))}
        />
      )}
    </AdminPageCanvas>
  );
}
