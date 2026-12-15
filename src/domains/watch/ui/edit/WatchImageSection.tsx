"use client";
import { CopyWatchImageToWebsite } from "@/domains/storefront/ui/CopyWatchImageToWebsite";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { notifyParentOfWorkspaceRefresh } from "@/domains/shared/ui/transitions/workspace-transition-outcome";

import { useEffect, useState, useTransition } from "react";
import { Check, ImageIcon, Sparkles, Undo2, X } from "lucide-react";
import { TaskKind } from "@prisma/client";
import MediaPickerMulti, {
    type PickedMediaItem,
} from "@/components/media/MediaPickerMulti";
import MediaBrowserDialog from "@/components/media/MediaBrowserDialog";
import { resolveMediaPreviewSrc } from "@/lib/media-profile";
import { SectionCard } from "./shared";
import SectionReviewActions from "../review/SectionReviewActions";
import { useAppDialog } from "@/domains/shared/feedback/AppDialogProvider";
import { useNotify } from "@/domains/shared/feedback/AppToastProvider";
import GuardNotice from "@/domains/shared/feedback/GuardNotice";
import { getTaskQuickCreateDataAction } from "@/domains/task/actions/task.actions";
import TaskQuickCreateModal, {
    type TaskQuickCreateContext,
    type TaskUserOption,
} from "@/domains/task/ui/quick-create/TaskQuickCreateModal";
import { TaskSignalIcon } from "@/domains/shared/ui/icons";
import { waitForOperationProjectionDeliveries } from "@/domains/coordination/ui/operation-delivery.client";
import {
    DEFAULT_COVER_IMAGE_ADJUSTMENT,
    isReusableSharpCoverKey,
    isTransparentSharpCoverKey,
    sharpLayoutFromProcessedCover,
    sharpLayoutAfterLocalEdit,
    sharpAdjustmentAfterBackgroundRemoval,
    type CoverImageAdjustment,
} from "@/domains/watch/shared/cover-image-adjustment";
import CoverImageEditorDialog from "./CoverImageEditorDialog";
import SharpMediaDialog from "@/domains/media/client/SharpMediaDialog";
type ReviewStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED";

type MediaItemWithAliases = PickedMediaItem & {
    fileKey?: string | null;
    imageUrl?: string | null;
    src?: string | null;
};

type Props = {
    sectionMode?: "combined" | "gallery" | "cover";
    poolImages: PickedMediaItem[];
    galleryImages: PickedMediaItem[];
    onPoolImagesChange: (items: PickedMediaItem[]) => void;
    onGalleryImagesChange: (items: PickedMediaItem[]) => void;
    onMediaImagesChange?: (input: { poolImages: PickedMediaItem[]; galleryImages: PickedMediaItem[] }) => void;
    error?: string | null;
    productId: string;
    watchId: string;
    imageReviewStatus?: string | null;
    imageReviewNote?: string | null;
    canReviewContent?: boolean;
    onBeforeSubmitReview?: (target: "content" | "image") => Promise<boolean>;
    onReviewStatusChange?: (next: {
        status: ReviewStatus;
        reviewNote?: string | null;
    }) => void;
    inlineImage?: PickedMediaItem | null;
    coverImage?: PickedMediaItem | null;
    onCoverImageChange?: (item: PickedMediaItem | null) => void;
    onCoverDraftPendingChange?: (pending: boolean) => void;
    watchTitle?: string | null;
    storefrontSlug?: string | null;
    contentReviewStatus?: string | null;
    productStatus?: string | null;
    saleStage?: string | null;
    serviceStage?: string | null;
    salePrice?: string | null;
    showPrice?: boolean;
    storefrontVisible?: boolean | null;
    onStorefrontSlugChange?: (slug: string) => void;
    isFormDirty?: boolean;
    openTaskCount?: number;
    hideReviewActions?: boolean;
    mediaActions?: React.ReactNode;
    galleryCompleted?: boolean;
    collapsible?: boolean;
    surface?: "card" | "flat";
    audienceSegment?: "MEN" | "WOMEN" | "UNISEX";
    entryPoint?: "WATCH_LIST_QUICK" | null;
};

function normalizeStatus(status?: string | null): ReviewStatus {
    const value = String(status ?? "DRAFT").toUpperCase();

    if (
        value === "SUBMITTED" ||
        value === "APPROVED" ||
        value === "REJECTED"
    ) {
        return value;
    }

    return "DRAFT";
}

function getMediaKey(item: PickedMediaItem) {
    const media = item as MediaItemWithAliases;

    return String(
        media.key ??
        media.fileKey ??
        ""
    ).trim();
}

export default function WatchImageSection({
    sectionMode = "combined",
    poolImages,
    galleryImages,
    onPoolImagesChange,
    onGalleryImagesChange,
    onMediaImagesChange,
    error,
    productId,
    watchId,
    inlineImage,
    coverImage,
    onCoverImageChange,
    onCoverDraftPendingChange,
    watchTitle,
    storefrontSlug,
    productStatus,
    saleStage,
    salePrice,
    showPrice = true,
    storefrontVisible,
    onStorefrontSlugChange,
    imageReviewStatus,
    imageReviewNote,
    canReviewContent = false,
    onReviewStatusChange,
    onBeforeSubmitReview,
    isFormDirty,
    openTaskCount = 0,
    hideReviewActions = false,
    mediaActions,
    galleryCompleted = false,
    collapsible = true,
    surface = "card",
    audienceSegment = "MEN",
    entryPoint = null,
}: Props) {
    const [chosenCollapsed, setChosenCollapsed] = useState(galleryCompleted);
    useEffect(() => {
        if (galleryCompleted) setChosenCollapsed(true);
    }, [galleryCompleted]);
    const showGallery = sectionMode !== "cover";
    const showCover = sectionMode !== "gallery";
    const saleStatus = String(saleStage ?? "").toUpperCase();
    const productSaleStatus = String(productStatus ?? "").toUpperCase();
    const priceMayBeShown = !["HOLD", "SOLD"].includes(saleStatus) && !["HOLD", "SOLD"].includes(productSaleStatus);
    const [quickShowPrice, setQuickShowPrice] = useState(showPrice && priceMayBeShown);
    const effectiveShowPrice = quickShowPrice && priceMayBeShown;
    const initiallyVisibleByStandardFlow =
        Boolean(getMediaKey(coverImage ?? ({} as PickedMediaItem))) &&
        Boolean(storefrontSlug?.trim()) &&
        ["AVAILABLE", "IN_SERVICE", "HOLD", "SOLD"].includes(String(productStatus ?? "").toUpperCase()) &&
        (!effectiveShowPrice || Number(salePrice ?? 0) > 0);
    const dialog = useAppDialog();
    const notify = useNotify();
    const [taskModalOpen, setTaskModalOpen] = useState(false);
    const [coverPickerOpen, setCoverPickerOpen] = useState(false);
    const [gallerySharpOpen, setGallerySharpOpen] = useState(false);
    const [coverPreviewOpen, setCoverPreviewOpen] = useState(false);
    const [coverPickerVersion, setCoverPickerVersion] = useState(0);
    const [pendingCoverKey, setPendingCoverKey] = useState<string | null>(null);
    const [coverDraftLoading, setCoverDraftLoading] = useState(showCover);
    const [coverDraftError, setCoverDraftError] = useState<string | null>(null);
    const [coverDraftRetry, setCoverDraftRetry] = useState(0);
    useEffect(() => { onCoverDraftPendingChange?.(Boolean(pendingCoverKey) || coverDraftLoading || Boolean(coverDraftError)); }, [pendingCoverKey, coverDraftLoading, coverDraftError, onCoverDraftPendingChange]);
    const [coverPending, setCoverPending] = useState(false);
    const [publishPending, setPublishPending] = useState(false);
    const [quickPublished, setQuickPublished] = useState(
        storefrontVisible === true || (storefrontVisible == null && initiallyVisibleByStandardFlow),
    );
    const [removingBackground, setRemovingBackground] = useState(false);
    const [rembgAvailable, setRembgAvailable] = useState(false);
    useEffect(() => {
        setRembgAvailable(false);
        if (!showCover || !productId) return;
        const controller = new AbortController();
        void fetch(`/api/admin/watches/${productId}/storefront-image/rembg`, {
            cache: "no-store", signal: controller.signal,
        }).then(async (response) => {
            const data = response.ok ? await response.json() : null;
            if (!controller.signal.aborted) setRembgAvailable(data?.rembg === true);
        }).catch(() => { /* unavailable capabilities leave existing tools intact */ });
        return () => controller.abort();
    }, [productId, showCover]);
    const [coverEditorOpen, setCoverEditorOpen] = useState(false);
    const [coverEditorError, setCoverEditorError] = useState<string | null>(null);
    const [processingSourceKey, setProcessingSourceKey] = useState<string | null>(null);
    const [hasProcessedCover, setHasProcessedCover] = useState(() =>
        isReusableSharpCoverKey(getMediaKey(coverImage ?? ({} as PickedMediaItem))),
    );
    const [coverAdjustment, setCoverAdjustment] = useState<CoverImageAdjustment>(DEFAULT_COVER_IMAGE_ADJUSTMENT);
    const [sharpPending, setSharpPending] = useState(false);
    const [localLayoutBaseKey, setLocalLayoutBaseKey] = useState<string | null>(null);
    const [localLayoutBaseAdjustment, setLocalLayoutBaseAdjustment] = useState<CoverImageAdjustment | null>(null);
    useEffect(() => {
        if (!showCover || !productId) { setCoverDraftLoading(false); return; }
        const controller = new AbortController();
        setCoverDraftLoading(true);
        setCoverDraftError(null);
        setPendingCoverKey(null);
        setProcessingSourceKey(null);
        setLocalLayoutBaseKey(null);
        setLocalLayoutBaseAdjustment(null);
        setCoverAdjustment(DEFAULT_COVER_IMAGE_ADJUSTMENT);
        void fetch(`/api/admin/watches/${productId}/storefront-image`, { cache: "no-store", signal: controller.signal })
            .then(async response => {
                const payload = await response.json();
                if (!response.ok) throw new Error("Chưa tải được Cover đang làm dở.");
                if (controller.signal.aborted) return;
                const draft = payload?.data?.draft;
                const key = String(draft?.storageKey ?? "").trim();
                if (key) {
                    setPendingCoverKey(key);
                    setProcessingSourceKey(String(draft?.sourceStorageKey ?? "").trim() || null);
                    // A restored rendered canvas is the geometry baseline. Do not
                    // infer old adjustments or apply its baked shadow a second time.
                    setLocalLayoutBaseKey(key);
                    setLocalLayoutBaseAdjustment({ ...DEFAULT_COVER_IMAGE_ADJUSTMENT, shadowMode: "none" });
                    setCoverAdjustment({ ...DEFAULT_COVER_IMAGE_ADJUSTMENT, shadowMode: "none" });
                    setHasProcessedCover(isReusableSharpCoverKey(key));
                }
            }).catch(() => {
                if (!controller.signal.aborted) setCoverDraftError("Chưa tải được Cover đang làm dở. Thử lại trước khi tiếp tục.");
            }).finally(() => { if (!controller.signal.aborted) setCoverDraftLoading(false); });
        return () => controller.abort();
    }, [productId, showCover, coverDraftRetry]);
    const [taskUsers, setTaskUsers] = useState<TaskUserOption[]>([]);
    const [currentUserId, setCurrentUserId] = useState<string>("");
    const [taskContext, setTaskContext] = useState<TaskQuickCreateContext | null>(null);
    const storefrontChecks = [
        { label: "Title sản phẩm", ok: Boolean(watchTitle?.trim()) },
        { label: "Cover storefront", ok: Boolean(getMediaKey(coverImage ?? ({} as PickedMediaItem))) },
        { label: "Đường dẫn storefront", ok: Boolean(storefrontSlug?.trim()) },
        { label: "Trạng thái sản phẩm", ok: ["AVAILABLE", "IN_SERVICE", "HOLD", "SOLD"].includes(String(productStatus ?? "").toUpperCase()) },
        { label: effectiveShowPrice ? "Giá bán hợp lệ" : "Giá hiển thị Liên hệ", ok: !effectiveShowPrice || Number(salePrice ?? 0) > 0 },
    ];
    const storefrontReady = storefrontChecks.every((item) => item.ok);
    const [taskPending, startTaskTransition] = useTransition();

    const currentReviewStatus = normalizeStatus(imageReviewStatus);
    const currentCoverKey = coverImage ? getMediaKey(coverImage) : "";
    const selectedCoverKey = (pendingCoverKey || currentCoverKey).trim();
    // Canva-prepared covers are valid geometry sources even without a
    // legacy derivative marker. Sharp trims their white canvas and only
    // applies zoom/alignment/rotation; it does not remove the background.
    const reusableSharpKey = localLayoutBaseKey || selectedCoverKey || null;
    const reusableSharpBaseAdjustment = localLayoutBaseAdjustment || (
        reusableSharpKey
            ? {
                ...DEFAULT_COVER_IMAGE_ADJUSTMENT,
                shadowMode: isReusableSharpCoverKey(reusableSharpKey)
                    ? DEFAULT_COVER_IMAGE_ADJUSTMENT.shadowMode
                    : "none" as const,
            }
            : null
    );
    const coverPreviewSrc = resolveMediaPreviewSrc(pendingCoverKey ?? currentCoverKey);
    const locked = !hideReviewActions && (
        currentReviewStatus === "APPROVED" ||
        (currentReviewStatus === "SUBMITTED" && !canReviewContent));

    useEffect(() => {
        if (!coverPreviewOpen) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") setCoverPreviewOpen(false);
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [coverPreviewOpen]);

    const ensureEditable = async () => {
        if (hideReviewActions) return true;
        if (currentReviewStatus !== "APPROVED") return true;

        if (!canReviewContent) {
            await dialog.alert({
                title: "Hình ảnh đã được duyệt",
                message:
                    "Chỉ admin mới có quyền mở lại để chỉnh sửa hình ảnh đã duyệt.",
                tone: "warning",
            });
            return false;
        }

        const ok = await dialog.confirm({
            title: "Mở chỉnh sửa hình ảnh?",
            message:
                "Hình ảnh đã được duyệt. Nếu chỉnh sửa lại, trạng thái sẽ chuyển về Draft và cần duyệt lại.",
            confirmText: "Mở chỉnh sửa",
            cancelText: "Hủy",
            tone: "warning",
        });

        if (!ok) return false;

        const res = await fetch(`/api/admin/watches/${productId}/image-draft`, {
            method: "POST",
        });

        const json = await res.json().catch(() => ({}));

        if (!res.ok) {
            await dialog.alert({
                title: "Không thể mở chỉnh sửa",
                message: json?.error || "Không thể chuyển hình ảnh về Draft.",
                tone: "danger",
            });
            return false;
        }

        onReviewStatusChange?.({
            status: "DRAFT",
            reviewNote: null,
        });

        notify.success({
            title: "Đã mở chỉnh sửa",
            message: "Hình ảnh đã chuyển về Draft.",
        });

        return true;
    };

    const handlePoolImagesChange = async (items: PickedMediaItem[]) => {
        if (locked) return;

        const ok = await ensureEditable();
        if (!ok) return;

        onPoolImagesChange(items);
    };

    const handleGalleryImagesChange = async (items: PickedMediaItem[]) => {
        if (locked) return;

        const ok = await ensureEditable();
        if (!ok) return;

        onGalleryImagesChange(items);
    };

    const disposePoolImages = async (
        storageKeys: string[],
        disposition: "MOVE_TO_POST" | "RETURN_TO_NAS" | "RECYCLE" | "DELETE",
    ) => {
        const editable = await ensureEditable();
        if (!editable) return [];
        const response = await fetch(`/api/admin/watches/${productId}/media-pool/dispose`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                disposition,
                storageKeys,
                commandId: crypto.randomUUID(),
            }),
        });
        const payload = await response.json().catch(() => null) as {
            error?: string;
            succeededKeys?: string[];
            failed?: number;
            postId?: string | null;
            postRefNo?: string | null;
        } | null;
        if (!response.ok) {
            throw new Error(payload?.error || "Không thể xử lý ảnh kho tạm.");
        }
        const succeededKeys = Array.isArray(payload?.succeededKeys)
            ? payload.succeededKeys
            : [];
        if (succeededKeys.length) notifyParentOfWorkspaceRefresh();
        const failed = Number(payload?.failed ?? 0);
        if (failed) {
            notify.warning({
                title: "Một số ảnh chưa được xử lý",
                message: `${succeededKeys.length} ảnh thành công, ${failed} ảnh đang được sử dụng hoặc không còn hợp lệ.`,
            });
        } else {
            notify.success({
                title: disposition === "MOVE_TO_POST"
                    ? "Đã đưa ảnh qua Post"
                    : disposition === "RETURN_TO_NAS"
                    ? "Đã trả ảnh về NAS"
                    : disposition === "RECYCLE"
                        ? "Đã đưa ảnh vào Recycle"
                        : "Đã xóa vật lý ảnh",
                message: disposition === "MOVE_TO_POST" && payload?.postRefNo
                    ? `Đã chuyển ${succeededKeys.length} ảnh vào ${payload.postRefNo}.`
                    : `Đã xử lý ${succeededKeys.length} ảnh trong kho tạm.`,
            });
        }
        return succeededKeys;
    };

    const handleCoverDraftSelect = async (storageKey: string) => {
        if (coverPending || coverDraftLoading || coverDraftError) return;
        setCoverPending(true);
        try {
            const response = await fetch(`/api/admin/watches/${productId}/storefront-image`, {
                method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ storageKey }),
            });
            const payload = await response.json();
            if (!response.ok || !payload?.data?.storageKey) throw new Error(payload?.error || "Chưa lưu được Cover nháp.");
            setPendingCoverKey(payload.data.storageKey);
            setProcessingSourceKey(null);
            setHasProcessedCover(false);
            setCoverAdjustment(DEFAULT_COVER_IMAGE_ADJUSTMENT);
            setLocalLayoutBaseKey(null);
            setLocalLayoutBaseAdjustment(null);
            setCoverPickerOpen(false);
        } catch (error) {
            notify.error({ title: "Chưa lưu được Cover nháp", message: error instanceof Error ? error.message : "Vui lòng thử lại." });
        } finally { setCoverPending(false); }
    };

    const handleCoverConfirm = async () => {
        const storageKey = pendingCoverKey?.trim();
        if (!storageKey || coverPending || coverDraftLoading || coverDraftError) return;

        setCoverPending(true);
        try {
            const res = await fetch(`/api/admin/watches/${productId}/storefront-image`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ storageKey, entryPoint }),
            });
            const json = await res.json().catch(() => null);
            if (!res.ok) {
                notify.error({
                    title: "Không thể cập nhật Cover",
                    message: json?.error || "Có lỗi khi chọn ảnh Cover.",
                });
                return;
            }
            await waitForOperationProjectionDeliveries(json?.data ?? json);
            notifyParentOfWorkspaceRefresh();
            const key = String(json?.data?.storageKey ?? storageKey).trim();
            const nextSlug = String(json?.data?.storefrontSlug ?? "").trim();
            onCoverImageChange?.({
                key,
                fileKey: key,
                url: `/api/media/sign?key=${encodeURIComponent(key)}`,
                name: key.split("/").pop() ?? key,
            });
            // Confirming a source-folder image ingests it into canonical storage and
            // deletes the old key. Keep every reusable Sharp reference on the
            // canonical key returned by the API so preview/reprocessing never reads
            // the consumed source object.
            setLocalLayoutBaseKey((current) => current === storageKey ? key : current);
            setProcessingSourceKey((current) => current === storageKey ? key : current);
            setPendingCoverKey(null);
            if (nextSlug) onStorefrontSlugChange?.(nextSlug);
            notify.success({ title: "Đã chọn ảnh Cover", message: "Cover đã được lưu và đồng bộ storefront." });
        } catch (error) {
            notify.error({
                title: "Không thể cập nhật Cover",
                message: error instanceof Error ? error.message : "Có lỗi khi xử lý ảnh Cover.",
            });
        } finally {
            setCoverPending(false);
        }
    };

    const handleQuickPublish = async (nextPublished: boolean) => {
        if (publishPending) return;

        if (nextPublished && !currentCoverKey) {
            await dialog.alert({
                title: "Chưa thể đưa lên storefront",
                message: "Cần xác nhận một ảnh Cover storefront trước khi bật hiển thị.",
                tone: "warning",
            });
            return;
        }

        const unsavedNotice = isFormDirty
            ? " Form đang có thay đổi chưa lưu; storefront sẽ dùng dữ liệu đã lưu gần nhất."
            : "";
        const confirmed = await dialog.confirm({
            title: nextPublished ? "Đưa Watch lên storefront?" : "Ẩn Watch khỏi storefront?",
            message: nextPublished
                ? `Watch sẽ hiển thị ngay với title, spec và Cover đã lưu. Giá: ${effectiveShowPrice ? "hiển thị" : "Liên hệ"}. Content và gallery có thể bổ sung sau.${unsavedNotice}`
                : `Watch sẽ được ẩn khỏi storefront. Dữ liệu title, spec, content và gallery vẫn được giữ nguyên.${unsavedNotice}`,
            confirmText: nextPublished ? "Đưa lên storefront" : "Ẩn khỏi storefront",
            cancelText: "Hủy",
        });
        if (!confirmed) return;

        setPublishPending(true);
        try {
            const res = await fetch(`/api/admin/watches/${productId}/storefront-publish`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ showPrice: effectiveShowPrice, published: nextPublished }),
            });
            const json = await res.json().catch(() => null);
            if (!res.ok) throw new Error(json?.error || "Không thể đưa Watch lên storefront.");
            notifyParentOfWorkspaceRefresh();
            setQuickPublished(nextPublished);
            notify.success({
                title: nextPublished ? "Đã đưa lên storefront" : "Đã ẩn khỏi storefront",
                message: nextPublished
                    ? (effectiveShowPrice ? "Storefront đang hiển thị giá." : "Storefront đang hiển thị Liên hệ.")
                    : "Watch không còn hiển thị trên storefront.",
            });
        } catch (error) {
            notify.error({
                title: "Chưa thể đưa lên storefront",
                message: error instanceof Error ? error.message : "Có lỗi xảy ra.",
            });
        } finally {
            setPublishPending(false);
        }
    };

    const handlePriceVisibilityChange = async (nextShowPrice: boolean) => {
        if (publishPending || !priceMayBeShown) return;
        setPublishPending(true);
        try {
            const res = await fetch(`/api/admin/watches/${productId}/storefront-publish`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ visibilityOnly: true, showPrice: nextShowPrice }),
            });
            const json = await res.json().catch(() => null);
            if (!res.ok) throw new Error(json?.error || "Không thể cập nhật cách hiển thị giá.");
            notifyParentOfWorkspaceRefresh();
            setQuickShowPrice(nextShowPrice);
            notify.success({
                title: "Đã cập nhật hiển thị giá",
                message: nextShowPrice ? "Storefront sẽ hiển thị giá bán." : "Storefront sẽ hiển thị Liên hệ.",
            });
        } catch (error) {
            notify.error({
                title: "Chưa thể cập nhật hiển thị giá",
                message: error instanceof Error ? error.message : "Có lỗi xảy ra.",
            });
        } finally {
            setPublishPending(false);
        }
    };

    const handleRemoveBackground = async () => {
        const hadCutout = isTransparentSharpCoverKey(reusableSharpKey);
        // An opaque saved canvas already contains its prior rotation. Segment that
        // baseline, not its unrotated ancestor. Live alpha edits can reuse the original.
        const storageKey = (hadCutout ? processingSourceKey || reusableSharpKey || "" : reusableSharpKey || pendingCoverKey || currentCoverKey).trim();
        const nextAdjustment = sharpAdjustmentAfterBackgroundRemoval(coverAdjustment, hadCutout);
        if (!storageKey || coverPending || removingBackground || sharpPending) return;
        setRemovingBackground(true);
        setCoverEditorError(null);
        try {
            const response = await fetch(`/api/admin/watches/${productId}/storefront-image/rembg`, {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ storageKey, adjustment: nextAdjustment }),
            });
            const result = await response.json().catch(() => null);
            if (!response.ok) throw new Error(result?.error || "Không thể xóa phông. Vui lòng thử lại.");
            const outputKey = String(result?.data?.storageKey ?? "").trim();
            const cutoutKey = String(result?.data?.cutoutStorageKey ?? "").trim();
            if (!outputKey || !cutoutKey) throw new Error("Chưa nhận được ảnh đã xóa phông.");
            const layout = sharpLayoutFromProcessedCover(outputKey, cutoutKey, result.data.adjustment ?? nextAdjustment);
            setProcessingSourceKey(String(result.data.sourceStorageKey ?? storageKey));
            setLocalLayoutBaseKey(layout.baseKey);
            setLocalLayoutBaseAdjustment({ ...DEFAULT_COVER_IMAGE_ADJUSTMENT, zoomPercent: 80 });
            setCoverAdjustment(layout.adjustment);
            setPendingCoverKey(outputKey);
            setHasProcessedCover(true);
            setCoverPickerVersion(version => version + 1);
        } catch (error) {
            setCoverEditorError(error instanceof Error ? error.message : "Không thể xóa phông.");
        } finally { setRemovingBackground(false); }
    };

    const handleLocalAdjustment = async (adjustment: CoverImageAdjustment) => {
        if (!reusableSharpKey || !reusableSharpBaseAdjustment || sharpPending || removingBackground) return;
        setSharpPending(true);
        setCoverEditorError(null);
        try {
            const res = await fetch(`/api/admin/watches/${productId}/storefront-image/sharp`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    storageKey: reusableSharpKey,
                    adjustment,
                    baseAdjustment: reusableSharpBaseAdjustment,
                }),
            });
            const json = await res.json().catch(() => null);
            if (!res.ok) throw new Error(json?.error || "Không dựng lại được bố cục local.");
            const outputKey = String(json?.data?.storageKey ?? "").trim();
            if (!outputKey) throw new Error("Sharp không trả về khóa ảnh kết quả.");
            setPendingCoverKey(outputKey);
            setHasProcessedCover(true);
            // Keep canonical source plus absolute transforms for both opaque and alpha
            // edits. The API may have consumed an inbox key while ingesting it.
            const canonicalSourceKey = String(json?.data?.sourceStorageKey ?? reusableSharpKey);
            const layout = sharpLayoutAfterLocalEdit(canonicalSourceKey, outputKey, reusableSharpBaseAdjustment, adjustment);
            setLocalLayoutBaseKey(layout.baseKey);
            setLocalLayoutBaseAdjustment(layout.baseAdjustment);
            setCoverAdjustment(layout.adjustment);
            setCoverEditorOpen(false);
            setCoverPickerVersion((version) => version + 1);
            notify.success({
                title: "Đã dựng preview local",
                message: "Ảnh mới đang chờ xác nhận Cover.",
            });
        } catch (error) {
            setCoverEditorError(error instanceof Error ? error.message : "Không thể áp dụng ảnh.");
            notify.error({
                title: "Không thể áp dụng ảnh",
                message: error instanceof Error ? error.message : "Có lỗi khi dựng lại bố cục local.",
            });
        } finally {
            setSharpPending(false);
        }
    };

    const handleCoverReturn = async () => {
        if (!currentCoverKey || coverPending) return;
        const confirmed = await dialog.confirm({
            title: "Trả ảnh về kho Cover?",
            message: "Ảnh sẽ bị gỡ khỏi storefront và được chuyển từ kho objects về đúng thư mục Cover ban đầu.",
            confirmText: "Trả ảnh",
            cancelText: "Hủy",
            tone: "warning",
        });
        if (!confirmed) return;

        setCoverPending(true);
        try {
            const res = await fetch(`/api/admin/watches/${productId}/storefront-image`, {
                method: "DELETE",
            });
            const json = await res.json().catch(() => null);
            if (!res.ok) {
                notify.error({
                    title: "Không thể trả ảnh Cover",
                    message: json?.error || "Có lỗi khi trả ảnh về kho Cover.",
                });
                return;
            }
            await waitForOperationProjectionDeliveries(json?.data ?? json);
            notifyParentOfWorkspaceRefresh();
            setPendingCoverKey(null);
            setLocalLayoutBaseKey(null);
            setLocalLayoutBaseAdjustment(null);
            setProcessingSourceKey(null);
            setCoverAdjustment(DEFAULT_COVER_IMAGE_ADJUSTMENT);
            onCoverImageChange?.(null);
            setCoverPickerVersion((version) => version + 1);
            notify.success({
                title: "Đã trả ảnh Cover",
                message: "Ảnh đã được gỡ khỏi storefront và trả về kho Cover ban đầu.",
            });
        } catch (error) {
            notify.error({
                title: "Không thể trả ảnh Cover",
                message: error instanceof Error ? error.message : "Có lỗi khi trả ảnh về kho Cover.",
            });
        } finally {
            setCoverPending(false);
        }
    };

    const openImageTaskModal = () => {
        startTaskTransition(async () => {
            try {
                const data = await getTaskQuickCreateDataAction();
                setTaskUsers(data.users);
                setCurrentUserId(data.currentUserId);
                setTaskContext({
                    watchId,
                    kind: TaskKind.OPERATION,
                    titlePreset: watchTitle
                        ? `Bổ sung hình ảnh cho ${watchTitle}`
                        : "Bổ sung hình ảnh cho watch",
                    descriptionPreset: "",
                });
                setTaskModalOpen(true);
            } catch (err: unknown) {
                notify.error({
                    title: "Không thể mở tạo task",
                    message: err instanceof Error ? err.message : "Có lỗi xảy ra khi tải dữ liệu task.",
                });
            }
        });
    };

    return (
        <>
            <SectionCard
                icon={<ImageIcon className="h-5 w-5" />}
                title={sectionMode === "cover" ? "Cover storefront" : "Hình ảnh"}
                subtitle={sectionMode === "cover"
                    ? "Chọn ảnh đại diện storefront và kiểm tra điều kiện sẵn sàng hiển thị."
                    : "Chỉ quản lý ảnh gallery của watch. Ảnh đại diện dùng role INLINE riêng."}
                collapsible={collapsible}
                surface={surface}
                actions={
                    !showGallery && !hideReviewActions ? null :
                    <div className="flex flex-wrap items-center justify-end gap-2">
                        {hideReviewActions ? mediaActions : null}
                        {!hideReviewActions ? <TaskSignalIcon
                            title={taskPending ? "Đang tải task..." : "Giao task hình ảnh"}
                            onClick={openImageTaskModal}
                            disabled={taskPending}
                        /> : null}
                        {!hideReviewActions && openTaskCount ? (
                            <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-100">
                                {openTaskCount} task
                            </span>
                        ) : null}
                        {!hideReviewActions ? <SectionReviewActions
                            productId={productId}
                            target="image"
                            status={imageReviewStatus}
                            watchId={watchId}
                            reviewNote={imageReviewNote}
                            canReviewContent={canReviewContent}
                            isFormDirty={isFormDirty}
                            onBeforeSubmit={() => onBeforeSubmitReview?.("image") ?? Promise.resolve(true)}
                            onStatusChange={(next) => {
                                onReviewStatusChange?.(next);
                            }}
                        /> : null}
                    </div>
                }
            >
                <div className="space-y-4">
                    {showGallery && locked ? (
                        <GuardNotice
                            tone={currentReviewStatus === "APPROVED" ? "warning" : "locked"}
                            icon={currentReviewStatus === "APPROVED" ? "warning" : "lock"}
                            title={
                                currentReviewStatus === "APPROVED"
                                    ? "Hình ảnh đã được duyệt"
                                    : "Hình ảnh đang chờ duyệt"
                            }
                            message={
                                currentReviewStatus === "APPROVED"
                                    ? "Muốn chỉnh sửa gallery, cần mở lại trạng thái Draft."
                                    : "Hình ảnh đang chờ admin duyệt nên tạm thời không thể chỉnh sửa."
                            }
                            action={
                                currentReviewStatus === "APPROVED" && canReviewContent ? (
                                    <AdminButton variant="primary" density="compact"
                                        type="button"
                                        onClick={ensureEditable}
                                        className="rounded-xl bg-slate-950 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                                    >
                                        Mở chỉnh sửa
                                    </AdminButton>
                                ) : null
                            }
                        />
                    ) : null}

                    {showCover ? <div className={[
                        "rounded-3xl border border-slate-200 bg-white p-4 shadow-sm",
                        "",
                    ].join(" ")}>
                        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                            <div className="text-sm font-semibold text-slate-900">Ảnh Cover storefront</div>
                            <div className="text-sm text-slate-500">Chọn đúng một ảnh từ kho Cover của phân khúc Watch.</div>
                        </div>
                        <div className="grid gap-4 md:grid-cols-[168px_minmax(0,1fr)] md:items-stretch">
                            <AdminButton variant="contextual"
                                type="button"
                                onClick={() => coverPreviewSrc
                                    ? setCoverPreviewOpen(true)
                                    : setCoverPickerOpen(true)}
                                disabled={coverPending || removingBackground || sharpPending || coverDraftLoading || Boolean(coverDraftError)}
                                aria-label={coverPreviewSrc ? "Xem trước ảnh Cover trên storefront" : "Chọn ảnh Cover"}
                                className="aspect-[3/4] w-full max-w-[168px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-sm disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {coverPreviewSrc ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={coverPreviewSrc}
                                        alt="Cover storefront"
                                        className="h-full w-full object-cover"
                                    />
                                ) : (
                                    <span className="text-xs text-slate-500">Chọn ảnh</span>
                                )}
                            </AdminButton>
                            <div className="flex min-w-0 flex-wrap content-start items-center gap-2 rounded-2xl border border-slate-100 bg-slate-50/80 p-4">
                                <div className="mb-1 basis-full">
                                    <div className="text-sm font-semibold text-slate-900">
                                        {coverDraftLoading ? "Đang tải Cover đang làm dở…" : pendingCoverKey ? "Preview đang chờ xác nhận" : hasProcessedCover ? "Cover đã xử lý" : "Cover hiện tại"}
                                    </div>
                                    <div className="mt-0.5 text-xs text-slate-500">
                                        {pendingCoverKey ? "Kiểm tra preview trước khi xác nhận đưa lên storefront." : "Bạn có thể đổi ảnh hoặc tiếp tục xử lý trước khi xác nhận bản mới."}
                                    </div>
                                </div>
                                <AdminButton variant="quiet" density="compact"
                                    type="button"
                                    onClick={() => setCoverPickerOpen(true)}
                                    disabled={coverPending || removingBackground || sharpPending || coverDraftLoading || Boolean(coverDraftError)}
                                    className="order-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50"
                                >
                                    {currentCoverKey ? "Đổi ảnh Cover" : "Chọn ảnh Cover"}
                                </AdminButton>
                                {coverDraftError && <div role="alert" className="basis-full text-xs text-rose-700">{coverDraftError}<AdminButton variant="quiet" density="compact" onClick={() => setCoverDraftRetry(value => value + 1)}>Thử tải lại Cover</AdminButton></div>}
                                {pendingCoverKey ? (
                                    <span className="text-xs font-medium text-emerald-700">Ảnh mới đang chờ xác nhận</span>
                                ) : null}
                                {(pendingCoverKey || currentCoverKey) ? (
                                    <AdminButton variant="contextual" density="compact" type="button"
                                        onClick={() => { setCoverEditorError(null); setCoverEditorOpen(true); }}
                                        disabled={coverPending || removingBackground || sharpPending || coverDraftLoading || Boolean(coverDraftError)}>
                                        <Sparkles className="h-4 w-4 text-violet-500" aria-hidden="true" />
                                        Xử lý ảnh
                                    </AdminButton>
                                ) : null}
                                {pendingCoverKey ? (
                                    <AdminButton variant="primary" density="compact"
                                        type="button"
                                        onClick={() => void handleCoverConfirm()}
                                        disabled={coverPending || removingBackground || sharpPending || coverDraftLoading || Boolean(coverDraftError)}
                                        className="order-2 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        <Check className="h-3.5 w-3.5" />
                                        {coverPending ? "Đang xử lý..." : "Xác nhận Cover"}
                                    </AdminButton>
                                ) : null}
                            </div>
                        </div>
                    </div> : null}

                    {showCover ? <div className={`mt-3 rounded-2xl border px-4 py-3 ${storefrontReady ? "border-emerald-200 bg-white" : "border-amber-200 bg-amber-50/60"}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-sm font-semibold text-slate-900">Điều kiện hiển thị storefront</div>
                            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${storefrontReady ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"}`}>
                                {storefrontReady ? "Đã sẵn sàng" : `Còn thiếu ${storefrontChecks.filter((item) => !item.ok).length}`}
                            </span>
                        </div>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                            {storefrontChecks.map((item) => (
                                <div key={item.label} className={`flex items-center gap-2 text-xs ${item.ok ? "text-emerald-700" : "font-medium text-amber-800"}`}>
                                    <span className={`grid h-4 w-4 place-items-center rounded-full border ${item.ok ? "border-emerald-300 bg-emerald-50" : "border-amber-300 bg-white"}`}>
                                        {item.ok ? <Check className="h-3 w-3" /> : "!"}
                                    </span>
                                    {item.label}
                                </div>
                            ))}
                        </div>
                        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-amber-200/70 pt-3">
                            <AdminButton variant="contextual" density="compact"
                                type="button"
                                role="switch"
                                aria-checked={effectiveShowPrice}
                                onClick={() => void handlePriceVisibilityChange(!effectiveShowPrice)}
                                disabled={publishPending || !priceMayBeShown}
                                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm disabled:cursor-not-allowed disabled:opacity-60"
                                title={priceMayBeShown ? "Chọn hiện giá hoặc hiển thị Liên hệ trên storefront" : "Watch HOLD/SOLD luôn ẩn giá"}
                            >
                                <span className={`relative h-5 w-9 rounded-full transition ${effectiveShowPrice ? "bg-emerald-500" : "bg-slate-400"}`}>
                                    <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition ${effectiveShowPrice ? "left-[18px]" : "left-0.5"}`} />
                                </span>
                                {priceMayBeShown ? (effectiveShowPrice ? "Hiển thị giá bán" : "Không hiển thị giá") : "HOLD/SOLD: Liên hệ"}
                            </AdminButton>
                            <AdminButton variant="contextual" density="compact"
                                type="button"
                                role="switch"
                                aria-checked={quickPublished}
                                onClick={() => void handleQuickPublish(!quickPublished)}
                                disabled={publishPending}
                                className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold shadow-sm disabled:cursor-not-allowed disabled:opacity-50 ${quickPublished ? "bg-emerald-600 text-white hover:bg-emerald-700" : "bg-slate-200 text-slate-700 hover:bg-slate-300"}`}
                            >
                                <span className={`relative h-5 w-9 rounded-full transition ${quickPublished ? "bg-white/30" : "bg-slate-400"}`}>
                                    <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition ${quickPublished ? "left-[18px]" : "left-0.5"}`} />
                                </span>
                                {publishPending ? "Đang cập nhật..." : quickPublished ? "Đang hiển thị storefront" : "Đang ẩn storefront"}
                            </AdminButton>
                            <span className="text-xs text-slate-600">
                                {isFormDirty ? "Có thay đổi chưa lưu; khi bấm switch bạn vẫn có thể tiếp tục bằng dữ liệu đã lưu gần nhất." : "Không yêu cầu content hoặc đủ gallery; cần title, spec và Cover."}
                            </span>
                        </div>
                    </div> : null}

                    {showGallery ? <div
                        className={[
                            "min-w-0 bg-white",
                            locked ? "pointer-events-none opacity-60" : "",
                        ].join(" ")}
                    >
                        <MediaPickerMulti compactActions
                            toolbarActions={<AdminButton variant="quiet" density="compact" iconOnly aria-label="Chỉnh ảnh bằng Sharp" type="button" onClick={() => setGallerySharpOpen(true)} disabled={locked || galleryImages.length === 0} title="Chỉnh sáng, màu, tương phản và độ nét; xem trước khi áp dụng. Ảnh gốc được giữ lại.">
                                <Sparkles className="h-4 w-4"/>
                            </AdminButton>}
                            chosenCollapsed={chosenCollapsed}
                            onChosenCollapsedChange={setChosenCollapsed}
                            chosenValue={poolImages}
                            selectedValue={galleryImages}
                            renderSelectedImageAction={(item) => <CopyWatchImageToWebsite key={getMediaKey(item)} productId={productId} storageKey={getMediaKey(item)} />}
                            onChosenChange={handlePoolImagesChange}
                            onSelectedChange={handleGalleryImagesChange}
                            onReturnChosen={(keys) => disposePoolImages(keys, "RETURN_TO_NAS")}
                            onMoveToPost={(keys) => disposePoolImages(keys, "MOVE_TO_POST")}
                            onRecycleChosen={(keys) => disposePoolImages(keys, "RECYCLE")}
                            onDeleteChosen={(keys) => disposePoolImages(keys, "DELETE")}
                            hideSelectedFromChosen
                            maxFinalSelection={10}
                            profile="edit"
                            audienceSegment={audienceSegment}
                            description="Chọn ảnh để lưu vào gallery. Ảnh đại diện INLINE được quản lý riêng."
                            contextImage={{
                                src:
                                    inlineImage?.url ??
                                    (inlineImage as MediaItemWithAliases | null)?.imageUrl ??
                                    (inlineImage as MediaItemWithAliases | null)?.src ??
                                    null,
                                title: watchTitle || "Watch đang chỉnh",
                                subtitle: "Ảnh đại diện INLINE của watch hiện tại",
                            }}
                        />
                    </div> : null}

                    {showGallery && error ? (
                        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                            {error}
                        </div>
                    ) : null}
                </div>
            </SectionCard>

            {showCover ? <MediaBrowserDialog
                key={`cover-picker-${coverPickerVersion}`}
                open={coverPickerOpen}
                onClose={() => setCoverPickerOpen(false)}
                profile="cover"
                audienceSegment={audienceSegment}
                selectedKeys={pendingCoverKey ? [pendingCoverKey] : []}
                selectionMode="multiple"
                maxSelection={1}
                title="Chọn ảnh Cover storefront"
                description="Chọn một ảnh từ kho Cover. Ảnh chỉ được xử lý sau khi xác nhận tại màn hình Media."
                submitLabel="Chọn ảnh này"
                enableRecycle={false}
                footerHint="Chọn một ảnh Cover để đưa về màn hình Media trước khi xác nhận."
                footerLeadingAction={currentCoverKey ? (
                    <div className="flex flex-wrap items-center gap-2">
                    <AdminButton variant="quiet" type="button" disabled={coverPending}
                        onClick={() => {
                            setPendingCoverKey(currentCoverKey);
                            setLocalLayoutBaseKey(null);
                            setLocalLayoutBaseAdjustment(null);
                            setCoverAdjustment(DEFAULT_COVER_IMAGE_ADJUSTMENT);
                            setProcessingSourceKey(null);
                            setCoverPickerOpen(false);
                        }}>
                        Dùng lại Cover hiện tại
                    </AdminButton>
                    <AdminButton variant="quiet"
                        type="button"
                        onClick={() => void handleCoverReturn()}
                        disabled={coverPending}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <Undo2 className="h-4 w-4" />
                        {coverPending ? "Đang trả ảnh..." : "Trả ảnh hiện tại về kho Cover"}
                    </AdminButton>
                    </div>
                ) : null}
                onSubmit={(keys) => { if (keys[0]) void handleCoverDraftSelect(keys[0]); }}
            /> : null}

            {showGallery ? <SharpMediaDialog
                open={gallerySharpOpen}
                processUrl={`/api/admin/watches/${productId}/gallery/sharp`}
                images={galleryImages}
                onClose={() => setGallerySharpOpen(false)}
                onBeforeApply={async (replacements) => {
                    const storageKeys = Array.from(replacements.values()).map((item) => item.key);
                    const response = await fetch(`/api/admin/watches/${productId}/gallery/sharp`, {
                        method: "PUT",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ storageKeys }),
                    });
                    const json = await response.json().catch(() => ({}));
                    if (!response.ok) throw new Error(json?.error || "Không thể áp dụng ảnh Sharp.");
                    notifyParentOfWorkspaceRefresh();
                }}
                onApply={(replacements) => {
                    const replace = (items: PickedMediaItem[]) => items.map((item) => replacements.get(getMediaKey(item)) ?? item);
                    const nextGalleryImages = replace(galleryImages);
                    const nextPoolImages = replace(poolImages);
                    if (onMediaImagesChange) onMediaImagesChange({ galleryImages: nextGalleryImages, poolImages: nextPoolImages });
                    else {
                        onGalleryImagesChange(nextGalleryImages);
                        onPoolImagesChange(nextPoolImages);
                    }
                    notify.success({
                        title: "Đã áp dụng preview Sharp",
                        message: "Hãy kiểm tra thứ tự Gallery và lưu Watch để xác nhận thay đổi.",
                    });
                }}
            /> : null}

            {showCover && coverEditorOpen ? <CoverImageEditorDialog
                productId={productId}
                title={watchTitle || "Ảnh Cover"}
                sourceKey={reusableSharpKey}
                previewSrc={resolveMediaPreviewSrc(reusableSharpKey)}
                originalPreviewSrc={resolveMediaPreviewSrc(processingSourceKey || selectedCoverKey)}
                baseAdjustment={reusableSharpBaseAdjustment}
                initialValue={coverAdjustment}
                hasCutout={isTransparentSharpCoverKey(reusableSharpKey)}
                canRemoveBackground={rembgAvailable}
                removingBackground={removingBackground}
                saving={sharpPending}
                error={coverEditorError}
                onClose={() => { setCoverEditorError(null); setCoverEditorOpen(false); }}
                onRemoveBackground={() => void handleRemoveBackground()}
                onAdjustmentChange={setCoverAdjustment}
                onApply={value => void handleLocalAdjustment(value)}
            /> : null}

            {showCover && coverPreviewOpen && coverPreviewSrc ? (
                <div
                    className="fixed inset-0 z-[200] grid place-items-center bg-slate-950/75 p-4 backdrop-blur-sm"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Xem trước ảnh Cover trên storefront"
                    onMouseDown={(event) => {
                        if (event.currentTarget === event.target) setCoverPreviewOpen(false);
                    }}
                >
                    <div className="relative flex max-h-[calc(100vh-2rem)] max-w-[calc(100vw-2rem)] flex-col items-center gap-3">
                        <div className="relative h-[min(82vh,960px)] aspect-[3/4] overflow-hidden rounded-xl bg-[#efede8] shadow-2xl ring-1 ring-white/20">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={coverPreviewSrc}
                                alt={watchTitle ? `Cover storefront của ${watchTitle}` : "Cover storefront"}
                                className="h-full w-full object-cover"
                            />
                        </div>
                        <div className="rounded-full bg-black/55 px-3 py-1.5 text-xs font-medium text-white">
                            Preview storefront · khung 3:4 · object-cover
                        </div>
                        <AdminButton iconOnly variant="primary"
                            type="button"
                            onClick={() => setCoverPreviewOpen(false)}
                            className="absolute -right-2 -top-2 grid h-10 w-10 place-items-center rounded-full border border-white/25 bg-slate-950/80 text-white shadow-lg hover:bg-slate-900"
                            aria-label="Đóng preview Cover"
                        >
                            <X className="h-5 w-5" />
                        </AdminButton>
                    </div>
                </div>
            ) : null}

            <TaskQuickCreateModal
                open={taskModalOpen}
                users={taskUsers}
                currentUserId={currentUserId}
                context={taskContext}
                onClose={() => setTaskModalOpen(false)}
                onSaved={() => {
                    notify.success({
                        title: "Đã tạo task hình ảnh",
                        message: "Task đã được gắn với watch hiện tại.",
                    });
                }}
            />
        </>
    );
}
