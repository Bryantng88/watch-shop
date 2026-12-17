"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { AdminContentDialog } from "@/domains/shared/ui/admin-design-contract/AdminContentDialog";
import type { OrderTechnicalIssue } from "../../shared/service-follow-up";
import { technicalIssueLabel } from "../../shared/service-follow-up";
import { ServiceFollowUpPanel } from "./ServiceFollowUpPanel";

export function TechnicalIssueLinks({
  issues,
  total,
  orderId,
  onChanged,
}: {
  issues: OrderTechnicalIssue[];
  total: number;
  orderId: string;
  onChanged?: () => void;
}) {
  const [selected, setSelected] = useState<OrderTechnicalIssue | null>(null);
  return (
    <div className="min-w-0 space-y-2">
      <p className="text-xs font-semibold text-slate-700">
        TI liên quan · {total}
      </p>
      {!total && <p className="text-xs text-slate-500">Chưa có TI liên kết.</p>}
      <ul data-admin-rows className="divide-y divide-slate-100">
        {issues.map((i) => (
          <li key={i.id} className="min-w-0 py-2">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <AdminButton
                variant="quiet"
                density="compact"
                className="max-w-full text-left text-sm"
                onClick={() => setSelected(i)}
              >
                {i.title}
              </AdminButton>
              <span className="text-xs text-slate-500">
                {technicalIssueLabel(i.status)}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {i.serviceRefNo || "Service"} ·{" "}
              {i.billing === "INCLUDED"
                ? "Thuộc dịch vụ trong đơn"
                : i.billing === "ADDED"
                  ? "Đã ghi nhận giá thu"
                  : "Phát sinh chưa xác nhận thu"}
              {i.chargeOrderId && i.chargeOrderId !== orderId && (
                <>
                  {" "}
                  ·{" "}
                  <Link
                    href={`/admin/orders/${encodeURIComponent(i.chargeOrderId)}`}
                    className="text-blue-700 hover:underline"
                  >
                    Đơn bổ sung {i.chargeOrderRef}
                  </Link>
                </>
              )}
            </p>
          </li>
        ))}
      </ul>
      {total > issues.length && (
        <Link
          href="/admin/services/issues-board"
          className="text-xs text-blue-700 hover:underline"
        >
          Mở danh sách kỹ thuật để xem thêm TI
        </Link>
      )}
      {selected && (
        <AdminContentDialog
          title={selected.title}
          onClose={() => setSelected(null)}
          footer={
            <Link
              href={`/admin/service-requests/${encodeURIComponent(selected.serviceRequestId)}`}
              className="text-sm text-blue-700 hover:underline"
            >
              Mở hồ sơ service
            </Link>
          }
        >
          <ServiceFollowUpPanel issueId={selected.id} onChanged={onChanged} />
        </AdminContentDialog>
      )}
    </div>
  );
}
export function OrderTechnicalIssues({
  orderId,
  onChanged,
}: {
  orderId: string;
  onChanged?: () => void;
}) {
  const [data, setData] = useState<{
      total: number;
      items: OrderTechnicalIssue[];
    } | null>(null),
    [error, setError] = useState(""),
    [reload, setReload] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setError("");
    void fetch(
      `/api/admin/orders/${encodeURIComponent(orderId)}/technical-issues`,
      { cache: "no-store", signal: c.signal },
    )
      .then(async (r) => {
        if (r.status === 403) return;
        const v = await r.json();
        if (!r.ok) throw Error(v.error || "Không tải được TI liên quan.");
        if (!c.signal.aborted) setData(v);
      })
      .catch((e) => {
        if (!c.signal.aborted)
          setError(
            e instanceof Error ? e.message : "Không tải được TI liên quan.",
          );
      });
    return () => c.abort();
  }, [orderId, reload]);
  if (!data && !error) return null;
  return (
    <section
      className="min-w-0 border-b border-slate-100 py-4"
      aria-label="TI của đơn hàng"
    >
      {error ? (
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
      ) : (
        data && (
          <TechnicalIssueLinks
            issues={data.items}
            total={data.total}
            orderId={orderId}
            onChanged={() => {
              setReload((n) => n + 1);
              onChanged?.();
            }}
          />
        )
      )}
    </section>
  );
}
