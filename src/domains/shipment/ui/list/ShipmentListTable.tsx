"use client";
import { AdminTableFrame } from "@/domains/shared/ui/admin-design-contract/AdminDataTable";

import { AdminListFooter } from "@/domains/shared/ui/admin-design-contract/AdminListFooter";

import ShipmentListRow from "./ShipmentListRow";
import { buildHref } from "./helpers";
import type { ShipmentListItem } from "./types";

export default function ShipmentListTable({
  items,
  total,
  page,
  totalPages,
  pathname,
  searchParams,
  onEdit,
  onDelivered,
  onReturned,
  onReceiveReturn,
  onCreateFee,
}: {
  items: ShipmentListItem[];
  total: number;
  page: number;
  totalPages: number;
  pathname: string;
  searchParams: URLSearchParams;
  onEdit?: (row: ShipmentListItem) => void;
  onCreateFee?: (row: ShipmentListItem) => void;
  onDelivered?: (row: ShipmentListItem) => void;
  onReturned?: (row: ShipmentListItem) => void;
  onReceiveReturn?: (row: ShipmentListItem) => void;
}) {
  return (
    <div data-admin-form-panel className="relative overflow-visible rounded-[28px] border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold text-slate-950">Danh sách giao hàng</h2>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-500">
            {total} shipment
          </span>
        </div>
      </div>

      <div className="relative overflow-visible">
          <AdminTableFrame
            label="Danh sách giao hàng"
            columns={[
              { key: "shipment", label: "Shipment", width: 180 },
              { key: "order", label: "Order", width: 135 },
              { key: "customer", label: "Khách hàng", width: 160 },
              { key: "address", label: "Địa chỉ", width: 260 },
              { key: "carrier", label: "Vận chuyển", width: 150 },
              { key: "status", label: "Trạng thái", width: 130 },
              { key: "fee", label: "Phí ship", width: 120, align: "end" },
              { key: "updated", label: "Cập nhật", width: 145 },
              {
                key: "actions",
                label: "Thao tác",
                width: 100,
                align: "end",
                sticky: true,
              },
            ]}
            minWidth={1380}
            rowCount={items.length}
            empty="Không có shipment phù hợp."
          >
            {items.map((item) => (
              <ShipmentListRow
                key={item.id}
                item={item}
                onEdit={onEdit}
                onCreateFee={onCreateFee}
                onDelivered={onDelivered}
                onReturned={onReturned}
                onReceiveReturn={onReceiveReturn}
              />
            ))}
          </AdminTableFrame>
      </div>

      <AdminListFooter total={total} unit="vận đơn" page={page} totalPages={totalPages}
        previousHref={buildHref(pathname, searchParams, { page: String(Math.max(1, page - 1)) })}
        nextHref={buildHref(pathname, searchParams, { page: String(Math.min(totalPages, page + 1)) })} />
    </div>
  );
}
