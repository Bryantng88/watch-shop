"use client";

import { AdminButton, AdminDisclosureSummary } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import styles from "./MediaBrowserDialog.module.css";
import * as React from "react";
import { mediaSourceRoot } from "@/domains/media/core/media-source-path";
import {
    Check,
    ChevronLeft,
    Folder,
    ImagePlus,
    Loader2,
    RefreshCw,
    RotateCcw,
    Trash2,
    X,
} from "lucide-react";

export type SharedMediaProfile =
    | "inline"
    | "edit"
    | "cover"
    | "sold"
    | "technical-inline"
    | "storefront-active"
    | "storefront-chosen"
    | "media-post";

export type SharedMediaItem = {
    key: string;
    signedUrl?: string | null;
    thumbnailUrl?: string | null;
};

type FolderItem = {
    prefix: string;
};
type BrowseFolderPayload = {
    prefix?: unknown;
};
type ContextImage = {
    src?: string | null;
    title?: string | null;
    subtitle?: string | null;
};
type BrowseFilePayload = {
    key?: unknown;
    url?: unknown;
    thumbnailUrl?: unknown;
};
type Props = {
    acquisitionId?: string;
    open: boolean;
    onClose: () => void;
    onSelect?: (fileKey: string) => void;
    onSubmit?: (fileKeys: string[]) => void;
    profile?: SharedMediaProfile;
    audienceSegment?: "MEN" | "WOMEN" | "UNISEX";
    selectedKey?: string | null;
    selectedKeys?: string[];
    disabledKeys?: string[];
    selectionMode?: "single" | "multiple";
    maxSelection?: number;
    title?: string;
    description?: string;
    submitLabel?: string;
    submitting?: boolean;
    contextImage?: ContextImage | null;
    enableRecycle?: boolean;
    footerLeadingAction?: React.ReactNode;
    footerHint?: string;
    initialLocation?: "library" | "recycle";
    presentation?: "dialog" | "page" | "inline";
};

const EMPTY_KEYS: string[] = [];

function cx(...classes: Array<string | false | null | undefined>) {
    return classes.filter(Boolean).join(" ");
}

function getRootPrefix(
    profile: SharedMediaProfile,
    audienceSegment?: "MEN" | "WOMEN" | "UNISEX",
) {
    if (audienceSegment && (profile === "inline" || profile === "edit" || profile === "cover")) {
        return mediaSourceRoot(audienceSegment, profile);
    }
    switch (profile) {
        case "edit":
            return "products/edit/active";
        case "cover":
            return "products/cover/active";
        case "sold":
            return "products/sold";
        case "storefront-active":
            return "products/storefront/active";
        case "storefront-chosen":
            return "products/storefront/chosen";
        case "technical-inline":
            return "inline/product/technical/active";
        case "media-post":
            return "media/posts";
        case "inline":
        default:
            return "products/inline/active";
    }
}

function getLabel(profile: SharedMediaProfile) {
    switch (profile) {
        case "technical-inline":
            return "Thư mục: inline/product/technical/active";
        case "media-post":
            return "Thư mục: media/posts";
        case "edit":
            return "Thư mục: products/edit/active";
        case "cover":
            return "Thư mục ảnh Cover";
        case "sold":
            return "Thư mục: products/sold";
        case "storefront-active":
            return "Thư mục: products/storefront/active";
        case "storefront-chosen":
            return "Thư mục: products/storefront/chosen";
        case "inline":
        default:
            return "Thư mục ảnh inline";
    }
}

function basename(path: string) {
    const clean = String(path || "").replace(/^\/+|\/+$/g, "");
    const parts = clean.split("/");
    return parts[parts.length - 1] || clean;
}

function getParentPrefix(currentPrefix: string, rootPrefix: string) {
    const current = String(currentPrefix || "").replace(/^\/+|\/+$/g, "");
    const root = String(rootPrefix || "").replace(/^\/+|\/+$/g, "");

    if (!current || current === root) return root;

    const parts = current.split("/");
    parts.pop();

    const next = parts.join("/");
    if (!next) return root;
    if (!next.startsWith(root)) return root;

    return next;
}

export default function MediaBrowserDialog({
    acquisitionId,
    open,
    onClose,
    onSelect,
    onSubmit,
    contextImage,
    enableRecycle = false,
    footerLeadingAction,
    footerHint,
    profile = "inline",
    audienceSegment,
    selectedKey,
    selectedKeys = EMPTY_KEYS,
    disabledKeys = EMPTY_KEYS,
    selectionMode = "single",
    maxSelection = 9999,
    title = "Chọn ảnh từ thư viện",
    description,
    submitLabel = "Xác nhận ảnh đã chọn",
    submitting = false,
    initialLocation = "library",
    presentation = "dialog",
}: Props) {
    const [sort, setSort] = React.useState<"newest" | "oldest">("newest");
    const [loading, setLoading] = React.useState(false);
    const [items, setItems] = React.useState<SharedMediaItem[]>([]);
    const [folders, setFolders] = React.useState<FolderItem[]>([]);
    const [error, setError] = React.useState<string | null>(null);
    const [internalSelectedKeys, setInternalSelectedKeys] = React.useState<
        string[]
    >([]);
    const [prefix, setPrefix] = React.useState<string>(
        getRootPrefix(profile, audienceSegment),
    );
    const [nextCursor, setNextCursor] = React.useState<string | null>(null);
    const [hasMore, setHasMore] = React.useState(false);
    const scrollContainerRef = React.useRef<HTMLDivElement | null>(null);
    const loadMoreSentinelRef = React.useRef<HTMLDivElement | null>(null);
    const browseRequestRef = React.useRef<AbortController | null>(null);
    const [recyclePending, setRecyclePending] = React.useState(false);
    const rootPrefix = React.useMemo(
        () => getRootPrefix(profile, audienceSegment),
        [audienceSegment, profile],
    );
    const profileLabel = getLabel(profile);
    const recyclePrefix = `${rootPrefix}/recycle`;
    const browsingRecycle =
        prefix === recyclePrefix || prefix.startsWith(`${recyclePrefix}/`);
    const disabledKeySet = React.useMemo(
        () => new Set(disabledKeys.map((key) => String(key).trim()).filter(Boolean)),
        [disabledKeys],
    );

    const resetPagination = React.useCallback(() => {
        setNextCursor(null);
        setHasMore(false);
    }, []);

    React.useEffect(() => {
        if (!open) return;
        setInternalSelectedKeys(Array.isArray(selectedKeys) ? selectedKeys : []);
    }, [open, selectedKeys]);

    React.useEffect(() => {
        const root = getRootPrefix(profile, audienceSegment);
        setPrefix(initialLocation === "recycle" ? `${root}/recycle` : root);
        setItems([]);
        setFolders([]);
        setError(null);
        resetPagination();
    }, [audienceSegment, initialLocation, profile, resetPagination]);

    React.useEffect(() => {
        if (!open) return;

        let cancelled = false;

        async function resolveInitialPrefix() {
            const fallbackRoot = getRootPrefix(profile, audienceSegment);

            if (initialLocation === "recycle") {
                setPrefix(`${fallbackRoot}/recycle`);
                resetPagination();
                return;
            }

            if (profile !== "edit" || audienceSegment) {
                setPrefix(fallbackRoot);
                resetPagination();
                return;
            }

            try {
                const res = await fetch(`/api/media/batches/latest?_t=${Date.now()}`, {
                    cache: "no-store",
                });
                const json = await res.json().catch(() => ({}));

                if (!cancelled) {
                    setPrefix(String(json?.prefix || fallbackRoot));
                    resetPagination();
                }
            } catch {
                if (!cancelled) {
                    setPrefix(fallbackRoot);
                    resetPagination();
                }
            }
        }

        resolveInitialPrefix();

        return () => {
            cancelled = true;
        };
    }, [audienceSegment, initialLocation, open, profile, resetPagination]);

    const helpText =
        description ??
        (selectionMode === "multiple"
            ? "Chọn nhiều ảnh từ thư viện."
            : "Chọn 1 ảnh từ thư viện.");

    const loadItems = React.useCallback(
        async (mode: "reset" | "more" = "reset", cursor?: string | null) => {
            if (mode === "more" && browseRequestRef.current) return;
            if (mode === "reset") browseRequestRef.current?.abort();
            const controller = new AbortController();
            browseRequestRef.current = controller;
            try {
                setLoading(true);
                setError(null);

                const qs = new URLSearchParams({
                    profile,
                    prefix,
                    maxKeys: "120",
                    sort,
                    _t: String(Date.now()),
                });
                if (audienceSegment) qs.set("segment", audienceSegment);
                if (acquisitionId) qs.set("acquisitionId", acquisitionId);

                if (mode === "more" && cursor) {
                    qs.set("cursor", cursor);
                }

                const res = await fetch(`/api/media/browse?${qs.toString()}`, {
                    cache: "no-store",
                    signal: controller.signal,
                });

                const json = await res.json().catch(() => ({}));
                if (controller.signal.aborted || browseRequestRef.current !== controller) return;

                if (!res.ok) {
                    throw new Error(
                        json?.error || "Không tải được thư viện ảnh"
                    );
                }

                const nextFolders: FolderItem[] = Array.isArray(json?.folders)
                    ? json.folders.map((item: BrowseFolderPayload) => ({
                        prefix: String(item?.prefix ?? ""),
                    }))
                    : [];

                const nextFiles: SharedMediaItem[] = Array.isArray(json?.files)
                    ? json.files.map((item: BrowseFilePayload) => ({
                        key: String(item?.key ?? ""),
                        signedUrl: typeof item?.url === "string" ? item.url : null,
                        thumbnailUrl:
                            typeof item?.thumbnailUrl === "string"
                                ? item.thumbnailUrl
                                : null,
                    }))
                    : [];
                if (mode === "more") {
                    setFolders((prev) => {
                        const map = new Map(
                            prev.map((item) => [item.prefix, item])
                        );
                        nextFolders.forEach((item: FolderItem) =>
                            map.set(item.prefix, item)
                        );
                        return Array.from(map.values());
                    });

                    setItems((prev) => {
                        const map = new Map(
                            prev.map((item) => [item.key, item])
                        );
                        nextFiles.forEach((item: SharedMediaItem) =>
                            map.set(item.key, item)
                        ); return Array.from(map.values());
                    });
                } else {
                    setFolders(nextFolders);
                    setItems(nextFiles);
                }

                setNextCursor(json?.nextCursor ?? null);
                setHasMore(Boolean(json?.hasMore));
            } catch (e: unknown) {
                if (controller.signal.aborted) return;
                setError(
                    e instanceof Error ? e.message : "Không tải được thư viện ảnh"
                );
            } finally {
                if (browseRequestRef.current === controller) {
                    browseRequestRef.current = null;
                    setLoading(false);
                }
            }
        },
        [acquisitionId, audienceSegment, profile, prefix, sort]
    );

    React.useEffect(() => {
        if (!open) return;
        loadItems("reset");
    }, [open, prefix, profile, loadItems]);

    React.useEffect(() => {
        const sentinel = loadMoreSentinelRef.current;
        if (!open || !sentinel || !hasMore || !nextCursor || loading) return;

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((entry) => entry.isIntersecting)) {
                    loadItems("more", nextCursor);
                }
            },
            { root: scrollContainerRef.current, rootMargin: "240px 0px" },
        );
        observer.observe(sentinel);
        return () => observer.disconnect();
    }, [hasMore, loadItems, loading, nextCursor, open]);

    function toggleKey(fileKey: string) {
        if (disabledKeySet.has(fileKey)) return;

        setInternalSelectedKeys((prev) => {
            const exists = prev.includes(fileKey);
            if (exists) return prev.filter((key) => key !== fileKey);
            // A one-image picker is a replacement, including a draft key that
            // no longer appears in the browsed source folder after ingestion.
            if (maxSelection === 1) return [fileKey];
            if (maxSelection === 1) return [fileKey];
            if (prev.length >= maxSelection) return prev;
            return [...prev, fileKey];
        });
    }

    function handleItemClick(fileKey: string) {
        if (submitting) return;
        if (disabledKeySet.has(fileKey)) return;

        if (selectionMode === "single") {
            onSelect?.(fileKey);
            onClose();
            return;
        }

        toggleKey(fileKey);
    }

    function handleSubmit() {
        if (selectionMode !== "multiple" || submitting) return;
        onSubmit?.(internalSelectedKeys);
    }

    function handleOpenFolder(nextPrefix: string) {
        resetPagination();
        setItems([]);
        setFolders([]);
        setPrefix(nextPrefix);
    }

    function handleGoUp() {
        resetPagination();
        setItems([]);
        setFolders([]);
        setPrefix((prev) => getParentPrefix(prev, rootPrefix));
    }

    function handleGoRoot() {
        resetPagination();
        setItems([]);
        setFolders([]);
        setPrefix(rootPrefix);
    }

    async function handleRecycleAction(action: "RECYCLE" | "RESTORE") {
        if (!enableRecycle || internalSelectedKeys.length === 0 || recyclePending) return;
        const restoring = action === "RESTORE";
        if (!window.confirm(
            restoring
                ? `Khôi phục ${internalSelectedKeys.length} ảnh về thư viện?`
                : `Đưa ${internalSelectedKeys.length} ảnh vào Recycle? Các ảnh sẽ không còn xuất hiện trong thư viện hiện tại.`,
        )) return;

        setRecyclePending(true);
        setError(null);
        try {
            const response = await fetch("/api/media/recycle", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action,
                    profile,
                    segment: audienceSegment ?? null,
                    keys: internalSelectedKeys,
                    commandId: crypto.randomUUID(),
                }),
            });
            const result = await response.json().catch(() => null);
            if (!response.ok) {
                throw new Error(result?.error ?? "Không thể xử lý Recycle.");
            }
            const succeededKeys = new Set<string>(
                (Array.isArray(result?.results) ? result.results : [])
                    .filter((item: { ok?: unknown }) => item?.ok === true)
                    .map((item: { key?: unknown }) => String(item.key ?? "")),
            );
            setItems((current) =>
                current.filter((item) => !succeededKeys.has(item.key))
            );
            setInternalSelectedKeys((current) =>
                current.filter((key) => !succeededKeys.has(key))
            );
            const failures = (Array.isArray(result?.results) ? result.results : [])
                .filter((item: { ok?: unknown }) => item?.ok !== true);
            if (failures.length) {
                setError(
                    failures.map((item: { key?: unknown; error?: unknown }) =>
                        `${basename(String(item.key ?? ""))}: ${String(item.error ?? "Không thể xử lý")}`
                    ).join(" · "),
                );
            }
        } catch (actionError) {
            setError(
                actionError instanceof Error
                    ? actionError.message
                    : "Không thể xử lý Recycle.",
            );
        } finally {
            setRecyclePending(false);
        }
    }

    React.useEffect(() => {
        if (!open || presentation !== "dialog") return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => { document.body.style.overflow = previous; };
    }, [open, presentation]);

    if (!open) return null;

    const canGoUp = prefix !== rootPrefix;
    const initialLoading = loading && items.length === 0 && folders.length === 0;

    return (
        <div data-media-browser data-presentation={presentation} className={cx(styles.root,presentation === "page" || presentation === "inline" ? "min-h-0 w-full" : "fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4")}>
            <div role={presentation === "dialog" ? "dialog" : undefined} aria-modal={presentation === "dialog" ? true : undefined} aria-label={title} aria-busy={submitting || undefined} className={cx(styles.panel,presentation === "page" ? "flex min-h-[calc(100vh-8rem)] w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" : presentation === "inline" ? "flex max-h-[72vh] w-full flex-col overflow-hidden rounded-2xl border border-violet-100 bg-white shadow-sm" : "flex max-h-[88vh] w-full max-w-7xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl")}>
                <div className={`${styles.header} flex items-center justify-between border-b border-slate-200 px-5 py-4`}>
                    <div className="min-w-0">
                        <div className="truncate text-base font-semibold text-slate-900">
                            {title}
                        </div>
                        <div className={`${styles.headerDetail} mt-1 text-sm text-slate-500`}>
                            {profileLabel}
                        </div>
                        {contextImage?.title ? (
                            <div className={`${styles.contextTitle} mt-0.5 truncate text-sm font-medium text-slate-700`}>
                                {contextImage.title}
                            </div>
                        ) : null}

                        <div className={`${styles.headerDetail} mt-1 text-sm text-slate-500`}>
                            {contextImage?.subtitle ?? profileLabel}
                        </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                        <AdminButton variant="quiet" iconOnly aria-label="Tải lại thư viện" title="Tải lại thư viện"
                            type="button"
                            onClick={() => {
                                setItems([]);
                                setFolders([]);
                                resetPagination();
                                loadItems("reset");
                            }}
                            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                        >
                            <RefreshCw className="h-4 w-4"/>
                        </AdminButton>

                        {presentation !== "page" ? <AdminButton variant="quiet" iconOnly disabled={submitting} aria-label="Đóng thư viện" title="Đóng thư viện"
                            type="button"
                            onClick={onClose}
                            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                        >
                            <X className="h-4 w-4"/>
                        </AdminButton> : null}
                    </div>
                </div>

                <div className={`${styles.summary} border-b border-slate-100 px-5 py-3 text-sm text-slate-500`}>
                    <div className={styles.help}>{helpText}</div>
                    <details className={styles.details}><AdminDisclosureSummary>Thông tin</AdminDisclosureSummary><div>{profileLabel}<br/>{contextImage?.subtitle}<br/>{helpText}<br/>{footerHint}<br/>{prefix}</div></details>

                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className={styles.path} title={prefix}>Đang duyệt: {prefix}</span>
                        <span className={styles.path}>•</span>
                        <span>
                            Đã tải:{" "}
                            <strong className="font-semibold text-slate-600">
                                {items.length}
                            </strong>
                            {hasMore ? " · còn ảnh khác" : ""}
                        </span>
                    </div>
                    {selectionMode === "multiple" ? (
                        <span className={`${styles.selection} mt-1 inline-block font-medium text-slate-700`}>
                            Đã chọn {internalSelectedKeys.length} ảnh.
                        </span>
                    ) : null}
                </div>

                <div className={`${styles.navigation} border-b border-slate-100 px-5 py-3`}>
                    <div className="flex flex-wrap items-center gap-2">
                        <AdminButton variant="quiet"
                            type="button"
                            aria-label="Lên thư mục cha" title="Lên thư mục cha"
                            onClick={handleGoUp}
                            disabled={!canGoUp}
                            className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <ChevronLeft className="mr-1 h-4 w-4" />
                            <span className={styles.navLabel}>Lên thư mục cha</span>
                        </AdminButton>

                        <AdminButton variant="quiet"
                            type="button"
                            aria-label="Về thư mục gốc" title="Về thư mục gốc"
                            onClick={handleGoRoot}
                            className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                        >
                            <Folder className="mr-1 h-4 w-4" />
                            <span className={styles.navLabel}>Về root</span>
                        </AdminButton>
                        <label className="ml-auto inline-flex items-center gap-2 text-xs text-slate-500"><span className="sr-only">Sắp xếp ảnh theo thời gian cập nhật</span><select aria-label="Sắp xếp ảnh theo thời gian cập nhật" value={sort} onChange={event => { browseRequestRef.current?.abort(); setItems([]); setNextCursor(null); setHasMore(false); setSort(event.target.value as "newest" | "oldest"); }} className="min-h-8 max-w-full rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700 focus-visible:outline-blue-500"><option value="newest">Mới nhất trước</option><option value="oldest">Cũ nhất trước</option></select></label>
                        {enableRecycle ? (
                            <>
                                <AdminButton variant="quiet"
                                    type="button"
                                    onClick={() => {
                                        setInternalSelectedKeys([]);
                                        handleOpenFolder(
                                            browsingRecycle ? rootPrefix : recyclePrefix
                                        );
                                    }}
                                    className="inline-flex items-center rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800 hover:bg-amber-100"
                                >
                                    {browsingRecycle ? (
                                        <RefreshCw className="mr-1 h-4 w-4" />
                                    ) : (
                                        <Trash2 className="mr-1 h-4 w-4" />
                                    )}
                                    {browsingRecycle ? "Về thư viện" : "Xem Recycle"}
                                </AdminButton>
                                {presentation === "page" ? (
                                    <AdminButton variant="quiet"
                                        type="button"
                                        onClick={() => handleRecycleAction(browsingRecycle ? "RESTORE" : "RECYCLE")}
                                        disabled={internalSelectedKeys.length === 0 || recyclePending}
                                        className={cx(
                                            "inline-flex items-center rounded-xl border px-3 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50",
                                            browsingRecycle
                                                ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                                : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100",
                                        )}
                                    >
                                        {recyclePending ? (
                                            <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                                        ) : browsingRecycle ? (
                                            <RotateCcw className="mr-1 h-4 w-4" />
                                        ) : (
                                            <Trash2 className="mr-1 h-4 w-4" />
                                        )}
                                        {browsingRecycle ? "Khôi phục ảnh đã chọn" : "Đưa vào Recycle"}
                                    </AdminButton>
                                ) : null}
                            </>
                        ) : null}
                    </div>
                </div>

                <div ref={scrollContainerRef} data-media-grid-scroll className={`${styles.scroller} min-h-[320px] flex-1 overflow-auto p-5`}>
                    {initialLoading ? (
                        <div className="flex h-[240px] items-center justify-center text-slate-500">
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Đang tải ảnh...
                        </div>
                    ) : error ? (
                        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                            {error}
                        </div>
                    ) : (
                        <div className="space-y-6">
                            {folders.length > 0 ? (
                                <div className="space-y-3">
                                    <div className="text-sm font-medium text-slate-700">
                                        Thư mục con
                                    </div>

                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                                        {folders.map((folder) => (
                                            <AdminButton variant="contextual"
                                                key={folder.prefix}
                                                type="button"
                                                onClick={() =>
                                                    handleOpenFolder(
                                                        folder.prefix
                                                    )
                                                }
                                                className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-4 text-left hover:border-slate-300 hover:bg-slate-50"
                                            >
                                                <div className="rounded-xl bg-amber-50 p-2 text-amber-600">
                                                    <Folder className="h-5 w-5" />
                                                </div>

                                                <div className="min-w-0">
                                                    <div className="truncate text-sm font-medium text-slate-800">
                                                        {basename(folder.prefix)}
                                                    </div>
                                                    <div className="truncate text-xs text-slate-400">
                                                        {folder.prefix}
                                                    </div>
                                                </div>
                                            </AdminButton>
                                        ))}
                                    </div>
                                </div>
                            ) : null}

                            {items.length === 0 ? (
                                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-6 text-sm text-slate-500">
                                    {folders.length > 0
                                        ? "Thư mục hiện tại chưa có file ảnh trực tiếp. Hãy mở một thư mục con để xem ảnh."
                                        : "Chưa có ảnh trong thư mục này."}
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    <div className="text-sm font-medium text-slate-700">
                                        Ảnh
                                    </div>

                                    <div className={`${styles.grid} grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2.5`}>
                                        {items.map((item) => {
                                            const disabled = disabledKeySet.has(item.key);
                                            const selected =
                                                selectionMode === "multiple"
                                                    ? internalSelectedKeys.includes(
                                                        item.key
                                                    )
                                                    : selectedKey === item.key;

                                            const selectedIndex =
                                                selectionMode === "multiple"
                                                    ? internalSelectedKeys.indexOf(
                                                        item.key
                                                    )
                                                    : -1;

                                            return (
                                                <AdminButton variant="contextual"
                                                    key={item.key}
                                                    type="button"
                                                    disabled={disabled}
                                                    onClick={() =>
                                                        handleItemClick(
                                                            item.key
                                                        )
                                                    }
                                                    className={cx(
                                                        "relative overflow-hidden rounded-xl border text-left transition",
                                                        disabled && "cursor-not-allowed opacity-45",
                                                        selected
                                                            ? "border-slate-900 ring-1 ring-slate-900"
                                                            : "border-slate-200 hover:border-slate-300"
                                                    )}
                                                >
                                                    <div className="aspect-square bg-slate-100">
                                                        {item.signedUrl ? (
                                                            // The NAS browser uses its own cached WebP derivative and fallback URL.
                                                            // eslint-disable-next-line @next/next/no-img-element
                                                            <img
                                                                src={
                                                                    item.thumbnailUrl ?? item.signedUrl
                                                                }
                                                                alt={item.key}
                                                                loading="lazy"
                                                                decoding="async"
                                                                width={320}
                                                                height={320}
                                                                onError={(event) => {
                                                                    if (
                                                                        item.signedUrl &&
                                                                        event.currentTarget.dataset.fallback !== "original"
                                                                    ) {
                                                                        event.currentTarget.dataset.fallback = "original";
                                                                        event.currentTarget.src = item.signedUrl;
                                                                    }
                                                                }}
                                                                className="h-full w-full object-cover"
                                                            />
                                                        ) : (
                                                            <div className="flex h-full w-full items-center justify-center text-slate-400">
                                                                <ImagePlus className="h-5 w-5" />
                                                            </div>
                                                        )}
                                                    </div>

                                                    {selected ? (
                                                        <div className="absolute left-1.5 top-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-slate-900 px-1.5 text-[11px] font-semibold text-white shadow">
                                                            {selectionMode ===
                                                                "multiple" &&
                                                                selectedIndex >= 0 ? (
                                                                selectedIndex + 1
                                                            ) : (
                                                                <Check className="h-3.5 w-3.5" />
                                                            )}
                                                        </div>
                                                    ) : null}

                                                    {disabled && !selected ? (
                                                        <div className="absolute left-1.5 top-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200">
                                                            Đã chọn
                                                        </div>
                                                    ) : null}

                                                    <div className="border-t border-slate-100 px-2 py-1.5">
                                                        <div className="truncate text-[11px] text-slate-500">
                                                            {basename(item.key)}
                                                        </div>
                                                    </div>
                                                </AdminButton>
                                            );
                                        })}
                                    </div>

                                    {hasMore ? (
                                        <div ref={loadMoreSentinelRef} className="flex justify-center pt-4">
                                            <AdminButton variant="quiet"
                                                type="button"
                                                onClick={() =>
                                                    loadItems(
                                                        "more",
                                                        nextCursor
                                                    )
                                                }
                                                disabled={loading || !nextCursor}
                                                className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                                            >
                                                {loading ? (
                                                    <>
                                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                        Đang tải...
                                                    </>
                                                ) : (
                                                    "Tải thêm ảnh"
                                                )}
                                            </AdminButton>
                                        </div>
                                    ) : null}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {selectionMode === "multiple" ? (
                    <div className={`${styles.footer} flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-4`}>
                        <div className="flex items-center gap-3">
                            {footerLeadingAction}
                            <div className={`${styles.footerHint} text-sm text-slate-500`}>
                                {footerHint ?? (browsingRecycle
                                    ? "Ảnh trong Recycle chỉ được đưa trở lại thư viện khi người dùng chọn khôi phục."
                                    : "Có thể chọn nhiều ảnh. Ảnh đã chọn có thể được xác nhận sử dụng hoặc đưa thủ công vào Recycle.")}
                            </div>
                        </div>

                        <div className="flex items-center gap-2">
                            {enableRecycle ? (
                                <AdminButton variant="quiet"
                                    type="button"
                                    onClick={() =>
                                        handleRecycleAction(
                                            browsingRecycle ? "RESTORE" : "RECYCLE"
                                        )
                                    }
                                    disabled={
                                        internalSelectedKeys.length === 0 ||
                                        recyclePending || submitting
                                    }
                                    className={cx(
                                        "inline-flex items-center rounded-xl border px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50",
                                        browsingRecycle
                                            ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                            : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100",
                                    )}
                                >
                                    {recyclePending ? (
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    ) : browsingRecycle ? (
                                        <RotateCcw className="mr-2 h-4 w-4" />
                                    ) : (
                                        <Trash2 className="mr-2 h-4 w-4" />
                                    )}
                                    {browsingRecycle
                                        ? "Khôi phục ảnh đã chọn"
                                        : "Đưa vào Recycle"}
                                </AdminButton>
                            ) : null}
                            {!browsingRecycle ? (
                                <AdminButton variant="primary"
                                    type="button"
                                    onClick={handleSubmit}
                                    disabled={
                                        internalSelectedKeys.length === 0 ||
                                        recyclePending || submitting
                                    }
                                    className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {submitLabel}
                                </AdminButton>
                            ) : null}
                        </div>
                    </div>
                ) : null}
            </div>
        </div>
    );
}
