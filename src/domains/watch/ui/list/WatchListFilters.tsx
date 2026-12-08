"use client";

import { AdminWorkspaceFilter } from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceFilters";
import type { WatchSaleMenuCounts } from "../../shared/watch-sale-menu-counts";
import { BusinessListFilterBar } from "@/domains/shared/ui/business-list";
import type { FilterBarField } from "@/domains/shared/ui/filter-bar";

type Option = { label: string; value: string };

type Filters = {
    q: string;
    sku: string;
    brandId: string;
    vendorId: string;
    hasContent: string;
    hasImages: string;
    saleStage: string;
    opsStage: string;
    mediaStatus: string;
    storefrontStatus: string;
    serviceStatus: string;
    saleStatus: string;
    consignmentStatus: string;
    priceStatus: string;
    pricePreset: string;
    priceMin: string;
    priceMax: string;
    sort: string;
};

const sortField: FilterBarField = {
    key: "sort",
    label: "Sắp xếp",
    type: "select",
    defaultValue: "updatedDesc",
    options: [
        { label: "Cập nhật mới nhất", value: "updatedDesc" },
        { label: "Cập nhật cũ nhất", value: "updatedAsc" },
        { label: "Tạo mới nhất", value: "createdDesc" },
        { label: "Giá tăng dần", value: "priceAsc" },
        { label: "Giá giảm dần", value: "priceDesc" },
        { label: "Tên A-Z", value: "titleAsc" },
    ],
};

const advancedFields: FilterBarField[] = [
    {
        key: "hasImages",
        label: "Gallery",
        type: "select",
        options: [
            { label: "Tất cả", value: "" },
            { label: "Có ảnh", value: "yes" },
            { label: "Chưa có ảnh", value: "no" },
        ],
    },
    {
        key: "mediaStatus",
        label: "Luồng Media",
        type: "select",
        options: [
            { label: "Tất cả", value: "" },
            { label: "Đang chụp", value: "PHOTOSHOOT" },
            { label: "Đã chụp xong · Chờ xử lý", value: "MEDIA_READY" },
            { label: "Đang xử lý media", value: "MEDIA_PROCESSING" },
            { label: "Sẵn sàng đăng", value: "READY_TO_PUBLISH" },
            { label: "Đã đăng", value: "POSTED" },
            { label: "Cần xử lý lại", value: "NEEDS_REWORK" },
            { label: "Chưa vào luồng Media", value: "NO_IMAGE" },
        ],
    },
    {
        key: "storefrontStatus",
        label: "Storefront",
        type: "select",
        options: [
            { label: "Tất cả", value: "" },
            { label: "Đang hiển thị", value: "PUBLISHED" },
            { label: "Đang ẩn", value: "HIDDEN" },
        ],
    },
    {
        key: "serviceStatus",
        label: "Service",
        type: "select",
        options: [
            { label: "Tất cả", value: "" },
            { label: "Không cần service", value: "NOT_REQUIRED" },
            { label: "Chờ service", value: "WAITING" },
            { label: "Đang service", value: "IN_SERVICE" },
            { label: "Đã xong", value: "DONE" },
            { label: "Có vấn đề", value: "ISSUE" },
        ],
    },
    {
        key: "priceStatus",
        label: "Trạng thái giá",
        type: "select",
        options: [
            { label: "Tất cả", value: "" },
            { label: "Chưa có giá", value: "MISSING" },
            { label: "Đã có giá", value: "HAS_PRICE" },
        ],
    },
    {
        key: "pricePreset",
        label: "Khoảng giá",
        type: "select",
        options: [
            { label: "Tất cả", value: "" },
            { label: "Dưới 3tr", value: "UNDER_3M" },
            { label: "Dưới 5tr", value: "UNDER_5M" },
            { label: "5tr - 10tr", value: "FIVE_TO_TEN" },
            { label: "10tr - 20tr", value: "TEN_TO_TWENTY" },
            { label: "Trên 20tr", value: "OVER_TWENTY" },
        ],
    },
    {
        key: "priceMin",
        label: "Từ giá",
        type: "text",
        placeholder: "Ví dụ 5000000",
        inputMode: "numeric",
    },
    {
        key: "priceMax",
        label: "Đến giá",
        type: "text",
        placeholder: "Ví dụ 10000000",
        inputMode: "numeric",
    },
];

export default function WatchListFilters({
    filters,
    total,
    visibleCount,
    brandOptions = [],
    vendorOptions,
    onChange,
    onApply,
    onStatusChange,
    saleCounts,
    pending = false,
    onClear,
    onClearField,
    onSaveView,
}: {
    filters: Filters;
    total?: number;
    visibleCount?: number;
    brandOptions?: Option[];
    vendorOptions: Option[];
    onChange: (patch: Partial<Filters>) => void;
    onApply: () => void;
    onStatusChange: (value: string) => void;
    saleCounts?: WatchSaleMenuCounts;
    pending?: boolean;
    onClear: () => void;
    onClearField: (key: string) => void;
    onSaveView?: () => void;
}) {
    const primaryFields: FilterBarField[] = [
        { key: "saleStatus", label: "Bán hàng", type: "select", options: [
            { label: "Tất cả", value: "" },
            { label: "Chưa bán", value: "READY" },
            { label: "Giữ hàng", value: "HOLD" },
            { label: "Đã bán", value: "SOLD" },
            { label: "Đang ký gửi", value: "CONSIGNED" },
        ] },
        { key: "consignmentStatus", label: "Ký gửi", type: "select", options: [
            { label: "Tất cả", value: "" },
            { label: "Có ký gửi", value: "ANY" },
            { label: "Nhận ký gửi", value: "IN" },
            { label: "Gửi đối tác", value: "OUT" },
            { label: "Không ký gửi", value: "NONE" },
        ] },
        {
            key: "brandId",
            label: "Thương hiệu",
            type: "select",
            options: [{ label: "Tất cả", value: "" }, ...brandOptions],
        },
        {
            key: "vendorId",
            label: "Nhà cung cấp",
            type: "select",
            options: [{ label: "Tất cả", value: "" }, ...vendorOptions],
        },
    ];

    return (
        <>
        <AdminWorkspaceFilter label="Tình trạng bán đồng hồ" value={filters.saleStatus} disabled={pending} onChange={onStatusChange}
            options={[{ value: "", label: "Tất cả", count: saleCounts?.all ?? null }, { value: "READY", label: "Chưa bán", count: saleCounts?.ready ?? null }, { value: "HOLD", label: "Giữ hàng", count: saleCounts?.hold ?? null }, { value: "SOLD", label: "Đã bán", count: saleCounts?.sold ?? null }, { value: "CONSIGNED", label: "Đang ký gửi", count: saleCounts?.consigned ?? null }]} />
        <BusinessListFilterBar variant="flat" density="compact"
            values={filters}
            total={total}
            visibleCount={visibleCount}
            search={{ key: "q", placeholder: "Tìm đồng hồ, thương hiệu, model, mã tham chiếu…" }}
            primaryFields={primaryFields}
            advancedFields={advancedFields}
            sortField={sortField}
            onChange={(patch) => onChange(patch as Partial<Filters>)}
            onApply={onApply}
            onClearField={onClearField}
            onClearAll={onClear}
            onSaveView={onSaveView}
        />
        </>
    );
}

