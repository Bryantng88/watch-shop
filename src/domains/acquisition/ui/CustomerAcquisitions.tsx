"use client";
import { useEffect, useState } from "react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { AdminListFooter } from "@/domains/shared/ui/admin-design-contract/AdminListFooter";
import AcquisitionEditModal from "./edit/AcquisitionEditModal";
type HistoryPage = {
  items: {
    id: string;
    refNo: string | null;
    type: string;
    status: string;
    acquiredAt: string;
    currency: string;
    totalAmount: number | null;
    titles: string[];
  }[];
  total: number;
  page: number;
  totalPages: number;
};
const statuses: Record<string, string> = {
  DRAFT: "Bản nháp",
  POSTED: "Đã nhập kho",
  CANCELED: "Đã hủy",
  RETURNED: "Đã trả",
};
export function CustomerAcquisitions({ id }: { id: string }) {
  const [page, setPage] = useState(1),
    [data, setData] = useState<HistoryPage | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [reload, setReload] = useState(0),
    [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setData(null);
    void fetch(
      `/api/admin/contacts/customers/${encodeURIComponent(id)}/acquisitions?page=${page}`,
      { cache: "no-store", signal: controller.signal },
    )
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok)
          throw Error(json.error || "Không tải được lịch sử thu mua.");
        if (!controller.signal.aborted) setData(json);
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(
            e instanceof Error ? e.message : "Không tải được lịch sử thu mua.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id, page, reload]);
  return (
    <section
      data-admin-rows
      aria-label="Lịch sử bán lại cho shop"
      aria-busy={loading}
      className="min-w-0"
    >
      {loading && (
        <p role="status" className="py-3 text-sm text-slate-500">
          Đang tải lịch sử thu mua…
        </p>
      )}
      {error && (
        <div role="alert" className="py-3 text-sm text-slate-500">
          {error}
          <AdminButton
            variant="quiet"
            density="compact"
            onClick={() => setReload((n) => n + 1)}
          >
            Thử lại
          </AdminButton>
        </div>
      )}
      {data && !data.items.length && (
        <p className="py-3 text-sm text-slate-500">
          Chưa có phiếu thu mua từ khách hàng này.
        </p>
      )}
      {data?.items.map((item) => (
        <div
          data-admin-row key={item.id}
          className="flex items-start justify-between gap-3 border-b border-slate-100 py-3 last:border-0"
        >
          <div className="min-w-0">
            <AdminButton
              type="button"
              variant="quiet"
              density="compact"
              onClick={() => setOpen(item.id)}
            >
              {item.refNo || "Phiếu nháp"}
            </AdminButton>
            <p className="mt-1 truncate text-sm text-slate-900">
              {item.titles.join(" · ") || "Đồng hồ"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {item.type === "TRADE_IN" ? "Đổi đồng hồ" : "Mua lại"} ·{" "}
              {statuses[item.status] || item.status} ·{" "}
              {new Intl.DateTimeFormat("vi-VN", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                timeZone: "Asia/Ho_Chi_Minh",
              }).format(new Date(item.acquiredAt))}
            </p>
          </div>
          {item.totalAmount !== null && (
            <span className="shrink-0 text-sm tabular-nums text-slate-900">
              {item.totalAmount.toLocaleString("vi-VN")} {item.currency}
            </span>
          )}
        </div>
      ))}
      {data && (
        <AdminListFooter
          total={data.total}
          unit="phiếu"
          page={page}
          totalPages={data.totalPages}
          pending={loading}
          onPrevious={() => setPage((n) => n - 1)}
          onNext={() => setPage((n) => n + 1)}
        />
      )}
      {open && (
        <AcquisitionEditModal
          open
          acquisitionId={open}
          onClose={() => setOpen(null)}
          canManage={false}
          canViewFinancials={
            typeof data?.items.find((item) => item.id === open)?.totalAmount ===
            "number"
          }
        />
      )}
    </section>
  );
}
