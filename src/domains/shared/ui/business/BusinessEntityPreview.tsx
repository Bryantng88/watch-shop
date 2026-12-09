"use client";

import { MediaProcessingIcon } from "@/domains/shared/ui/icons/MediaIcons";

import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { AdminLinkAction } from "@/domains/shared/ui/admin-design-contract/AdminLinkAction";
import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    AlertTriangle,
    CircleDollarSign,
    ExternalLink,
    FileText,
    ImageIcon,
    Loader2,
    Pencil,
    Save,
    Send,
    X,
    ZoomIn,
    Wrench,
} from "lucide-react";
import { technicalIssuePreviewMachineInput } from "@/domains/service/shared/technical-issue-preview-machine";
import { uiFeedbackMessage } from "@/domains/shared/feedback/read-ui-response";
import type {
    BusinessEntityPreview,
    BusinessEntityPreviewAction,
    BusinessEntityType,
} from "@/domains/shared/business/business-entity.types";
import { businessEntityTargetType } from "@/domains/shared/business/business-entity.types";
import {
    correctDoneTechnicalIssueCostAction,
    updateTechnicalIssuePreviewAction,
} from "@/domains/shared/business/business-entity-preview.actions";
import { ActivityViewModelFeed } from "@/domains/task/ui/task-work/activity/ActivityFeed";
import { markTaskItemMentionsReadAction } from "@/domains/task/actions/task.actions";
import type { TaskItemActivityViewModel } from "@/domains/task/server/activity";
import { resolveMediaPreviewSrc } from "@/lib/media-profile";
import { WatchServiceIntakeModal } from "@/domains/service/ui/quick-service";
import { WatchPreviewWork } from "./WatchPreviewWork";
import { WatchPreviewIdentity } from "./WatchPreviewIdentity";
import { WatchPreviewGallery } from "./WatchPreviewGallery";
import { WatchMediaReview } from "./WatchMediaReview";
import { ADMIN_UI, ADMIN_DOMAIN_TONE, AdminUserAvatar, AdminViewTabs } from "@/domains/shared/ui/admin-design-contract";

async function loadBusinessEntityPreview(type: BusinessEntityType, id: string, signal: AbortSignal, activityOnly = false) {
    const query = new URLSearchParams({ type, id, activityMode: "DISCUSSION" });
    if (type === "WATCH") query.set(activityOnly ? "activityOnly" : "deferActivity", "1");
    const response = await fetch(`/api/admin/business-entity-preview?${query.toString()}`, {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal,
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(result?.error || "Không thể tải xem nhanh.");
    return (activityOnly ? { activity: result?.activity } : result?.preview ?? null) as BusinessEntityPreview | null;
}

function money(value?: number | null) {
    if (value == null) return "-";
    return `${new Intl.NumberFormat("vi-VN").format(Math.round(value))}đ`;
}

function reviewLabel(status?: string | null) {
    const labels: Record<string, string> = {
        DRAFT: "Bản nháp",
        SUBMITTED: "Chờ duyệt",
        APPROVED: "Đã duyệt",
        REJECTED: "Bị trả về",
    };
    return labels[String(status ?? "DRAFT")] ?? String(status ?? "-");
}

function serviceLabel(stage: string, ready: boolean) {
    if (stage === "NOT_ASSESSED") return "Chưa có service";
    if (stage === "NOT_REQUIRED") return "Không cần service";
    if (stage === "DONE") return "Đã hoàn tất service";
    return ready ? "Sẵn sàng" : stage;
}

function WatchDecisionPanel({
    preview,
    reviewContext = "WATCH",
    onDecisionChanged,
}: {
    preview: BusinessEntityPreview;
    reviewContext?: "WATCH" | "MEDIA" | "SERVICE" | "PRICING" | "CONTENT";
    onDecisionChanged?: () => void;
}) {
    const snapshot = preview.watchDecision;
    const [serviceIntakeOpen, setServiceIntakeOpen] = useState(false);
    if (!snapshot) return null;
    const rows = [
        {
            key: "service",
            icon: Wrench,
            label: "Kỹ thuật",
            value: snapshot.service.requestStatus || serviceLabel(snapshot.service.stage, snapshot.service.ready),
            detail: snapshot.service.openIssueCount ? `${snapshot.service.openIssueCount} vấn đề đang mở` : snapshot.service.requestRef,
            ready: snapshot.service.ready,
            neutral: snapshot.service.stage === "NOT_ASSESSED",
        },
        {
            key: "pricing",
            icon: CircleDollarSign,
            label: "Giá bán",
            value: money(snapshot.pricing.salePrice),
            detail: snapshot.pricing.canDiscount
                ? `Có thể giảm tối đa ${money(snapshot.pricing.maxDiscountAmount)}`
                : snapshot.pricing.ready ? `Biên lợi nhuận ${snapshot.pricing.marginPercent?.toFixed(1) ?? "-"}%` : "Chưa đủ dữ liệu giá",
            ready: snapshot.pricing.ready,
            neutral: false,
        },
        {
            key: "media",
            icon: MediaProcessingIcon,
            label: "Media",
            value: `${snapshot.media.galleryCount} ảnh · ${snapshot.media.hasCover ? "Có cover" : "Thiếu cover"}`,
            detail: reviewLabel(snapshot.media.reviewStatus),
            ready: snapshot.media.ready,
            neutral: false,
        },
        {
            key: "content",
            icon: FileText,
            label: "Nội dung",
            value: snapshot.content.hasContent ? reviewLabel(snapshot.content.reviewStatus) : "Chưa có nội dung",
            detail: null,
            ready: snapshot.content.ready,
            neutral: false,
        },
    ];
    const editHref = `/admin/watches/${snapshot.productId}`;
    const mediaHref = `${editHref}/edit?mode=media&focus=image&entryPoint=WATCH_QUICK_REVIEW`;
    const contentHref = `${editHref}/edit?mode=media&focus=content&entryPoint=WATCH_QUICK_REVIEW`;
    const serviceActive = Boolean(snapshot.service.requestStatus) || ["PENDING", "IN_SERVICE"].includes(snapshot.service.stage);

    return (
        <section className="space-y-3 border-t border-slate-100 pt-4">
            <div className="flex items-start justify-between gap-4">
                <div>
                    <div className={ADMIN_UI.sectionTitle}>Tình trạng hiện tại</div>
                    <div className={ADMIN_UI.sectionDescription}>
                        {snapshot.decision.blockers.length
                            ? `${snapshot.decision.blockers.length} hạng mục cần chú ý`
                            : "Các hạng mục hiện đã sẵn sàng."}
                    </div>
                </div>
                <div className="shrink-0 text-right">
                    <div className={ADMIN_UI.rowTitle}>{snapshot.progress}%</div>
                    <div className={ADMIN_UI.metadata}>sẵn sàng</div>
                </div>
            </div>
            <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                {rows.map((row) => {
                    const Icon = row.icon;
                    return (
                        <div key={row.key} className="flex min-w-0 gap-2.5">
                            <div className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center ${row.key === "service" ? ADMIN_DOMAIN_TONE.TECHNICAL.soft : row.key === "pricing" ? ADMIN_DOMAIN_TONE.SALES.soft : ADMIN_DOMAIN_TONE.MEDIA.soft}`}>
                                <Icon className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                                    {row.label}
                                    {row.neutral || row.ready ? null : <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />}
                                </div>
                                <div className={`mt-0.5 break-words ${ADMIN_UI.rowTitle} tabular-nums`}>{row.value}</div>
                                {row.detail ? <div className={`mt-0.5 break-words ${ADMIN_UI.metadata}`}>{row.detail}</div> : null}
                            </div>
                        </div>
                    );
                })}
            </div>
            {snapshot.decision.warnings.length ? (
                <div className="flex items-start gap-2 text-xs leading-5 text-amber-700">
                    {snapshot.decision.warnings[0]}
                </div>
            ) : null}
            <div className="pt-1">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap justify-start gap-2">
                        {reviewContext !== "SERVICE" ? (
                            <>
                            {serviceActive && snapshot.service.requestId ? (
                                <AdminLinkAction variant="quiet" density="compact"
                                    href={`/admin/services/${snapshot.service.requestId}`}
                                    className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                                >
                                    <Wrench className="h-3.5 w-3.5" /> Mở service
                                </AdminLinkAction>
                            ) : <AdminButton variant="quiet" density="compact"
                                type="button"
                                onClick={() => setServiceIntakeOpen(true)}
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                            >
                                <Wrench className="h-3.5 w-3.5" />
                                Đưa vào service
                            </AdminButton>}
                            </>
                        ) : null}
                        {reviewContext !== "PRICING" ? (
                            <AdminLinkAction variant="quiet" density="compact" href={editHref} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">
                                <CircleDollarSign className="h-3.5 w-3.5" /> Điều chỉnh giá
                            </AdminLinkAction>
                        ) : null}
                        {reviewContext !== "MEDIA" && !preview.mediaReview ? (
                            <AdminLinkAction variant="quiet" density="compact" href={mediaHref} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">
                                <MediaProcessingIcon className="h-3.5 w-3.5" /> Xử lý media
                            </AdminLinkAction>
                        ) : null}
                        {reviewContext !== "CONTENT" ? (
                            <AdminLinkAction variant="quiet" density="compact" href={contentHref} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">
                                <FileText className="h-3.5 w-3.5" /> Xử lý content
                            </AdminLinkAction>
                        ) : null}
                    </div>
                </div>
            </div>
            <WatchServiceIntakeModal
                open={serviceIntakeOpen}
                productId={snapshot.productId}
                watchLabel={preview.title || preview.refNo || snapshot.productId}
                onClose={() => setServiceIntakeOpen(false)}
                onCompleted={() => onDecisionChanged?.()}
            />
        </section>
    );
}

function PreviewUserAvatar({
    label,
    avatarUrl,
    size = "md",
}: {
    label: string;
    avatarUrl?: string | null;
    size?: "sm" | "md" | "lg";
}) {
    const resolvedAvatarUrl = resolveMediaPreviewSrc(avatarUrl);
    const [imageFailed, setImageFailed] = useState(false);

    useEffect(() => {
        setImageFailed(false);
    }, [resolvedAvatarUrl]);

    const sizeClass = size === "sm"
        ? "h-5 w-5 text-[9px]"
        : size === "lg"
            ? "h-9 w-9 text-xs"
            : "h-7 w-7 text-xs";

    return (
        <span
            title={label}
            className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-violet-100 font-bold text-violet-700 ring-1 ring-white ${sizeClass}`}
        >
            {resolvedAvatarUrl && !imageFailed ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                    src={resolvedAvatarUrl}
                    alt={label}
                    className="h-full w-full object-cover"
                    onError={() => setImageFailed(true)}
                />
            ) : (
                label.trim().slice(0, 1).toUpperCase() || "?"
            )}
        </span>
    );
}

const TECHNICAL_AREAS = [
    ["GENERAL", "Tổng quát"],
    ["MOVEMENT", "Máy"],
    ["CASE", "Vỏ"],
    ["CRYSTAL", "Kính"],
    ["BRACELET", "Dây / bracelet"],
    ["CROWN", "Núm"],
    ["HANDS_MARKERS", "Kim cọc"],
] as const;

export function TechnicalIssueEditPanel({ preview, onSaved, embedded=false,onBusyChange,onDirtyChange }: { preview: BusinessEntityPreview;onSaved?:()=>void;embedded?:boolean;onBusyChange?:(busy:boolean)=>void;onDirtyChange?:(dirty:boolean)=>void }) {
    const router = useRouter();
    const edit = preview.edit;
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [values, setValues] = useState(edit?.values);

    useEffect(() => {
        setValues(edit?.values);
        setEditing(false);
        setError(null);
    }, [edit, preview.id]);

    useEffect(()=>{onBusyChange?.(saving);},[saving,onBusyChange]);
    useEffect(()=>{onDirtyChange?.(editing && JSON.stringify(values)!==JSON.stringify(preview.edit?.values));},[editing,values,preview.edit?.values,onDirtyChange]);
    useEffect(()=>()=>{onBusyChange?.(false);onDirtyChange?.(false);},[onBusyChange,onDirtyChange]);
    if (!edit || !values) return null;
    const inputClass = "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100";

    async function save() {
        const currentValues = values;
        if (!currentValues) return;
        if (!currentValues.summary.trim()) {
            setError("Vui lòng nhập nội dung TI.");
            return;
        }
        const machineInput = technicalIssuePreviewMachineInput(currentValues.machine);
        if (machineInput.error) { setError(machineInput.error); return; }
        setSaving(true);
        setError(null);
        try {
            const result = await updateTechnicalIssuePreviewAction({
                id: preview.id,
                ...currentValues,
            });
            if (!result.ok) { setError(result.message); return; }
            setEditing(false);
            router.refresh();onSaved?.();
        } catch (saveError) {
            setError(uiFeedbackMessage(saveError, "Chưa lưu được TI. Vui lòng thử lại."));
        } finally {
            setSaving(false);
        }
    }

    return (
        <section className={embedded?"space-y-4":"rounded-xl border border-slate-200 bg-white p-4"}>
            <div className="flex items-center justify-between gap-3">
                <div>
                    <div className="text-sm font-semibold text-slate-950">Thông tin Technical Issue</div>
                    <div className="mt-0.5 text-xs text-slate-500">Có thể chỉnh sửa khi TI chưa Done.</div>
                </div>
                <AdminButton variant="secondary" density="compact" type="button" onClick={() => setEditing((current) => !current)} disabled={saving} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 text-sm font-semibold text-blue-700 hover:bg-blue-50">
                    <Pencil className="h-4 w-4" />
                    {editing ? "Đóng chỉnh sửa" : "Chỉnh sửa"}
                </AdminButton>
            </div>
            {editing ? (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <label className="sm:col-span-2">
                        <span className="mb-1 block text-xs font-semibold text-slate-600">Nội dung TI</span>
                        <input className={inputClass} value={values.summary} onChange={(event) => setValues({ ...values, summary: event.target.value })} />
                    </label>
                    <label>
                        <span className="mb-1 block text-xs font-semibold text-slate-600">Khu vực kỹ thuật</span>
                        <select
                            className={inputClass}
                            value={values.area}
                            onChange={(event) => {
                                const area = event.target.value;
                                setValues({
                                    ...values,
                                    area,
                                    machine: {
                                        ...values.machine,
                                        enabled: area === "MOVEMENT",
                                    },
                                });
                            }}
                        >
                            {TECHNICAL_AREAS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                    </label>
                    <label>
                        <span className="mb-1 block text-xs font-semibold text-slate-600">Hình thức xử lý</span>
                        <select className={inputClass} value={values.actionMode} onChange={(event) => setValues({ ...values, actionMode: event.target.value, vendorId: event.target.value === "VENDOR" ? values.vendorId : "" })}>
                            <option value="INTERNAL">Nội bộ</option>
                            <option value="VENDOR">Vendor</option>
                        </select>
                    </label>
                    {values.actionMode === "VENDOR" ? (
                        <label>
                            <span className="mb-1 block text-xs font-semibold text-slate-600">Vendor</span>
                            <select className={inputClass} value={values.vendorId} onChange={(event) => setValues({ ...values, vendorId: event.target.value })}>
                                <option value="">Chọn vendor</option>
                                {edit.vendorOptions.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}
                            </select>
                        </label>
                    ) : null}
                    <label>
                        <span className="mb-1 block text-xs font-semibold text-slate-600">Chi phí dự kiến</span>
                        <input type="number" min={0} step={1000} className={inputClass} value={values.estimatedCost} onChange={(event) => setValues({ ...values, estimatedCost: event.target.value })} />
                    </label>
                    <label>
                        <span className="mb-1 block text-xs font-semibold text-slate-600">Số ngày dự kiến</span>
                        <input type="number" min={1} max={365} step={1} className={inputClass} value={values.expectedWorkingDays} onChange={(event) => setValues({ ...values, expectedWorkingDays: event.target.value })} />
                    </label>
                    <label className="sm:col-span-2">
                        <span className="mb-1 block text-xs font-semibold text-slate-600">Ghi chú kỹ thuật</span>
                        <textarea rows={3} className={`${inputClass} h-auto py-2`} value={values.note} onChange={(event) => setValues({ ...values, note: event.target.value })} />
                    </label>
                    {values.machine.enabled ? (
                        <div className="sm:col-span-2 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                    <div className="text-sm font-semibold text-slate-900">Thông số máy</div>
                                    <div className="mt-0.5 text-xs text-slate-500">
                                        Mã máy đồng bộ trực tiếp với Watch. Có thể để trống nếu chỉ cập nhật TI, chưa nhập thông số máy.
                                    </div>
                                </div>
                                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                                    {values.machine.mechanical ? "Máy cơ" : "Máy pin"}
                                </span>
                            </div>
                            <label className="mt-3 block">
                                <span className="mb-1 block text-xs font-semibold text-slate-600">Mã máy</span>
                                <input
                                    className={inputClass}
                                    value={values.machine.movementCalibre}
                                    placeholder="NH35A, 7S26, ETA 2824-2..."
                                    onChange={(event) => setValues({
                                        ...values,
                                        machine: {
                                            ...values.machine,
                                            movementCalibre: event.target.value,
                                        },
                                    })}
                                />
                            </label>
                            {values.machine.mechanical ? (
                                <div className="mt-4 grid gap-3 lg:grid-cols-2">
                                    {([
                                        ["before", "Trước xử lý"],
                                        ["after", "Sau xử lý"],
                                    ] as const).map(([phase, label]) => (
                                        <div key={phase} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                                            <div className="mb-3 text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
                                                {label}
                                            </div>
                                            <div className="grid gap-2 sm:grid-cols-3">
                                                {([
                                                    ["rate", "Sai số", "s/day", "1"],
                                                    ["amplitude", "Biên độ", "°", "1"],
                                                    ["beatError", "Lệch nhịp", "ms", "0.1"],
                                                ] as const).map(([field, fieldLabel, unit, step]) => (
                                                    <label key={field}>
                                                        <span className="mb-1 block text-[11px] font-semibold text-slate-600">
                                                            {fieldLabel}
                                                        </span>
                                                        <div className="relative">
                                                            <input
                                                                type="number"
                                                                step={step}
                                                                className={`${inputClass} pr-14`}
                                                                value={values.machine[phase][field]}
                                                                onChange={(event) => setValues({
                                                                    ...values,
                                                                    machine: {
                                                                        ...values.machine,
                                                                        [phase]: {
                                                                            ...values.machine[phase],
                                                                            [field]: event.target.value,
                                                                        },
                                                                    },
                                                                })}
                                                            />
                                                            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-medium text-slate-400">
                                                                {unit}
                                                            </span>
                                                        </div>
                                                    </label>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : null}
                        </div>
                    ) : null}
                    {error ? <div className="sm:col-span-2 text-sm font-medium text-rose-600">{error}</div> : null}
                    <div className="flex justify-end sm:col-span-2">
                        <AdminButton variant="primary" type="button" disabled={saving} onClick={() => void save()} className="inline-flex h-10 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white disabled:bg-slate-300">
                            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                            Lưu thay đổi
                        </AdminButton>
                    </div>
                </div>
            ) : null}
        </section>
    );
}

export function DoneTechnicalIssueCostPanel({
    preview,
    onSaved,
}: {
    preview: BusinessEntityPreview;
    onSaved?: () => void;
}) {
    const correction = preview.costCorrection;
    const [actualCost, setActualCost] = useState(correction?.actualCost ?? "");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        setActualCost(correction?.actualCost ?? "");
        setError(null);
    }, [correction?.actualCost, preview.id]);

    if (!correction) return null;

    async function save() {
        if (actualCost.trim() === "" || Number(actualCost) < 0) {
            setError("Vui lòng nhập chi phí thực tế hợp lệ.");
            return;
        }
        setSaving(true);
        setError(null);
        try {
            await correctDoneTechnicalIssueCostAction({ id: preview.id, actualCost });
            onSaved?.();
        } catch (saveError) {
            setError(saveError instanceof Error ? saveError.message : "Không thể bổ sung chi phí.");
        } finally {
            setSaving(false);
        }
    }

    return (
        <section className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
            <div className="text-sm font-semibold text-slate-950">
                {correction.missing ? "TI Done chưa có chi phí" : "Điều chỉnh chi phí thực tế"}
            </div>
            <div className="mt-1 text-xs text-slate-600">Chỉ cập nhật chi phí; nội dung và kết quả TI vẫn được khóa.</div>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input type="number" min={0} step={1000} value={actualCost} onChange={(event) => setActualCost(event.target.value)} className="h-10 flex-1 rounded-xl border border-amber-200 bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-amber-100" placeholder="Chi phí thực tế" />
                <AdminButton variant="primary" type="button" disabled={saving || actualCost.trim() === ""} onClick={() => void save()} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 text-sm font-semibold text-white disabled:opacity-50">
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Lưu chi phí
                </AdminButton>
            </div>
            {error ? <div className="mt-2 text-xs font-medium text-rose-700">{error}</div> : null}
        </section>
    );
}

export function BusinessEntityActivityPanel({
    preview,
    onActivityChanged,
}: {
    preview: BusinessEntityPreview;
    onActivityChanged?: (reason?: "COMMENT" | "READ") => void;
}) {
    const router = useRouter();
    const [body, setBody] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [commentError, setCommentError] = useState<string | null>(null);
    const [mentionedUserIds, setMentionedUserIds] = useState<string[]>([]);
    const [activityTab, setActivityTab] = useState<"DISCUSSION" | "HISTORY">("DISCUSSION");
    const [historyItems, setHistoryItems] = useState<TaskItemActivityViewModel[]>([]);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [historyError, setHistoryError] = useState<string | null>(null);
    const [historyPage, setHistoryPage] = useState(1);
    const [historyTotalPages, setHistoryTotalPages] = useState(1);
    const markedReadKeyRef = useRef<string | null>(null);
    const activity = preview.activity;
    const activityTargetType = businessEntityTargetType(preview.type);
    useEffect(() => {
        setActivityTab("DISCUSSION");
        setHistoryItems([]);
        setHistoryError(null);
        setHistoryPage(1);
        setHistoryTotalPages(1);
    }, [preview.id, preview.type]);
    useEffect(() => {
        if (!activity?.viewerUserId) return;
        const readKey = `${activity.taskItemId}:${preview.type}:${preview.id}`;
        if (markedReadKeyRef.current === readKey) return;
        markedReadKeyRef.current = readKey;
        void markTaskItemMentionsReadAction({
            taskItemId: activity.taskItemId,
            targetType: activityTargetType,
            targetId: preview.id,
        }).then((result) => {
            if (result.updated) {
                onActivityChanged?.("READ");
                router.refresh();
            }
        });
    }, [activity?.taskItemId, activity?.viewerUserId, activityTargetType, onActivityChanged, preview.id, preview.type, router]);
    if (!activity) return null;
    const activityTaskItemId = activity.taskItemId;
    const mentionQuery = body.match(/(?:^|\s)@([^@\s]*)$/)?.[1]?.toLocaleLowerCase("vi") ?? null;
    const mentionMatches = mentionQuery === null ? [] : (activity.mentionableUsers ?? [])
        .filter((user) => !mentionedUserIds.includes(user.id) && user.label.toLocaleLowerCase("vi").includes(mentionQuery))
        .slice(0, 6);
    const viewer = activity.mentionableUsers?.find(
        (user) => user.id === activity.viewerUserId,
    );
    const viewerAvatarUrl = resolveMediaPreviewSrc(viewer?.avatarUrl);
    function addMention(user: { id: string; label: string }) {
        setBody((current) => current.replace(/(?:^|\s)@([^@\s]*)$/, (match) => `${match.startsWith(" ") ? " " : ""}@${user.label} `));
        setMentionedUserIds((current) => [...current, user.id]);
    }

    function updateBody(nextBody: string) {
        setBody(nextBody);
        setMentionedUserIds((current) => current.filter((userId) => {
            const user = activity?.mentionableUsers?.find((candidate) => candidate.id === userId);
            return Boolean(user?.label) && nextBody.includes(`@${user?.label}`);
        }));
    }

    async function loadHistory(page = 1) {
        setActivityTab("HISTORY");
        setHistoryLoading(true);
        setHistoryError(null);
        try {
            const query = new URLSearchParams({
                type: activityTargetType,
                id: preview.id,
                page: String(page),
            });
            const response = await fetch(
                `/api/admin/business-entity-preview/activity?${query.toString()}`,
                { headers: { Accept: "application/json" }, cache: "no-store" },
            );
            const result = await response.json().catch(() => null);
            if (!response.ok) {
                throw new Error(result?.error || "Không thể tải lịch sử activity.");
            }
            setHistoryItems(Array.isArray(result?.items) ? result.items : []);
            setHistoryPage(Number(result?.pagination?.page ?? page));
            setHistoryTotalPages(Number(result?.pagination?.totalPages ?? 1));
        } catch (error) {
            setHistoryError(
                error instanceof Error ? error.message : "Không thể tải lịch sử activity.",
            );
        } finally {
            setHistoryLoading(false);
        }
    }

    async function submitComment() {
        const text = body.trim();
        if (!text || submitting) return;
        setSubmitting(true);
        setCommentError(null);
        try {
            const response = await fetch("/api/admin/business-entity-preview", {
                method: "POST",
                headers: { "Content-Type": "application/json", Accept: "application/json" },
                body: JSON.stringify({
                    taskItemId: activityTaskItemId,
                    targetType: activityTargetType,
                    targetId: preview.id,
                    body: text,
                    mentionedUserIds,
                }),
            });
            const result = await response.json().catch(() => null);
            if (!response.ok) throw new Error(result?.error || "Không thể gửi trao đổi.");
            setBody("");
            setMentionedUserIds([]);
            onActivityChanged?.("COMMENT");
        } catch (error) {
            setCommentError(error instanceof Error ? error.message : "Không thể gửi trao đổi.");
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <section className="border-t border-slate-100 pt-4">
            <div>
                <div className="text-sm font-semibold text-slate-950">Trao đổi nghiệp vụ</div>
                <div className="mt-0.5 text-xs text-slate-500">Ưu tiên comment, reply và mention trong đúng ngữ cảnh.</div>
            </div>
            <AdminViewTabs label="Hoạt động" className="mt-2" items={[{value:"DISCUSSION",label:"Trao đổi",count:activity.items.length},{value:"HISTORY",label:"Lịch sử"}]} value={activityTab} onValueChange={value => { if(value === "HISTORY") void loadHistory(historyPage); else setActivityTab(value); }} />
            {activity.discussionEnabled && activityTab === "DISCUSSION" ? (
                <div className="mt-3">
                    <div className="flex items-start gap-2.5">
                        <AdminUserAvatar user={{ name: viewer?.label || null, avatarUrl: viewerAvatarUrl }} />
                        <textarea
                            value={body}
                            onChange={(event) => updateBody(event.target.value)}
                            rows={2}
                            disabled={submitting}
                            placeholder="Thêm trao đổi về nghiệp vụ này..."
                            className="min-h-[68px] min-w-0 flex-1 resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                        />
                    </div>
                    {mentionMatches.length ? (
                        <div className="ml-11 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                            {mentionMatches.map((user) => (
                                <AdminButton variant="contextual" key={user.id} type="button" onClick={() => addMention(user)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-violet-50">
                                    <PreviewUserAvatar label={user.label} avatarUrl={user.avatarUrl} />
                                    <span className="font-medium text-slate-800">{user.label}</span>
                                </AdminButton>
                            ))}
                        </div>
                    ) : null}
                    {mentionedUserIds.length ? (
                        <div className="ml-11 mt-2 flex flex-wrap gap-1.5">
                            {mentionedUserIds.map((userId) => {
                                const user = activity.mentionableUsers?.find((candidate) => candidate.id === userId);
                                if (!user) return null;
                                return <AdminButton variant="contextual" density="compact" key={user.id} type="button" onClick={() => setMentionedUserIds((current) => current.filter((id) => id !== user.id))} className="inline-flex items-center gap-1.5 rounded-full bg-violet-100 py-1 pl-1 pr-2 text-xs font-semibold text-violet-700"><PreviewUserAvatar label={user.label} avatarUrl={user.avatarUrl} size="sm" />{user.label}<X className="h-3 w-3" /></AdminButton>;
                            })}
                        </div>
                    ) : null}
                    <div className="mt-2 flex items-center justify-between gap-3">
                        <div className="text-xs font-medium text-slate-400">{commentError ? <span className="text-rose-600">{commentError}</span> : "Gõ @ để giao việc hoặc nhắc đúng người."}</div>
                        <AdminButton variant="primary" density="compact"
                            type="button"
                            disabled={!body.trim() || submitting}
                            onClick={() => void submitComment()}
                            className="inline-flex h-9 items-center gap-2 rounded-xl bg-slate-950 px-3 text-sm font-semibold text-white disabled:bg-slate-300"
                        >
                            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                            Gửi
                        </AdminButton>
                    </div>
                </div>
            ) : null}
            <div className="mt-3 [&>div]:!space-y-3 [&_article]:rounded-none [&_article]:border-0 [&_article]:border-b [&_article]:border-slate-100 [&_article]:shadow-none">
                {historyLoading ? (
                    <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Đang tải lịch sử...
                    </div>
                ) : historyError ? (
                    <div className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{historyError}</div>
                ) : (activityTab === "DISCUSSION" ? activity.items : historyItems).length === 0 ? <p className="py-3 text-xs text-slate-500">Chưa có hoạt động nào.</p> : (
                <ActivityViewModelFeed
                    items={activityTab === "DISCUSSION" ? activity.items : historyItems}
                    mentionUsers={(activity.mentionableUsers ?? []).map((user) => ({
                        id: user.id,
                        name: user.label,
                    }))}
                    businessBindings={[]}
                    queueItems={[]}
                    mode="ALL"
                    discussionEnabled={activity.discussionEnabled}
                    viewerUserId={activity.viewerUserId}
                    onMarkMentionsRead={async () => {
                        await markTaskItemMentionsReadAction({
                            taskItemId: activity.taskItemId,
                            targetType: preview.type,
                            targetId: preview.id,
                        });
                        onActivityChanged?.("READ");
                        router.refresh();
                    }}
                    onActivityChanged={() => onActivityChanged?.("COMMENT")}
                />
                )}
                {activityTab === "HISTORY" && !historyLoading && historyTotalPages > 1 ? (
                    <div className="flex items-center justify-end gap-2 pt-2">
                        <AdminButton variant="secondary" density="compact" type="button" disabled={historyPage <= 1} onClick={() => void loadHistory(historyPage - 1)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs disabled:opacity-40">Trước</AdminButton>
                        <span className="text-xs text-slate-500">{historyPage}/{historyTotalPages}</span>
                        <AdminButton variant="secondary" density="compact" type="button" disabled={historyPage >= historyTotalPages} onClick={() => void loadHistory(historyPage + 1)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs disabled:opacity-40">Sau</AdminButton>
                    </div>
                ) : null}
            </div>
        </section>
    );
}

function typeLabel(type: BusinessEntityType) {
    if (type === "WATCH") return "Đồng hồ";
    if (type === "ORDER") return "Đơn hàng";
    if (type === "SHIPMENT") return "Vận đơn";
    if (type === "SERVICE") return "Service";
    if (type === "TECHNICAL_ISSUE") return "Technical Issue";
    if (type === "PAYMENT") return "Payment";
    if (type === "ACQUISITION") return "Phiếu nhập";
    return type;
}

export function BusinessEntityMiniCard({
    preview,
    onPreview,
}: {
    preview: BusinessEntityPreview;
    onPreview?: (preview: BusinessEntityPreview) => void;
}) {
    return (
        <div className="group/link rounded-2xl border border-slate-100 bg-slate-50/70 px-3 py-2 transition hover:border-slate-200 hover:bg-white">
            <div className="flex items-center justify-between gap-2">
                <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                    {typeLabel(preview.type)}
                </div>

                <AdminButton variant="secondary"
                    type="button"
                    onClick={(event) => {
                        event.stopPropagation();
                        onPreview?.(preview);
                    }}
                    className="rounded-full p-1 text-slate-300 hover:bg-blue-50 hover:text-blue-600"
                    aria-label="Xem nhanh"
                >
                    <ExternalLink className="h-3 w-3" />
                </AdminButton>
            </div>

            <div className="mt-0.5 line-clamp-1 text-xs font-semibold text-slate-800">
                {preview.title}
            </div>

            {preview.subtitle ? (
                <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                    {preview.subtitle}
                </div>
            ) : null}
        </div>
    );
}

export function BusinessEntityPreviewModal({
    open,
    preview,
    loading,
    error,
    onClose,
    onActivityChanged,
    onAction,
    onProcessMedia,
    reviewContext = "WATCH",
}: {
    open: boolean;
    preview?: BusinessEntityPreview | null;
    loading?: boolean;
    error?: string | null;
    onClose: () => void;
    onActivityChanged?: (reason?: "COMMENT" | "READ") => void;
    onAction?: (action: BusinessEntityPreviewAction) => void;
    onProcessMedia?: () => void;
    reviewContext?: "WATCH" | "MEDIA" | "SERVICE" | "PRICING" | "CONTENT";
}) {
    const [imageOpen, setImageOpen] = useState(false);

    useEffect(() => {
        if (!open || !imageOpen) return;
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === "Escape") setImageOpen(false);
        };
        window.addEventListener("keydown", closeOnEscape);
        return () => window.removeEventListener("keydown", closeOnEscape);
    }, [imageOpen, open]);

    if (!open) return null;

    return (
        <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/25 p-2 sm:p-4 backdrop-blur-[1px]"
            onClick={onClose}
        >
            <div
                className={`flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-xl shadow-slate-950/10 ${
                    preview?.type === "TECHNICAL_ISSUE" ? "max-w-4xl" : "max-w-3xl"
                }`}
                onClick={(event) => event.stopPropagation()}
            >
                <div className="flex min-h-14 items-center justify-between border-b border-slate-200 px-5 py-3">
                    <div className="flex min-w-0 items-center gap-2">
                        <h2 className="text-lg font-semibold leading-7 text-slate-900">Xem nhanh <span className="font-normal text-slate-500">· {preview ? typeLabel(preview.type) : "Đang tải"}</span></h2>
                    </div>

                    <AdminButton iconOnly variant="quiet" density="compact"
                        type="button"
                        onClick={onClose}
                        aria-label="Đóng xem nhanh" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-blue-200"
                    >
                        <X className="h-5 w-5" />
                    </AdminButton>
                </div>

                <div className="overflow-y-auto px-5 py-4">
                    {loading && !preview ? (
                        <div className="flex h-40 items-center justify-center text-slate-500">
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Đang tải thông tin...
                        </div>
                    ) : error ? (
                        <div className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
                            {error}
                        </div>
                    ) : preview ? (
                        <div className="space-y-4">
                            {loading ? (
                                <div className="flex items-center gap-2 rounded-xl bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700">
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Đang cập nhật dữ liệu mới nhất…
                                </div>
                            ) : null}
                            {preview.type === "WATCH" ? <WatchPreviewIdentity preview={preview} onZoom={() => setImageOpen(true)} /> : (
                            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                              <div className="flex items-center gap-4 p-4">
                                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-50">
                                    {preview.imageUrl ? (
                                        <AdminButton variant="contextual" type="button" onClick={() => setImageOpen(true)} className="group/image relative h-full w-full cursor-zoom-in" aria-label="Phóng lớn ảnh">
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img src={preview.imageUrl} alt={preview.title} className="h-full w-full object-cover transition group-hover/image:scale-105" />
                                            <span className="absolute inset-0 grid place-items-center bg-slate-950/0 text-white opacity-0 transition group-hover/image:bg-slate-950/30 group-hover/image:opacity-100"><ZoomIn className="h-5 w-5" /></span>
                                        </AdminButton>
                                    ) : (
                                        <ImageIcon className="h-5 w-5 text-slate-400" />
                                    )}
                                </div>

                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <div className={`${ADMIN_DOMAIN_TONE.MEDIA.soft} rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide`}>
                                            {typeLabel(preview.type)}
                                        </div>
                                        {preview.status ? (
                                            <span className="inline-flex rounded-md bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600">
                                                {preview.status}
                                            </span>
                                        ) : null}
                                    </div>

                                    <div className="mt-2 line-clamp-2 text-lg font-bold leading-6 tracking-[-0.02em] text-slate-950">
                                        {preview.title}
                                    </div>

                                    {preview.subtitle ? (
                                        <div className="mt-1 text-xs text-slate-500">
                                            {preview.subtitle}
                                        </div>
                                    ) : null}

                                </div>
                              </div>

                              {preview.facts?.length ? (
                                <div className="grid grid-cols-2 border-t border-slate-200 bg-slate-50/60 sm:grid-cols-3">
                                    {preview.facts.map((fact) => (
                                        <div
                                            key={fact.label}
                                            className="min-w-0 border-b border-r border-slate-200/70 px-4 py-3 last:border-b-0"
                                        >
                                            <div className={ADMIN_UI.metadata}>{fact.label}</div>
                                            {fact.href ? (
                                                <Link
                                                    href={fact.href}
                                                    className="mt-1 flex min-w-0 items-center gap-1 text-xs font-bold text-violet-700 hover:text-violet-900 hover:underline"
                                                    title={`Mở ${fact.label}: ${fact.value ?? "-"}`}
                                                >
                                                    <span className="truncate">{fact.value ?? "-"}</span>
                                                    <ExternalLink className="h-3 w-3 shrink-0" />
                                                </Link>
                                            ) : (
                                                <div
                                                    className={`mt-1 truncate text-sm font-semibold ${String(fact.value).toUpperCase() === "URGENT" ? "text-rose-600" : "text-slate-800"}`}
                                                    title={String(fact.value ?? "-")}
                                                >
                                                    {fact.value ?? "-"}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                              ) : null}
                            </section>

                            )}

                            {preview.type === "WATCH" && (preview.mediaReview ? <WatchMediaReview key={`watch-media:${preview.id}`} watchId={preview.id} title={preview.title} media={preview.mediaReview} onSelect={onClose} onProcessMedia={onProcessMedia} /> : preview.images && <WatchPreviewGallery key={`watch-gallery:${preview.id}`} images={preview.images} title={preview.title} />)}
                            {preview.type !== "WATCH" && preview.activityLoading && <Loader2 aria-label="Đang tải trao đổi" className="h-4 w-4 animate-spin text-slate-400" />}
                            {preview.type !== "WATCH" && preview.activityError && <p role="alert" className="text-xs text-rose-600">{preview.activityError}</p>}
                            <WatchDecisionPanel preview={preview} reviewContext={reviewContext} onDecisionChanged={() => onActivityChanged?.()} />
                            <TechnicalIssueEditPanel preview={preview} />
                            <DoneTechnicalIssueCostPanel preview={preview} onSaved={() => onActivityChanged?.()} />

                            {preview.notes?.length ? (
                                <div className="space-y-3">
                                    {preview.notes.map((note) => (
                                        <section
                                            key={note.label}
                                            className={`${note.tone === "warning"
                                                ? "rounded-xl border border-amber-200 bg-amber-50 p-3"
                                                : note.tone === "info"
                                                    ? "rounded-xl border border-blue-100 bg-blue-50"
                                                    : "rounded-xl border border-slate-200 bg-white"
                                            } ${note.label.toLocaleLowerCase("vi").includes("ghi chú kỹ thuật") ? "px-3 py-2.5" : "p-3"}`}
                                        >
                                            <div className="text-xs font-bold uppercase tracking-[0.08em] text-slate-500">{note.label}</div>
                                            <div
                                                className={`mt-1 whitespace-pre-wrap text-slate-800 ${
                                                    note.label.toLocaleLowerCase("vi").includes("ghi chú kỹ thuật")
                                                        ? "line-clamp-2 text-xs leading-5"
                                                        : "text-sm leading-6"
                                                }`}
                                                title={note.body}
                                            >
                                                {note.body}
                                            </div>
                                        </section>
                                    ))}
                                </div>
                            ) : null}

                            {preview.sections?.length ? (
                                <div className="space-y-4">
                                    {preview.sections.map((section) => (
                                        <section
                                            key={section.title}
                                            className="rounded-xl border border-slate-200 bg-white p-4"
                                        >
                                            <div className="flex items-start justify-between gap-3">
                                                <div>
                                                    <div className={`text-sm font-semibold ${
                                                        section.title.toLocaleLowerCase("vi").includes("technical issue")
                                                            ? "text-blue-950"
                                                            : "text-slate-950"
                                                    }`}>
                                                        {section.title}
                                                    </div>
                                                    {section.subtitle ? (
                                                        <div className="mt-0.5 text-xs text-slate-500">
                                                            {section.subtitle}
                                                        </div>
                                                    ) : null}
                                                </div>
                                                <div className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">
                                                    {section.items.length}
                                                </div>
                                            </div>

                                            <div className="mt-3 grid gap-2.5">
                                                {section.items.map((item, index) => {
                                                    const content = (
                                                        <div className="flex items-start justify-between gap-3 py-2">
                                                            <div className="min-w-0">
                                                                <div className="line-clamp-1 text-sm font-semibold text-slate-800">
                                                                    {item.title}
                                                                </div>
                                                                {item.subtitle ? (
                                                                    <div className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                                                                        {item.subtitle}
                                                                    </div>
                                                                ) : null}
                                                                {item.facts?.length ? (
                                                                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
                                                                        {item.facts.map((fact) => (
                                                                            <span key={fact.label}>
                                                                                {fact.label}:{" "}
                                                                                <span className="font-medium text-slate-700">
                                                                                    {fact.value ?? "-"}
                                                                                </span>
                                                                            </span>
                                                                        ))}
                                                                    </div>
                                                                ) : null}
                                                            </div>
                                                            {item.status ? (
                                                                <span className="shrink-0 rounded-full bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
                                                                    {item.status}
                                                                </span>
                                                            ) : null}
                                                        </div>
                                                    );

                                                    return item.href ? (
                                                        <Link
                                                            key={`${item.id ?? section.title}:${index}`}
                                                            href={item.href}
                                                            className={`block rounded-lg border px-3 transition ${
                                                                section.title.toLocaleLowerCase("vi").includes("technical issue")
                                                                    ? item.id === preview.id
                                                                        ? "border-violet-300 bg-violet-50/50 ring-1 ring-violet-100"
                                                                        : "border-slate-200 bg-slate-50/60 hover:border-violet-200 hover:bg-violet-50/40"
                                                                    : "border-slate-200 bg-slate-50/60 hover:border-violet-200 hover:bg-violet-50/40"
                                                            }`}
                                                        >
                                                            {content}
                                                        </Link>
                                                    ) : (
                                                        <div
                                                            key={`${item.id ?? section.title}:${index}`}
                                                            className={`rounded-lg border px-3 ${
                                                                section.title.toLocaleLowerCase("vi").includes("technical issue")
                                                                    ? item.id === preview.id
                                                                        ? "border-violet-300 bg-violet-50/50 ring-1 ring-violet-100"
                                                                        : "border-slate-200 bg-slate-50/60"
                                                                    : "border-slate-200 bg-slate-50/60"
                                                            }`}
                                                        >
                                                            {content}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </section>
                                    ))}
                                </div>
                            ) : null}

                            {preview.type === "WATCH" ? <WatchPreviewWork key={`watch-work:${preview.id}`} preview={preview} onCreated={() => onActivityChanged?.()} /> : <BusinessEntityActivityPanel preview={preview} onActivityChanged={onActivityChanged} />}


                            {preview.actions?.length ? (
                                <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
                                    {preview.actions.map((action, actionIndex) => action.command ? (
                                        <AdminButton variant={actionIndex === 0 ? "primary" : "secondary"}
                                            type="button"
                                            key={`${action.label}:${action.command}`}
                                            onClick={() => onAction?.(action)}
                                            className={`${actionIndex === 0 ? "bg-slate-950 text-white hover:bg-slate-800" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"} inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-bold transition`}
                                        >
                                            {action.label}
                                        </AdminButton>
                                    ) : action.href ? (
                                        <AdminLinkAction variant="primary"
                                            key={`${action.label}:${action.href}`}
                                            href={action.href}
                                            onClick={onClose}
                                            className={`${actionIndex === 0 ? "bg-slate-950 text-white hover:bg-slate-800" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"} inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-bold transition`}
                                        >
                                            {action.label}
                                            <ExternalLink className="h-4 w-4" />
                                        </AdminLinkAction>
                                    ) : null)}
                                </div>
                            ) : null}

                            {preview.href && !preview.actions?.some((action) => action.href === preview.href) ? (
                                <AdminLinkAction variant="quiet"
                                    href={preview.href}
                                    className="inline-flex items-center gap-2 text-sm"
                                >
                                    Mở trang chi tiết
                                    <ExternalLink className="h-4 w-4" />
                                </AdminLinkAction>
                            ) : null}
                        </div>
                    ) : (
                        <div className="rounded-xl bg-slate-50 px-3 py-8 text-center text-sm text-slate-500">
                            Không có dữ liệu.
                        </div>
                    )}
                </div>
            </div>
            {imageOpen && preview?.imageUrl ? (
                <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/90 p-4 sm:p-8" onClick={(event) => { event.stopPropagation(); setImageOpen(false); }}>
                    <AdminButton iconOnly variant="secondary" type="button" onClick={() => setImageOpen(false)} className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white backdrop-blur transition hover:bg-white/20" aria-label="Đóng ảnh phóng lớn"><X className="h-6 w-6" /></AdminButton>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={preview.imageUrl} alt={preview.title} onClick={(event) => event.stopPropagation()} className="max-h-full max-w-full rounded-xl object-contain shadow-2xl" />
                </div>
            ) : null}
        </div>
    );
}

export function useBusinessEntityPreview() {
    const [open, setOpen] = useState(false);
    const [preview, setPreview] = useState<BusinessEntityPreview | null>(null);
    const [loading, startTransition] = useTransition();
    const [error, setError] = useState<string | null>(null);
    const requestVersionRef = useRef(0);
    const controller = useRef<AbortController | null>(null);
    useEffect(() => () => { requestVersionRef.current++; controller.current?.abort(); }, []);

    function load(seed: BusinessEntityPreview) {
        const version = ++requestVersionRef.current;
        controller.current?.abort();
        const abort = new AbortController();
        controller.current = abort;
        setError(null);
        startTransition(async () => {
            try {
                const live = await loadBusinessEntityPreview(seed.type, seed.id, abort.signal);
                if (version !== requestVersionRef.current || !live) return;
                const actions = [...(seed.actions ?? []), ...(live.actions ?? [])]
                    .filter((action, index, all) => all.findIndex(candidate => candidate.href === action.href && candidate.command === action.command && candidate.label === action.label) === index);
                setPreview({ ...live, href: live.href ?? seed.href, sections: live.sections?.length ? live.sections : seed.sections, actions, activityLoading: Boolean(live.activityDeferred) });
                // Discussion is independent: do not hold the metadata transition open.
                if (live.activityDeferred) void loadBusinessEntityPreview(seed.type, seed.id, abort.signal, true)
                    .then(result => {
                        if (version === requestVersionRef.current) setPreview(current => current && ({ ...current, activity: result?.activity, activityLoading: false, activityError: null }));
                    }).catch(failure => {
                        if (version === requestVersionRef.current) setPreview(current => current && ({ ...current, activityLoading: false, activityError: failure instanceof Error ? failure.message : "Không thể tải trao đổi" }));
                    });
            } catch (failure) {
                if (version === requestVersionRef.current) setError(failure instanceof Error ? failure.message : "Không thể tải xem nhanh");
            }
        });
    }
    function openPreview(seed: BusinessEntityPreview) { setOpen(true); setPreview(seed); load(seed); }
    function closePreview() { requestVersionRef.current++; controller.current?.abort(); setOpen(false); setError(null); }
    function refreshPreview() { if (preview) load(preview); }
    return { open, preview, loading, error, openPreview, refreshPreview, closePreview };
}
