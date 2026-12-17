"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Search } from "lucide-react";
import {
  AdminButton,
  AdminDisclosureSummary,
} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { ADMIN_UI } from "@/domains/shared/ui/admin-design-contract/admin-ui.tokens";
import { AdminListFooter } from "@/domains/shared/ui/admin-design-contract/AdminListFooter";
import { PaymentStatusSignal } from "@/domains/payment/ui/signals";
import {
  readUiResponse,
  uiFeedbackMessage,
} from "@/domains/shared/feedback/read-ui-response";
import type {
  DirectoryView,
  VendorTransaction,
  VendorTransactionPage,
} from "../shared/contact-directory";
import { vendorSourceSummary } from "../shared/contact-directory";
import {
  vendorBusinessState,
  vendorMoney,
  vendorPaymentState,
  vendorSourceLabel,
  type VendorTransactionQuery,
} from "../shared/vendor-transactions";

const date = (v: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(v));
function PaymentState({ item }: { item: VendorTransaction }) {
  return (
    <PaymentStatusSignal
      variant="badge"
      displayState={vendorPaymentState(item)}
      totalAmount={item.total}
      paidAmount={item.paidAmount}
      remainingAmount={item.remainingAmount}
    />
  );
}

export function VendorTransactions({
  id,
  name,
  mode = "preview",
  initialView = "all",
}: {
  id: string;
  name: string;
  mode?: "preview" | "detail";
  initialView?: DirectoryView;
}) {
  const detailed = mode === "detail";
  const [view, setView] = useState(initialView),
    [source, setSource] = useState<VendorTransactionQuery["source"]>("all"),
    [direction, setDirection] =
      useState<VendorTransactionQuery["direction"]>("all"),
    [search, setSearch] = useState(""),
    [query, setQuery] = useState(""),
    [page, setPage] = useState(1),
    [reload, setReload] = useState(0);
  const [data, setData] = useState<VendorTransactionPage | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  useEffect(() => {
    const c = new AbortController();
    setLoading(true);
    setError("");
    setData(null);
    const params = new URLSearchParams({
      page: String(page),
      view,
      mode,
      source,
      direction,
      q: query,
    });
    void fetch(
      `/api/admin/contacts/vendors/${encodeURIComponent(id)}/orders?${params}`,
      { cache: "no-store", signal: c.signal },
    )
      .then(async (r) => {
        const result = await readUiResponse(
          r,
          "Không tải được giao dịch nhà cung cấp. Vui lòng thử lại.",
        );
        if (!c.signal.aborted)
          setData(result as unknown as VendorTransactionPage);
      })
      .catch((e) => {
        if (!c.signal.aborted)
          setError(
            uiFeedbackMessage(
              e,
              "Không tải được giao dịch nhà cung cấp. Vui lòng thử lại.",
            ),
          );
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, [id, page, view, mode, source, direction, query, reload]);
  function reset() {
    setPage(1);
    setSource("all");
    setDirection("all");
    setView("all");
    setSearch("");
    setQuery("");
  }
  return (
    <section
      aria-label={`Giao dịch của ${name}`}
      aria-busy={loading}
      className="min-w-0 space-y-4"
    >
      {detailed && (
        <form
          role="search"
          aria-label="Lọc giao dịch nhà cung cấp"
          data-admin-form
          className={`${ADMIN_UI.toolbar} flex min-w-0 flex-wrap items-end gap-2`}
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setQuery(search.trim());
            setReload((n) => n + 1);
          }}
        >
          <label className="min-w-[140px] flex-1 text-xs text-slate-600">
            Loại giao dịch
            <select
              aria-label="Loại giao dịch"
              className={`${ADMIN_UI.input} mt-1 h-10 w-full px-3 text-sm`}
              value={source}
              onChange={(e) => {
                setPage(1);
                setSource(e.target.value as VendorTransactionQuery["source"]);
              }}
            >
              <option value="all">Tất cả loại</option>
              {(
                data?.allowedSources ?? [
                  "ACQUISITION",
                  "TECHNICAL_ISSUE",
                  "CONSIGNMENT",
                  "SERVICE",
                ]
              ).map((kind) => (
                <option key={kind} value={kind}>
                  {vendorSourceLabel(kind as VendorTransaction["kind"])}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-[140px] flex-1 text-xs text-slate-600">
            Thanh toán
            <select
              aria-label="Thanh toán"
              className={`${ADMIN_UI.input} mt-1 h-10 w-full px-3 text-sm`}
              value={view}
              onChange={(e) => {
                setPage(1);
                setView(e.target.value as DirectoryView);
              }}
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="unpaid">Chưa thanh toán</option>
              <option value="paid">Đã thanh toán</option>
            </select>
          </label>
          <label className="min-w-[140px] flex-1 text-xs text-slate-600">
            Chiều giao dịch
            <select
              aria-label="Chiều giao dịch"
              className={`${ADMIN_UI.input} mt-1 h-10 w-full px-3 text-sm`}
              value={direction}
              onChange={(e) => {
                setPage(1);
                setDirection(
                  e.target.value as VendorTransactionQuery["direction"],
                );
              }}
            >
              <option value="all">Cả thu và chi</option>
              <option value="OUT">Trả nhà cung cấp</option>
              <option value="IN">Thu từ đối tác</option>
            </select>
          </label>
          <div className="flex w-full min-w-0 items-center gap-2">
            <label className="min-w-0 flex-1">
              <span className="sr-only">Tìm mã hoặc nội dung giao dịch</span>
              <input
                className={`${ADMIN_UI.input} h-10 w-full px-3 text-sm`}
                type="search"
                value={search}
                maxLength={200}
                placeholder="Tìm mã hoặc nội dung giao dịch…"
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <AdminButton
              type="submit"
              variant="quiet"
              density="compact"
              disabled={loading}
            >
              <Search size={16} aria-hidden="true" />
              Tìm
            </AdminButton>
            {(source !== "all" ||
              direction !== "all" ||
              view !== "all" ||
              query) && (
              <AdminButton variant="quiet" density="compact" onClick={reset}>
                Xóa lọc
              </AdminButton>
            )}
          </div>
        </form>
      )}
      {loading && (
        <p role="status" className="text-sm text-slate-500">
          Đang tải giao dịch…
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-rose-700">
          {error}
          <AdminButton
            variant="quiet"
            density="compact"
            onClick={() => setReload((n) => n + 1)}
          >
            Thử lại
          </AdminButton>
        </p>
      )}
      {data && (
        <>
          {detailed && (
            <div
              className="grid min-w-0 gap-6 lg:grid-cols-2"
              aria-label="Tổng hợp thanh toán"
            >
              {(["OUT", "IN"] as const).map((dir) => (
                <section data-admin-keep-divider
                  key={dir}
                  aria-label={
                    dir === "OUT"
                      ? "Khoản trả nhà cung cấp"
                      : "Khoản thu từ đối tác"
                  }
                  className="min-w-0 border-b border-slate-100 pb-4"
                >
                  <h3 className={ADMIN_UI.sectionTitle}>
                    {dir === "OUT"
                      ? "Khoản trả nhà cung cấp"
                      : "Khoản thu từ đối tác"}
                  </h3>
                  {!data.directionSummaries?.some(
                    (s) => s.direction === dir,
                  ) ? (
                    <p className="mt-2 text-xs text-slate-500">
                      Không có giao dịch trong bộ lọc này.
                    </p>
                  ) : (
                    data.directionSummaries
                      .filter((s) => s.direction === dir)
                      .map((s) => (
                        <div
                          key={s.currency}
                          className="mt-3 min-w-0 space-y-2"
                        >
                          <p className="text-xs font-semibold text-slate-600">
                            {s.currency === "MIXED"
                              ? "Nhiều loại tiền"
                              : s.currency}{" "}
                            · {s.count} giao dịch
                          </p>
                          <dl className="space-y-2 text-sm">
                            {[
                              ["Giá trị giao dịch", s.total],
                              [dir === "OUT" ? "Đã trả" : "Đã thu", s.paid],
                              ["Còn lại đã xác định", s.remaining],
                            ].map(([label, value]) => (
                              <div
                                key={String(label)}
                                className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1"
                              >
                                <dt className="text-xs text-slate-500">
                                  {label}
                                </dt>
                                <dd className="max-w-full text-right font-semibold tabular-nums text-slate-900">
                                  {vendorMoney(
                                    value as number | null,
                                    s.currency,
                                  )}
                                </dd>
                              </div>
                            ))}
                          </dl>
                          {(s.unpriced > 0 || s.drafts > 0) && (
                            <p className={ADMIN_UI.metadata}>
                              {s.unpriced > 0 &&
                                `${s.unpriced} giao dịch chưa chốt giá trị`}
                              {s.unpriced > 0 && s.drafts > 0 && " · "}
                              {s.drafts > 0 && `${s.drafts} giao dịch nháp`}
                            </p>
                          )}
                        </div>
                      ))
                  )}
                </section>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-slate-700">
                {data.total.toLocaleString("vi-VN")} giao dịch
              </p>
              {data.transactionCounts && (
                <p className={ADMIN_UI.metadata}>
                  {vendorSourceSummary(data.transactionCounts)}
                </p>
              )}
            </div>
            {!detailed && (
              <p className="text-right text-xs text-slate-500">
                Giá trị giao dịch
                <strong className="block text-sm font-semibold tabular-nums text-slate-900">
                  {data.totalsByCurrency
                    .map((v) => vendorMoney(v.value, v.currency))
                    .join(" · ") || "0 VND"}
                </strong>
              </p>
            )}
          </div>
          {!data.total ? (
            <p className="py-3 text-sm text-slate-500">
              Nhà cung cấp chưa có giao dịch trong mục này.
            </p>
          ) : (
            <>
              <div
                className={`min-w-0 max-w-full overflow-x-auto ${detailed ? "" : "max-h-[480px] overflow-y-auto"}`}
              >
                <table
                  aria-label="Giao dịch nhà cung cấp"
                  className={`w-full border-collapse text-sm ${detailed ? "min-w-[940px]" : "min-w-[480px]"}`}
                >
                  <thead
                    className={`bg-slate-50 text-left text-xs font-medium text-slate-500 ${detailed ? "" : "sticky top-0 z-10"}`}
                  >
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">
                        Giao dịch
                      </th>
                      <th
                        scope="col"
                        className="w-[144px] px-3 py-2 font-medium"
                      >
                        Thanh toán
                      </th>
                      {detailed && (
                        <th
                          scope="col"
                          className="w-[120px] px-3 py-2 font-medium"
                        >
                          Chiều
                        </th>
                      )}
                      <th
                        scope="col"
                        className="w-[144px] px-3 py-2 text-right font-medium"
                      >
                        Giá trị
                      </th>
                      {detailed && (
                        <>
                          <th
                            scope="col"
                            className="w-[160px] px-3 py-2 text-right font-medium"
                          >
                            Đã thanh toán
                          </th>
                          <th
                            scope="col"
                            className="w-[144px] px-3 py-2 text-right font-medium"
                          >
                            Còn lại
                          </th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((item) => (
                      <tr
                        key={`${item.kind}:${item.id}`}
                        className="border-b border-slate-100 align-middle last:border-b-0"
                      >
                        <td className="min-w-[160px] px-3 py-3">
                          <Link
                            href={item.href}
                            className="inline-flex max-w-full items-center gap-1.5 break-all font-semibold text-blue-700 hover:underline"
                          >
                            {item.refNo === item.id
                              ? `${vendorSourceLabel(item.kind)} chưa có mã`
                              : item.refNo}
                            <ExternalLink
                              size={14}
                              aria-hidden="true"
                              className="shrink-0"
                            />
                            <span className="sr-only"> · Mở giao dịch</span>
                          </Link>
                          <p className="mt-1 text-xs text-slate-500">
                            {vendorSourceLabel(item.kind)} ·{" "}
                            {date(item.createdAt)}
                          </p>
                          {item.title !== vendorSourceLabel(item.kind) && (
                            <p
                              className={`mt-1 break-words text-xs text-slate-700 ${detailed ? "" : "line-clamp-2"}`}
                            >
                              {item.title}
                            </p>
                          )}
                          {detailed && (
                            <p className="mt-1 text-xs text-slate-500">
                              {vendorBusinessState(item)}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <PaymentState item={item} />
                          {!detailed && item.direction && (
                            <p className="mt-1 text-xs text-slate-500">
                              {item.direction === "IN"
                                ? "Thu từ đối tác"
                                : "Trả nhà cung cấp"}
                            </p>
                          )}
                        </td>
                        {detailed && (
                          <td className="px-3 py-3 text-xs text-slate-600">
                            {item.direction === "IN"
                              ? "Thu từ đối tác"
                              : "Trả nhà cung cấp"}
                          </td>
                        )}
                        <td className="px-3 py-3 text-right font-semibold tabular-nums text-slate-900">
                          {vendorMoney(item.total, item.currency)}
                        </td>
                        {detailed && (
                          <>
                            <td className="px-3 py-3 text-right tabular-nums text-slate-900">
                              {vendorMoney(item.paidAmount, item.currency)}
                              {Boolean(item.paymentCount) && (
                                <p className="mt-1 text-xs text-slate-500">
                                  {item.paymentCount} khoản
                                  {item.lastPaymentAt && (
                                    <> · {date(item.lastPaymentAt)}</>
                                  )}
                                </p>
                              )}
                            </td>
                            <td className="px-3 py-3 text-right font-semibold tabular-nums text-slate-900">
                              {vendorMoney(item.remainingAmount, item.currency)}
                            </td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!data.items.length && (
                <p className={ADMIN_UI.metadata}>
                  Trang này không còn giao dịch. Quay lại trang trước.
                </p>
              )}
              <AdminListFooter
                total={data.total}
                unit="giao dịch"
                page={page}
                totalPages={Math.ceil(data.total / data.pageSize)}
                pending={loading}
                previousLabel="Trang giao dịch trước"
                nextLabel="Trang giao dịch sau"
                onPrevious={() => setPage((n) => n - 1)}
                onNext={() => setPage((n) => n + 1)}
              />
            </>
          )}
          {detailed && (
            <details className="text-xs text-slate-500">
              <AdminDisclosureSummary className="cursor-pointer">
                Cách tính số liệu
              </AdminDisclosureSummary>
              <p className="mt-2">
                Theo bộ lọc và quyền được xem, tách từng chiều và từng loại
                tiền. Đã thanh toán chỉ gồm khoản hoàn tất đúng giao dịch, đúng
                NCC và đúng chiều; không gồm khoản hoàn tiền. Còn lại loại giao
                dịch đã hủy/trả lại; giao dịch nháp hoặc chưa chốt được ghi
                riêng. Không bù trừ khoản thu với khoản chi.
              </p>
            </details>
          )}
        </>
      )}
    </section>
  );
}
