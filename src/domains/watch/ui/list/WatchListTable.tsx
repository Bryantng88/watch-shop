"use client";
import {
  AdminTableFrame,
  AdminSelectionCheckbox,
} from "@/domains/shared/ui/admin-design-contract/AdminDataTable";

import type { WatchRow } from "./types";
import WatchListRow from "./WatchListRow";
import type { BusinessEntityPreview } from "@/domains/shared/business/business-entity.types";

type Props = {
  items?: WatchRow[];
  total?: number;
  selectedIds?: string[];
  canViewCost?: boolean;

  onToggleOne?: (id: string, checked: boolean) => void;
  onToggleAll?: (checked: boolean) => void;

  onView?: (row: WatchRow) => void;
  onEdit?: (row: WatchRow) => void;
  onDelete?: (row: WatchRow) => void;
  onService?: (row: WatchRow) => void;
  onMedia?: (row: WatchRow) => void;
  mediaSubmittingId?: string | null;
  onConfirmDuplicate?: (row: WatchRow) => void;
  duplicateSubmittingId?: string | null;
  onRestoreDuplicate?: (row: WatchRow) => void;
  onQuickOrder?: (row: WatchRow) => void;
  onConsign?: (row: WatchRow) => void;
  onBuyBack?: (row: WatchRow) => void;
  onRaiseCase?: (row: WatchRow) => void;
  onCreateTask?: (row: WatchRow) => void;
  onPreview?: (preview: BusinessEntityPreview) => void;
  onRepairInline?: (row: WatchRow) => void;
};

export default function WatchListTable({
  items = [],
  selectedIds = [],
  canViewCost = true,
  onToggleOne,
  onToggleAll,
  onView,
  onEdit,
  onDelete,
  onService,
  onMedia,
  mediaSubmittingId,
  onConfirmDuplicate,
  duplicateSubmittingId,
  onRestoreDuplicate,
  onQuickOrder,
  onConsign,
  onBuyBack,
  onRaiseCase,
  onCreateTask,
  onPreview,
  onRepairInline,
}: Props) {
  const safeItems = Array.isArray(items) ? items : [];
  const safeSelectedIds = Array.isArray(selectedIds) ? selectedIds : [];

  const selectedIdSet = new Set(safeSelectedIds);
  const allChecked =
    safeItems.length > 0 &&
    safeItems.every((item) => selectedIdSet.has(item.id));
  const someChecked = safeItems.some((item) => selectedIdSet.has(item.id));

  return (
    <div data-watch-product-list>
      {" "}
      <AdminTableFrame
        label="Danh sách đồng hồ"
        columns={[
          { key: "watch", label: "Đồng hồ", primary: true },
          { key: "sale", label: "Bán hàng", width: 125 },
          { key: "processing", label: "Xử lý", width: 200 },
          { key: "price", label: "Giá bán", width: 130, align: "end" },
          { key: "updated", label: "Cập nhật", width: 145 },
          { key: "activity", label: "Hoạt động gần nhất", width: 190 },
          {
            key: "actions",
            label: "Thao tác",
            width: 44,
            align: "end",
            sticky: true,
          },
        ]}
        minWidth={1200}
        rowCount={safeItems.length}
        empty="Chưa có watch nào khớp bộ lọc hiện tại."
        selectionHeader={
          <AdminSelectionCheckbox
            checked={allChecked}
            mixed={someChecked && !allChecked}
            label="Chọn toàn bộ watch ở trang hiện tại"
            onChange={(checked) => onToggleAll?.(checked)}
          />
        }
      >
        {safeItems.map((item) => (
          <WatchListRow
            key={item.id}
            product={item}
            checked={selectedIdSet.has(item.id)}
            canViewCost={canViewCost}
            onCheckedChange={(checked) => onToggleOne?.(item.id, checked)}
            onView={onView}
            onEdit={onEdit}
            onDelete={onDelete}
            onService={onService}
            onMedia={onMedia}
            mediaSubmitting={mediaSubmittingId === item.id}
            onConfirmDuplicate={onConfirmDuplicate}
            duplicateSubmitting={duplicateSubmittingId === item.id}
            onRestoreDuplicate={onRestoreDuplicate}
            onQuickOrder={onQuickOrder}
            onConsign={onConsign}
            onBuyBack={onBuyBack}
            onRaiseCase={onRaiseCase}
            onCreateTask={onCreateTask}
            onPreview={onPreview}
            onRepairInline={onRepairInline}
          />
        ))}
      </AdminTableFrame>
    </div>
  );
}
