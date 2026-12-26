"use client";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
/* eslint-disable @next/next/no-img-element */

import * as React from "react";
import { Images } from "lucide-react";
import {
    DndContext,
    DragOverlay,
    PointerSensor,
    closestCenter,
    useSensor,
    useSensors,
    type DragEndEvent,
    type DragStartEvent,
} from "@dnd-kit/core";
import {
    SortableContext,
    arrayMove,
    rectSortingStrategy,
    useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import MediaBrowserDialog, {
    type SharedMediaProfile,
} from "./MediaBrowserDialog";
import { resolveMediaPreviewSrc } from "@/lib/media-profile";



export type PickedMediaItem = {
    key: string;
    fileKey?: string | null;
    url?: string | null;
    name?: string | null;
};
type ContextImage = {
    src?: string | null;
    title?: string | null;
    subtitle?: string | null;
};
type Props = {
    chosenValue?: PickedMediaItem[];
    selectedValue?: PickedMediaItem[];
    onChosenChange: (items: PickedMediaItem[]) => void;
    onSelectedChange: (items: PickedMediaItem[]) => void;
    profile?: SharedMediaProfile;
    audienceSegment?: "MEN" | "WOMEN" | "UNISEX";
    maxFinalSelection?: number;
    title?: string;
    description?: string;
    selectedTitle?: string;
    selectedDescription?: string;
    renderSelectedImageAction?: (item: PickedMediaItem) => React.ReactNode;
    contextImage?: ContextImage | null;
    toolbarActions?: React.ReactNode;
    compactActions?: boolean;
    browserPresentation?: "dialog" | "inline";
    onRecycleChosen?: (keys: string[]) => Promise<string[]>;
    onDeleteChosen?: (keys: string[]) => Promise<string[]>;
    hideSelectedFromChosen?: boolean;
    chosenCollapsed?: boolean;
    onChosenCollapsedChange?: (collapsed: boolean) => void;
    onReturnChosen?: (keys: string[]) => Promise<string[]>;
    onMoveToPost?: (keys: string[]) => Promise<string[]>;
};

type PreviewState = {
    items: PickedMediaItem[];
    activeKey: string;
    source: "chosen" | "selected";
} | null;

function dedupeItems(items: PickedMediaItem[]) {
    const map = new Map<string, PickedMediaItem>();

    for (const item of items) {
        const key = String(item?.key ?? "").trim();
        if (!key) continue;

        map.set(key, {
            key,
            url: item?.url ?? null,
            name: item?.name ?? key.split("/").pop() ?? key,
        });
    }

    return Array.from(map.values());
}

function normalizeItems(items?: PickedMediaItem[]) {
    if (!Array.isArray(items)) return [];

    return dedupeItems(
        items
            .map((item) => ({
                key: String(item?.key ?? "").trim(),
                url: item?.url ?? null,
                name: item?.name ?? null,
            }))
            .filter((item) => item.key)
    );
}
function getItemKey(item: PickedMediaItem) {
    return String(item.key ?? item.fileKey ?? "").trim();
}
function toPickedItem(input: string | PickedMediaItem): PickedMediaItem {
    if (typeof input === "string") {
        const key = input.trim();

        return {
            key,
            url: resolveMediaPreviewSrc(key) || null,
            name: key.split("/").pop() ?? key,
        };
    }

    const key = String(input?.key ?? "").trim();

    return {
        key,
        url: input?.url ?? resolveMediaPreviewSrc(key) ?? null,
        name: input?.name ?? key.split("/").pop() ?? key,
    };
}

function getImageSrc(item: PickedMediaItem) {
    return item.url || resolveMediaPreviewSrc(item.key) || "";
}

function getLabel(item: PickedMediaItem) {
    return item.name ?? item.key.split("/").pop() ?? item.key;
}

function ImagePreviewDialog({
    preview,
    onClose,
    onNavigate,
    onToggleSelection,
}: {
    preview: PreviewState;
    onClose: () => void;
    onNavigate: (key: string) => void;
    onToggleSelection: (item: PickedMediaItem, source: "chosen" | "selected") => void;
}) {
    const activeIndex = preview
        ? preview.items.findIndex((item) => getItemKey(item) === preview.activeKey)
        : -1;
    const activeItem = preview && activeIndex >= 0 ? preview.items[activeIndex] : null;
    const src = activeItem ? getImageSrc(activeItem) : "";
    const label = activeItem ? getLabel(activeItem) : null;
    const canGoPrevious = activeIndex > 0;
    const canGoNext = Boolean(preview && activeIndex >= 0 && activeIndex < preview.items.length - 1);

    const goToIndex = React.useCallback((index: number) => {
        const item = preview?.items[index];
        if (item) onNavigate(getItemKey(item));
    }, [onNavigate, preview]);

    React.useEffect(() => {
        if (!activeItem || !preview) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                event.preventDefault();
                onClose();
            } else if (event.key === "ArrowLeft" && canGoPrevious) {
                event.preventDefault();
                goToIndex(activeIndex - 1);
            } else if (event.key === "ArrowRight" && canGoNext) {
                event.preventDefault();
                goToIndex(activeIndex + 1);
            } else if (event.code === "Space") {
                event.preventDefault();
                onToggleSelection(activeItem, preview.source);
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [activeIndex, activeItem, canGoNext, canGoPrevious, goToIndex, onClose, onToggleSelection, preview]);

    if (!preview || !activeItem || !src) return null;

    return (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-slate-950/70 p-4">
            <AdminButton variant="contextual"
                type="button"
                className="absolute inset-0 cursor-default"
                aria-label="Close image preview"
                onClick={onClose}
            />
            <div className="relative max-h-[92vh] w-full max-w-5xl overflow-hidden rounded-3xl bg-white p-3 shadow-2xl">
                <AdminButton variant="quiet" density="compact"
                    type="button"
                    onClick={onClose}
                    className="absolute right-4 top-4 z-10 rounded-full bg-black/75 px-3 py-1.5 text-xs font-semibold text-white"
                >
                    Close
                </AdminButton>
                <img
                    src={src}
                    alt={label ?? "Preview"}
                    className="max-h-[82vh] w-full rounded-2xl object-contain"
                />

                <div className="flex items-center gap-3 px-2 py-2">
                    <AdminButton variant="quiet" density="compact"
                        type="button"
                        disabled={!canGoPrevious}
                        onClick={() => goToIndex(activeIndex - 1)}
                        className="rounded-full border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-30"
                    >
                        ← Trước
                    </AdminButton>
                    <div className="min-w-0 flex-1 truncate text-xs font-medium text-slate-600">
                        {label}
                    </div>
                    <div className="shrink-0 text-xs tabular-nums text-slate-500">
                        {activeIndex + 1}/{preview.items.length}
                    </div>
                    <AdminButton variant="quiet" density="compact"
                        type="button"
                        onClick={() => onToggleSelection(activeItem, preview.source)}
                        className={preview.source === "chosen"
                            ? "rounded-full bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                            : "rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"}
                    >
                        {preview.source === "chosen" ? "Chọn ảnh" : "Bỏ chọn"}
                    </AdminButton>
                    <AdminButton variant="quiet" density="compact"
                        type="button"
                        disabled={!canGoNext}
                        onClick={() => goToIndex(activeIndex + 1)}
                        className="rounded-full bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-30"
                    >
                        Tiếp →
                    </AdminButton>
                </div>
            </div>
        </div>
    );
}

function ChosenGrid({
    items,
    selectedItems,
    onToggleSelect,
    onRemoveChosen,
    maxFinalSelection,
    onPreview,
    onPreviewClose,
    managementSelectedKeys,
    onToggleManagement,
    managementEnabled,
    collapsed = false,
    onCollapsedChange,
}: {
    items: PickedMediaItem[];
    selectedItems: PickedMediaItem[];
    onToggleSelect: (item: PickedMediaItem) => void;
    onRemoveChosen: (key: string) => void;
    maxFinalSelection?: number;
    onPreview: (item: PickedMediaItem) => void;
    onPreviewClose: () => void;
    managementSelectedKeys: Set<string>;
    onToggleManagement: (key: string) => void;
    managementEnabled: boolean;
    collapsed?: boolean;
    onCollapsedChange?: (collapsed: boolean) => void;
}) {
    const selectedKeySet = new Set(selectedItems.map((item) => item.key));

    return (
        <div className="space-y-3">
            {onCollapsedChange ? <AdminButton variant="contextual" density="compact"
                type="button"
                aria-expanded={!collapsed}
                onClick={() => onCollapsedChange(!collapsed)}
                className="flex min-h-8 w-full items-center gap-2 text-left text-sm font-medium text-slate-700 hover:text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
            >
                <span aria-hidden="true">{collapsed ? "▸" : "▾"}</span>
                Kho ảnh tạm
                <span className="text-xs font-normal tabular-nums text-slate-500">{items.length} ảnh</span>
            </AdminButton> : <div className="text-sm font-medium text-slate-700">Kho ảnh tạm</div>}

            {collapsed ? null : items.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
                    Chưa có ảnh trong kho tạm.
                </div>
            ) : (
                <div className="max-h-[560px] overflow-y-auto pr-2">
                    <div className="grid grid-cols-3 gap-3 md:grid-cols-4 xl:grid-cols-5">
                        {items.map((item) => {
                            const src = getImageSrc(item);
                            const active = selectedKeySet.has(item.key);
                            const managementSelected = managementSelectedKeys.has(item.key);
                            const label = getLabel(item);

                            return (
                                <div
                                    key={item.key}
                                    className={[
                                        "relative overflow-hidden rounded-2xl border bg-white",
                                        active
                                            ? "border-blue-500 ring-2 ring-blue-100"
                                            : "border-slate-200",
                                    ].join(" ")}
                                >
                                    {managementEnabled && !active ? (
                                        <AdminButton iconOnly variant="contextual" density="compact"
                                            type="button"
                                            onClick={() => onToggleManagement(item.key)}
                                            className={`absolute left-2 top-2 z-10 grid h-6 w-6 place-items-center rounded-md border text-xs font-bold ${managementSelected ? "border-rose-500 bg-rose-500 text-white" : "border-white bg-black/55 text-white"}`}
                                            aria-label={managementSelected ? `Bỏ chọn quản lý ${label}` : `Chọn quản lý ${label}`}
                                        >
                                            {managementSelected ? "✓" : ""}
                                        </AdminButton>
                                    ) : null}
                                    <AdminButton variant="contextual"
                                        type="button"
                                        onClick={() => onPreview(item)}
                                        className="block w-full"
                                        title={
                                            active
                                                ? "Bỏ khỏi danh sách sẽ lưu"
                                                : typeof maxFinalSelection === "number" && maxFinalSelection > 0
                                                    ? `Đưa vào danh sách sẽ lưu (tối đa ${maxFinalSelection})`
                                                    : "Đưa vào danh sách sẽ lưu"
                                        }
                                    >
                                        <div className="aspect-square w-full overflow-hidden bg-slate-100">
                                            <img
                                                src={src}
                                                alt={label}
                                                loading="lazy"
                                                decoding="async"
                                                className="h-full w-full object-cover"
                                            />
                                        </div>
                                    </AdminButton>

                                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-2 py-2">
                                        <div className="min-w-0 flex-1 truncate text-[11px] text-slate-500">
                                            {label}
                                        </div>

                                        <div className="flex items-center gap-1">
                                            <AdminButton variant="contextual" density="compact"
                                                type="button"
                                                onClick={() =>
                                                    onToggleSelect(item)
                                                }
                                                className={[
                                                    "rounded-full px-2 py-1 text-[11px] font-medium",
                                                    active
                                                        ? "bg-blue-600 text-white"
                                                        : "bg-slate-100 text-slate-700",
                                                ].join(" ")}
                                            >
                                                {active ? "Đã chọn" : "Chọn"}
                                            </AdminButton>

                                            {!managementEnabled ? <AdminButton variant="primary" density="compact"
                                                type="button"
                                                onClick={(event) => {
                                                    event.preventDefault();
                                                    event.stopPropagation();
                                                    onPreviewClose();
                                                    onRemoveChosen(getItemKey(item));
                                                }}
                                                className="rounded-full bg-black px-2 py-1 text-[11px] text-white"
                                            >
                                                X
                                            </AdminButton> : null}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}

function SortableGalleryCard({
    renderAction,
    item,
    index,
    itemCount,
    onRemove,
    onMove,
    onPreview,
    onPreviewClose,
}: {
    renderAction?: (item: PickedMediaItem) => React.ReactNode;
    item: PickedMediaItem;
    index: number;
    itemCount: number;
    onRemove: (key: string) => void;
    onMove: (fromIndex: number, toIndex: number) => void;
    onPreview: (item: PickedMediaItem) => void;
    onPreviewClose: () => void;
}) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging, isOver } = useSortable({ id: item.key });
    const src = getImageSrc(item);
    const label = getLabel(item);

    return (
        <div
            ref={setNodeRef}
            style={{ transform: CSS.Transform.toString(transform), transition }}
            className={`relative h-28 w-24 overflow-hidden rounded-2xl border bg-white shadow-sm transition-[border-color,box-shadow,opacity] duration-200 ${isDragging ? "z-10 border-blue-400 opacity-25" : isOver ? "border-blue-500 shadow-[0_0_0_4px_rgba(59,130,246,0.18)]" : "border-blue-200 hover:border-blue-400"}`}
        >
            <AdminButton variant="contextual"
                type="button"
                className="block h-24 w-full cursor-grab touch-none overflow-hidden rounded-2xl active:cursor-grabbing"
                onClick={() => onPreview(item)}
                aria-label={`Kéo để sắp xếp hoặc xem ${label}`}
                {...attributes}
                {...listeners}
            >
                <img src={src} alt={label} loading="lazy" decoding="async" className="h-full w-full object-cover" />
            </AdminButton>
            <div className="absolute inset-x-0 bottom-0 flex h-7 items-center justify-between border-t border-slate-100 bg-white px-2">
                <AdminButton variant="quiet" density="compact" type="button" disabled={index === 0} onClick={() => onMove(index, index - 1)} className="text-xs text-slate-500 disabled:opacity-20" aria-label={`Đưa ${label} sang trái`}>←</AdminButton>
                <span className="text-[10px] font-semibold text-slate-600">{index + 1}</span>
                <AdminButton variant="quiet" density="compact" type="button" disabled={index === itemCount - 1} onClick={() => onMove(index, index + 1)} className="text-xs text-slate-500 disabled:opacity-20" aria-label={`Đưa ${label} sang phải`}>→</AdminButton>
            </div>
            {renderAction && <div className="absolute left-1 top-1">{renderAction(item)}</div>}
            <AdminButton variant="contextual" density="compact"
                type="button"
                onClick={() => { onPreviewClose(); onRemove(getItemKey(item)); }}
                className="absolute right-1 top-1 rounded-full bg-black/80 px-2 py-0.5 text-[11px] text-white"
                aria-label={`Xóa ${label}`}
            >
                X
            </AdminButton>
        </div>
    );
}

function SelectedStrip({
    renderAction,
    items,
    onRemove,
    onReorder,
    onPreview,
    onPreviewClose,
    title = "Ảnh sẽ lưu cho watch",
    description = "Kéo thả để sắp xếp. Ảnh số 1 sẽ xuất hiện khi khách rê chuột lên card storefront.",
}: {
    renderAction?: (item: PickedMediaItem) => React.ReactNode;
    items: PickedMediaItem[];
    onRemove: (key: string) => void;
    onReorder: (items: PickedMediaItem[]) => void;
    onPreview: (item: PickedMediaItem) => void;
    onPreviewClose: () => void;
    title?: string;
    description?: string;
}) {
    const [draggedKey, setDraggedKey] = React.useState<string | null>(null);
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

    const moveItem = React.useCallback((fromIndex: number, toIndex: number) => {
        if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || toIndex >= items.length) return;
        const next = [...items];
        const [moved] = next.splice(fromIndex, 1);
        if (!moved) return;
        next.splice(toIndex, 0, moved);
        onReorder(next);
    }, [items, onReorder]);

    const handleDragStart = React.useCallback((event: DragStartEvent) => {
        setDraggedKey(String(event.active.id));
    }, []);

    const handleDragEnd = React.useCallback((event: DragEndEvent) => {
        setDraggedKey(null);
        if (!event.over || event.active.id === event.over.id) return;
        const fromIndex = items.findIndex((item) => item.key === event.active.id);
        const toIndex = items.findIndex((item) => item.key === event.over?.id);
        if (fromIndex < 0 || toIndex < 0) return;
        onReorder(arrayMove(items, fromIndex, toIndex));
    }, [items, onReorder]);

    const draggedItem = items.find((item) => item.key === draggedKey) ?? null;

    return (
        <div className="space-y-3">
            <div>
                <div className="text-sm font-medium text-slate-700">{title}</div>
                <div className="mt-1 text-xs text-slate-500">{description}</div>
            </div>

            {items.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
                    Chưa có ảnh nào được chọn để lưu.
                </div>
            ) : (
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={handleDragStart} onDragCancel={() => setDraggedKey(null)} onDragEnd={handleDragEnd}>
                    <SortableContext items={items.map((item) => item.key)} strategy={rectSortingStrategy}>
                        <div className="flex flex-wrap gap-3">
                            {items.map((item, index) => (
                                <SortableGalleryCard renderAction={renderAction} key={item.key} item={item} index={index} itemCount={items.length} onRemove={onRemove} onMove={moveItem} onPreview={onPreview} onPreviewClose={onPreviewClose} />
                            ))}
                        </div>
                    </SortableContext>
                    <DragOverlay dropAnimation={{ duration: 220, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" }}>
                        {draggedItem ? (
                            <div className="h-28 w-24 rotate-2 overflow-hidden rounded-2xl border-2 border-blue-500 bg-white shadow-2xl">
                                <img src={getImageSrc(draggedItem)} alt="" className="h-full w-full object-cover" />
                            </div>
                        ) : null}
                    </DragOverlay>
                </DndContext>
            )}
        </div>
    );
}

export default function MediaPickerMulti({
    chosenValue = [],
    selectedValue = [],
    onChosenChange,
    onSelectedChange,
    profile = "inline",
    audienceSegment,
    maxFinalSelection,
    title,
    description,
    selectedTitle,
    selectedDescription,
    renderSelectedImageAction,
    contextImage,
    toolbarActions,
    compactActions = false,
    browserPresentation = "dialog",
    onRecycleChosen,
    onDeleteChosen,
    hideSelectedFromChosen = false,
    chosenCollapsed = false,
    onChosenCollapsedChange,
    onReturnChosen,
    onMoveToPost,
}: Props) {
    const [open, setOpen] = React.useState(false);
    const [preview, setPreview] = React.useState<PreviewState>(null);
    const [managementSelectedKeys, setManagementSelectedKeys] = React.useState<Set<string>>(new Set());
    const [managementPending, setManagementPending] = React.useState(false);
    const chosenItems = React.useMemo(
        () => normalizeItems(chosenValue),
        [chosenValue]
    );

    const selectedItems = React.useMemo(
        () => normalizeItems(selectedValue),
        [selectedValue]
    );

    const selectedKeySet = React.useMemo(
        () => new Set(selectedItems.map((item) => item.key)),
        [selectedItems]
    );
    const visibleChosenItems = React.useMemo(
        () => hideSelectedFromChosen
            ? chosenItems.filter((item) => !selectedKeySet.has(item.key))
            : chosenItems,
        [chosenItems, hideSelectedFromChosen, selectedKeySet],
    );

    const handlePreview = React.useCallback((item: PickedMediaItem, items: PickedMediaItem[], source: "chosen" | "selected") => {
        const src = getImageSrc(item);
        if (!src) return;

        setPreview({
            items: [...items],
            activeKey: getItemKey(item),
            source,
        });
    }, []);

    const handlePreviewNavigate = React.useCallback((activeKey: string) => {
        setPreview((current) => current ? { ...current, activeKey } : null);
    }, []);

    const handlePreviewClose = React.useCallback(() => {
        setPreview(null);
    }, []);

    const handleDialogSubmit = React.useCallback(
        (keys: string[]) => {
            const pickedItems = keys.map((key) => toPickedItem(key));

            const nextChosen = dedupeItems([
                ...chosenItems,
                ...pickedItems,
            ]);

            onChosenChange(nextChosen);
            setOpen(false);
        },
        [chosenItems, onChosenChange]
    );

    const handleToggleSelect = React.useCallback(
        (item: PickedMediaItem) => {
            const exists = selectedKeySet.has(item.key);

            if (exists) {
                onSelectedChange(
                    selectedItems.filter((x) => x.key !== item.key)
                );

                return;
            }

            const next = dedupeItems([...selectedItems, item]);

            if (
                typeof maxFinalSelection === "number" &&
                next.length > maxFinalSelection
            ) {
                window.alert(
                    `Chỉ được lưu tối đa ${maxFinalSelection} ảnh gallery.`
                );

                return;
            }

            onSelectedChange(next);
        },
        [
            maxFinalSelection,
            onSelectedChange,
            selectedItems,
            selectedKeySet,
        ]
    );
    const handlePreviewToggleSelection = React.useCallback((item: PickedMediaItem, source: "chosen" | "selected") => {
        handleToggleSelect(item);
        setPreview((current) => {
            if (!current) return null;
            const nextItems = current.items.filter((candidate) => getItemKey(candidate) !== getItemKey(item));
            if (!nextItems.length) return null;
            const currentIndex = current.items.findIndex((candidate) => getItemKey(candidate) === getItemKey(item));
            const nextItem = nextItems[Math.min(Math.max(currentIndex, 0), nextItems.length - 1)];
            return nextItem ? { items: nextItems, activeKey: getItemKey(nextItem), source } : null;
        });
    }, [handleToggleSelect]);
    const handleRemoveChosen = React.useCallback(
        (key: string) => {
            setPreview(null);

            const normalizedKey = String(key ?? "").trim();

            const isSelected = selectedItems.some(
                (item) => getItemKey(item) === normalizedKey,
            );

            const nextChosen = chosenItems.filter(
                (item) => getItemKey(item) !== normalizedKey,
            );

            const nextSelected = selectedItems.filter(
                (item) => getItemKey(item) !== normalizedKey,
            );

            if (isSelected) {
                onSelectedChange(nextSelected);
            }

            onChosenChange(nextChosen);
        },
        [chosenItems, selectedItems, onChosenChange, onSelectedChange],
    );
    const handleRemoveSelected = React.useCallback(
        (key: string) => {
            setPreview(null);

            const normalizedKey = String(key ?? "").trim();

            onSelectedChange(
                selectedItems.filter(
                    (item) => getItemKey(item) !== normalizedKey,
                ),
            );
        },
        [onSelectedChange, selectedItems],
    );
    const managementEnabled = Boolean(onMoveToPost || onReturnChosen || onRecycleChosen || onDeleteChosen);
    const manageableKeySet = React.useMemo(() => {
        const activeKeys = new Set(selectedItems.map((item) => item.key));
        return new Set(chosenItems.map((item) => item.key).filter((key) => !activeKeys.has(key)));
    }, [chosenItems, selectedItems]);
    React.useEffect(() => {
        setManagementSelectedKeys((current) => {
            const next = new Set(Array.from(current).filter((key) => manageableKeySet.has(key)));
            return next.size === current.size ? current : next;
        });
    }, [manageableKeySet]);
    const handleToggleManagement = React.useCallback((key: string) => {
        if (!manageableKeySet.has(key)) return;
        setManagementSelectedKeys((current) => {
            const next = new Set(current);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    }, [manageableKeySet]);
    const handleDisposition = React.useCallback(async (
        disposition: "MOVE_TO_POST" | "RETURN_TO_NAS" | "RECYCLE" | "DELETE",
    ) => {
        const keys = Array.from(managementSelectedKeys).filter((key) => manageableKeySet.has(key));
        if (!keys.length || managementPending) return;
        if (disposition === "MOVE_TO_POST" && !window.confirm(`Đưa ${keys.length} ảnh sang một Media Post mới?`)) return;
        if (disposition === "DELETE" && !window.confirm(`Xóa vĩnh viễn ${keys.length} ảnh? Thao tác này không thể hoàn tác.`)) return;
        const handler = disposition === "MOVE_TO_POST"
            ? onMoveToPost
            : disposition === "RETURN_TO_NAS"
              ? onReturnChosen
            : disposition === "RECYCLE"
                ? onRecycleChosen
                : onDeleteChosen;
        if (!handler) return;
        setManagementPending(true);
        try {
            const succeededKeys = await handler(keys);
            const succeeded = new Set(succeededKeys);
            onChosenChange(chosenItems.filter((item) => !succeeded.has(item.key)));
            setManagementSelectedKeys((current) => new Set(
                Array.from(current).filter((key) => !succeeded.has(key)),
            ));
        } catch (error) {
            window.alert(error instanceof Error ? error.message : "Không thể xử lý ảnh trong kho tạm.");
        } finally {
            setManagementPending(false);
        }
    }, [chosenItems, manageableKeySet, managementPending, managementSelectedKeys, onChosenChange, onDeleteChosen, onMoveToPost, onRecycleChosen, onReturnChosen]);
    return (
        <div className="space-y-4">
            <ImagePreviewDialog
                preview={preview}
                onClose={handlePreviewClose}
                onNavigate={handlePreviewNavigate}
                onToggleSelection={handlePreviewToggleSelection}
            />

            {(title || description) ? (
                <div className="space-y-1">
                    {title ? (
                        <div className="text-sm font-semibold text-slate-900">
                            {title}
                        </div>
                    ) : null}

                    {description ? (
                        <div className="text-sm text-slate-500">
                            {description}
                        </div>
                    ) : null}
                </div>
            ) : null}

            <div role="group" aria-label="Công cụ ảnh" className={compactActions ? "flex min-w-0 flex-wrap items-center gap-2" : "flex min-w-0 flex-wrap items-center gap-2 border-b border-slate-100 pb-3"}>
                <AdminButton variant={compactActions ? "quiet" : "secondary"} density="compact" iconOnly={compactActions} shape={compactActions ? "circle" : undefined} aria-label="Chọn ảnh từ kho" title="Chọn ảnh từ kho" type="button" onClick={() => setOpen(true)}>
                    {compactActions ? <Images size={16}/> : "Chọn ảnh từ kho"}
                </AdminButton>
                {toolbarActions}
                <span className="text-xs tabular-nums text-slate-500 sm:ml-auto">
                    Kho tạm: {visibleChosenItems.length} ảnh · Sẽ lưu: {typeof maxFinalSelection === "number" && maxFinalSelection > 0 ? `${selectedItems.length}/${maxFinalSelection}` : selectedItems.length}
                </span>
            </div>

            {managementEnabled && managementSelectedKeys.size > 0 ? (
                <div role="group" aria-label="Thao tác ảnh đã chọn" className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-3">
                    <span className="text-xs font-medium text-slate-600">Đã chọn {managementSelectedKeys.size} ảnh</span>
                    {onMoveToPost ? (
                        <AdminButton variant="quiet" density="compact" type="button" disabled={!managementSelectedKeys.size || managementPending} onClick={() => void handleDisposition("MOVE_TO_POST")}>
                            Chuyển sang bài đăng
                        </AdminButton>
                    ) : null}
                    {onReturnChosen ? (
                        <AdminButton variant="quiet" density="compact" type="button" disabled={!managementSelectedKeys.size || managementPending} onClick={() => void handleDisposition("RETURN_TO_NAS")}>
                            Trả về kho
                        </AdminButton>
                    ) : null}
                    {onRecycleChosen ? (
                        <AdminButton variant="quiet" density="compact" type="button" disabled={!managementSelectedKeys.size || managementPending} onClick={() => void handleDisposition("RECYCLE")}>
                            Đưa vào thùng rác
                        </AdminButton>
                    ) : null}
                    {onDeleteChosen ? (
                        <AdminButton variant="danger" density="compact" type="button" disabled={!managementSelectedKeys.size || managementPending} onClick={() => void handleDisposition("DELETE")}>
                            Xóa vĩnh viễn
                        </AdminButton>
                    ) : null}
                    <AdminButton variant="quiet" density="compact" type="button" disabled={managementPending} onClick={() => setManagementSelectedKeys(new Set())}>Bỏ chọn</AdminButton>
                </div>
            ) : null}

            {browserPresentation === "inline" ? (
                <MediaBrowserDialog
                    open={open}
                    onClose={() => setOpen(false)}
                    profile={profile}
                    audienceSegment={audienceSegment}
                    selectionMode="multiple"
                    selectedKeys={chosenItems.map((item) => item.key)}
                    disabledKeys={[
                        ...chosenItems.map((item) => item.key),
                        ...selectedItems.map((item) => item.key),
                    ]}
                    onSubmit={handleDialogSubmit}
                    submitLabel="Xác nhận ảnh đã chọn"
                    contextImage={contextImage}
                    enableRecycle={false}
                    presentation="inline"
                />
            ) : null}

            <ChosenGrid
                collapsed={chosenCollapsed}
                onCollapsedChange={onChosenCollapsedChange}
                items={visibleChosenItems}
                selectedItems={selectedItems}
                onToggleSelect={handleToggleSelect}
                onRemoveChosen={handleRemoveChosen}
                maxFinalSelection={maxFinalSelection}
                onPreview={(item) => handlePreview(item, visibleChosenItems, "chosen")}
                onPreviewClose={handlePreviewClose}
                managementSelectedKeys={managementSelectedKeys}
                onToggleManagement={handleToggleManagement}
                managementEnabled={managementEnabled}
            />

            <SelectedStrip
                renderAction={renderSelectedImageAction}
                items={selectedItems}
                onRemove={handleRemoveSelected}
                onReorder={onSelectedChange}
                onPreview={(item) => handlePreview(item, selectedItems, "selected")}
                onPreviewClose={handlePreviewClose}
                title={selectedTitle}
                description={selectedDescription}
            />

            {browserPresentation === "dialog" ? <MediaBrowserDialog
                open={open}
                onClose={() => setOpen(false)}
                profile={profile}
                audienceSegment={audienceSegment}
                selectionMode="multiple"
                selectedKeys={chosenItems.map((item) => item.key)}
                disabledKeys={[
                    ...chosenItems.map((item) => item.key),
                    ...selectedItems.map((item) => item.key),
                ]}
                onSubmit={handleDialogSubmit}
                submitLabel="Xác nhận ảnh đã chọn"
                contextImage={contextImage}
                enableRecycle={false}
                presentation={browserPresentation}
            /> : null}
        </div>
    );
}
