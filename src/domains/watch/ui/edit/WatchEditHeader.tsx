"use client";

import { AdminButton, AdminDisclosureSummary } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { useState } from "react";
import { ArrowLeft, Loader2, X, ZoomIn } from "lucide-react";
import RegenerateTitleSkuButton from "@/domains/watch/ui/edit/RegenerateTitleSkuButton";
import type {
    PickedMediaItem,
    WatchFormValues,
} from "@/domains/watch/client/form/watch-form.types";
import AdminBreadcrumbs, {
    type AdminBreadcrumbItem,
} from "@/domains/shared/ui/breadcrumbs/AdminBreadcrumbs";

type SimpleOption = {
    id: string;
    name: string;
    slug?: string | null;
};

type Props = {
    compact?: boolean;
    submitVariant?: "primary" | "secondary";
    values: WatchFormValues;
    inlineImage?: PickedMediaItem | null;
    brands?: SimpleOption[];
    pending?: boolean;
    message?: string;
    breadcrumbs?: AdminBreadcrumbItem[];
    canReviewContent?: boolean;
    onSubmit: () => void;
    onBack?: () => void;
    onChange?: (patch: Partial<WatchFormValues>) => void;
    hideBack?: boolean;
    headerActions?: React.ReactNode;
    hideSubmit?: boolean;
};

function getOverallReviewStatus(values: WatchFormValues) {
    const content = String(values.contentReviewStatus ?? "DRAFT").toUpperCase();
    const image = String(values.imageReviewStatus ?? "DRAFT").toUpperCase();

    if (content === "REJECTED" || image === "REJECTED") return "Cần chỉnh";
    if (content === "SUBMITTED" || image === "SUBMITTED") return "Chờ duyệt";
    if (content === "APPROVED" && image === "APPROVED") return "Sẵn sàng";
    if (content === "APPROVED" || image === "APPROVED") return "Duyệt một phần";
    return "Draft";
}

function ReviewBadge({ label }: { label: string }) {
    const style =
        label === "Chờ duyệt"
            ? "border-amber-200 bg-amber-50 text-amber-700"
            : label === "Sẵn sàng"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : label === "Cần chỉnh"
                    ? "border-rose-200 bg-rose-50 text-rose-700"
                    : label === "Duyệt một phần"
                        ? "border-blue-200 bg-blue-50 text-blue-700"
                        : "border-slate-200 bg-slate-50 text-slate-600";

    return (
        <span
            className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${style}`}
        >
            {label}
        </span>
    );
}

function HeaderImage({
    image,
    title,
}: {
    image?: PickedMediaItem | null;
    title: string;
}) {
    const [open, setOpen] = useState(false);

    const src =
        image?.url || image?.key
            ? image?.url ||
            `/api/media/sign?key=${encodeURIComponent(image?.key ?? "")}`
            : null;

    return (
        <>
            <AdminButton variant="contextual"
                type="button"
                onClick={() => src && setOpen(true)}
                disabled={!src}
                className="group relative h-14 w-14 sm:h-20 sm:w-20 shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 disabled:cursor-default"
                title={src ? "Bấm để xem ảnh lớn" : undefined}
            >
                {src ? (
                    <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src={src}
                            alt={title}
                            className="h-full w-full object-cover transition group-hover:scale-105"
                        />
                        <span className="absolute inset-0 flex items-center justify-center bg-slate-950/0 opacity-0 transition group-hover:bg-slate-950/25 group-hover:opacity-100">
                            <ZoomIn className="h-5 w-5 text-white" />
                        </span>
                    </>
                ) : (
                    <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                        No image
                    </div>
                )}
            </AdminButton>

            {open && src ? (
                <div
                    className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
                    onClick={() => setOpen(false)}
                >
                    <AdminButton variant="quiet"
                        type="button"
                        onClick={() => setOpen(false)}
                        className="absolute right-5 top-5 rounded-full bg-white/95 p-2 text-slate-700 shadow-lg hover:bg-white"
                        aria-label="Đóng"
                    >
                        <X className="h-5 w-5" />
                    </AdminButton>

                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src={src}
                        alt={title}
                        onClick={(event) => event.stopPropagation()}
                        className="max-h-[88vh] max-w-[92vw] rounded-3xl object-contain shadow-2xl"
                    />
                </div>
            ) : null}
        </>
    );
}

export default function WatchEditHeader({
    values,
    compact = false,
    submitVariant = "primary",
    brands = [],
    pending = false,
    message = "",
    breadcrumbs,
    onSubmit,
    onBack,
    onChange,
    hideBack = false,
    headerActions,
    hideSubmit = false,
    inlineImage = null,
}: Props) {
    const brandName =
        brands.find((x) => x.id === values.basic.brandId)?.name || "-";

    const title = values.basic.title || "Untitled watch";
    const sku = values.header.sku || "-";
    const productId = values.productId || "";

    const items: AdminBreadcrumbItem[] = breadcrumbs?.length
        ? breadcrumbs
        : [{ label: "Watches", href: "/admin/watches" }, { label: title }];

    const submitAction = !hideSubmit ? (
        <AdminButton variant={submitVariant}
            type="button"
            onClick={onSubmit}
            disabled={pending}
        >
            {pending ? <><Loader2 className="h-4 w-4 animate-spin"/>Đang lưu...</> : "Lưu thay đổi"}
        </AdminButton>
    ) : null;

    return (
        <div className={compact ? "min-w-0 border-b border-slate-100 bg-white pb-4" : "rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"}>
            <div className={compact ? "flex min-w-0 flex-col gap-4" : "flex min-w-0 flex-col gap-3 lg:flex-row lg:items-start lg:justify-between"}>
                <div className="min-w-0">
                    <div className={compact ? "hidden sm:block" : undefined}><AdminBreadcrumbs items={items} /></div>

                    <div className={compact ? "flex items-start gap-3 sm:mt-3" : "mt-4 flex items-start gap-4"}>
                        <HeaderImage image={inlineImage} title={title} />

                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className={compact ? "break-words text-lg font-bold leading-snug text-slate-950 sm:text-2xl" : "truncate text-3xl font-semibold tracking-tight text-slate-950"}>
                                    {title}
                                </h1>

                                <ReviewBadge label={getOverallReviewStatus(values)} />
                            </div>

                            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 break-all text-xs text-slate-500">
                                <span>
                                    SKU: <span className="font-medium text-slate-700">{sku}</span>
                                </span>

                                <span>
                                    Brand:{" "}
                                    <span className="font-medium text-slate-700">
                                        {brandName}
                                    </span>
                                </span>
                                <span className={compact ? "hidden" : undefined}>
                                    Product ID:{" "}
                                    <span className="font-mono text-xs font-medium text-slate-700">
                                        {productId}
                                    </span>
                                </span>
                            </div>

                            <div className="hidden">
                                Sau khi bổ sung spec cần thiết, bấm{" "}
                                <span className="font-medium text-slate-800">
                                    Gen lại title & SKU
                                </span>{" "}
                                để đồng bộ theo rule hệ thống.
                            </div>
                        </div>
                    </div>

                    {message ? (
                        <div className="mt-4 rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-700 ring-1 ring-inset ring-slate-200">
                            {message}
                        </div>
                    ) : null}
                </div>

                <div className={compact ? "flex min-w-0 flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-start sm:justify-between" : "flex shrink-0 flex-wrap items-center justify-end gap-2"}>
                    <div className={compact ? "flex min-w-0 flex-wrap items-center gap-2" : "contents"}>
                    {!hideBack ? (
                    <AdminButton variant="quiet"
                        type="button"
                        onClick={onBack}
                        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Quay lại
                    </AdminButton>

                    ) : null}

                    {productId ? (
                      <details className={compact ? "relative" : "contents"} open={compact ? undefined : true}>
                        {compact && <AdminDisclosureSummary className="flex min-h-8 cursor-pointer items-center gap-1 rounded px-2 text-xs font-medium text-slate-600 hover:bg-blue-50 focus-visible:outline-blue-600">Tạo lại tên & SKU</AdminDisclosureSummary>}
                        <RegenerateTitleSkuButton
                            values={values}
                            brands={brands}
                            onDone={(res) => {
                                onChange?.({
                                    header: {
                                        ...values.header,
                                        ...(res.sku ? { sku: res.sku } : {}),
                                    },
                                    basic: {
                                        ...values.basic,
                                        title: res.title,
                                    },
                                });
                            }}
                        />
                      </details>
                    ) : null}

                    </div>
                    <div className={compact ? "flex min-w-0 flex-wrap items-center justify-end gap-2 sm:ml-auto" : "contents"}>
                    {compact && submitAction}
                    {headerActions}

                    {!compact && submitAction}
                    </div>
                </div>
            </div>
        </div>
    );
}
