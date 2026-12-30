"use client";

import { AdminListFooter } from "@/domains/shared/ui/admin-design-contract/AdminListFooter";
import { AdminMoney } from "@/domains/shared/ui/admin-design-contract/AdminMoney";
import type { WatchListPriceTotal, WatchListPriceTotals } from "./types";

function PriceTotal({ label, value, count }: { label: string; value: WatchListPriceTotal; count: number }) {
  return <span className="inline-flex flex-wrap items-baseline gap-x-2 gap-y-1">
    <span>{label}:</span>
    {value.amount !== null ? <AdminMoney amount={value.amount} precision="exact" className="font-semibold text-slate-900" /> : <span>{count === 0 ? "0 ₫" : "Chưa có giá"}</span>}
    {value.pricedCount < count && <span className="text-xs">({value.pricedCount.toLocaleString("vi-VN")}/{count.toLocaleString("vi-VN")} có giá)</span>}
  </span>;
}

/** Totals cover all filtered results, independently of the visible page. */
export function WatchListFooter({ total, page, totalPages, loading, totals, canViewCost, unavailable, onPage }: {
  total: number; page: number; totalPages: number; loading?: boolean;
  totals?: WatchListPriceTotals; canViewCost: boolean; unavailable?: boolean; onPage: (page: number) => void;
}) {
  return <AdminListFooter total={total} unit="đồng hồ" page={page} totalPages={totalPages} pending={loading}
    onPrevious={() => onPage(Math.max(1, page - 1))} onNext={() => onPage(Math.min(totalPages, page + 1))}
    detail={<div role="group" aria-label="Tổng giá theo kết quả lọc" className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
      {loading ? <span role="status">Đang tính tổng giá…</span> : unavailable || !totals ? <span>Chưa tải được tổng giá.</span> : <>
        {canViewCost && totals.cost && <PriceTotal label="Tổng giá mua" value={totals.cost} count={totals.matchedCount} />}
        <PriceTotal label="Tổng giá bán" value={totals.sale} count={totals.matchedCount} />
        <span>Theo toàn bộ kết quả lọc</span>
      </>}
    </div>} />;
}
