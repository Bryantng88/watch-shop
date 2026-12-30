"use client";

import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Check, Loader2, Plus, Search, X } from "lucide-react";
import {
    createQuickBrand,
    searchBrandOptions,
} from "../../client/form/watch-brand.actions";
import { useNotify } from "@/domains/shared/feedback/AppToastProvider";
import { Button, FieldLabel, Input } from "./shared";

type BrandOption = {
    id: string;
    name: string;
    slug?: string | null;
};

type Props = {
    value: string;
    brands: BrandOption[];
    suggestedName?: string;
    onBrandsChange: (brands: BrandOption[]) => void;
    onChange: (brandId: string) => void;
    onSuggestionHandled?: () => void;
    required?: boolean;
    controlId?: string;
    error?: string;
};

function mergeBrands(current: BrandOption[], incoming: BrandOption[]) {
    const byId = new Map<string, BrandOption>();

    for (const item of [...current, ...incoming]) {
        if (!item?.id) continue;
        byId.set(item.id, item);
    }

    return Array.from(byId.values()).sort((a, b) =>
        a.name.localeCompare(b.name),
    );
}

function errorMessage(error: unknown, fallback: string) {
    return error instanceof Error ? error.message : fallback;
}

export default function WatchBrandField({
    value,
    brands,
    suggestedName = "",
    onBrandsChange,
    onChange,
    onSuggestionHandled,
    required = false,
    controlId,
    error,
}: Props) {
    const notify = useNotify();
    const wrapperRef = useRef<HTMLDivElement | null>(null);
    const [open, setOpen] = useState(false);
    const [creating, setCreating] = useState(false);
    const [name, setName] = useState("");
    const [query, setQuery] = useState("");
    const [results, setResults] = useState<BrandOption[]>([]);
    const [searchPending, startSearchTransition] = useTransition();
    const [createPending, startCreateTransition] = useTransition();

    const selectedBrand = useMemo(
        () => brands.find((brand) => brand.id === value) ?? null,
        [brands, value],
    );

    const visibleOptions = useMemo(() => {
        const cleanQuery = query.trim();
        const selected = selectedBrand ? [selectedBrand] : [];
        const source = cleanQuery ? mergeBrands(selected, results) : brands;

        return source.slice(0, cleanQuery ? 50 : 30);
    }, [brands, query, results, selectedBrand]);

    useEffect(() => {
        if (!open) return;

        const timeoutId = window.setTimeout(() => {
            startSearchTransition(async () => {
                try {
                    const next = await searchBrandOptions(query);
                    setResults(next);
                } catch (error) {
                    notify.error({
                        title: "Không thể tải brand",
                        message: errorMessage(error, "Có lỗi xảy ra khi tìm brand."),
                    });
                }
            });
        }, 180);

        return () => window.clearTimeout(timeoutId);
    }, [notify, open, query]);

    useEffect(() => {
        if (!open) return;

        const onPointerDown = (event: PointerEvent) => {
            const target = event.target as Node | null;
            if (target && wrapperRef.current?.contains(target)) return;
            setOpen(false);
        };

        document.addEventListener("pointerdown", onPointerDown);
        return () => document.removeEventListener("pointerdown", onPointerDown);
    }, [open]);

    const handleSelect = (brand: BrandOption) => {
        onBrandsChange(mergeBrands(brands, [brand]));
        onChange(brand.id);
        setQuery("");
        setOpen(false);
    };

    const handleCreate = (suggestedBrandName?: string) => {
        const cleanName = (suggestedBrandName ?? name).trim();
        if (!cleanName) return;

        startCreateTransition(async () => {
            try {
                const brand = await createQuickBrand(cleanName);
                onBrandsChange(mergeBrands(brands, [brand]));
                onChange(brand.id);
                setResults((prev) => mergeBrands(prev, [brand]));
                setName("");
                setCreating(false);
                setQuery("");
                setOpen(false);
                onSuggestionHandled?.();
                notify.success({
                    title: brand.created ? "Đã tạo brand" : "Đã tìm thấy brand",
                    message: brand.created
                        ? `Brand ${brand.name} đã được tạo và chọn cho watch này.`
                        : `Brand ${brand.name} đã tồn tại và được chọn cho watch này.`,
                });
            } catch (error) {
                notify.error({
                    title: "Không thể tạo brand",
                    message: errorMessage(error, "Có lỗi xảy ra khi tạo brand."),
                });
            }
        });
    };

    return (
        <div ref={wrapperRef} className="relative">
            <div className="flex items-center justify-between gap-3">
                <FieldLabel required={required} htmlFor={controlId}>Brand</FieldLabel>

                {!creating ? (
                    <AdminButton variant="contextual" density="compact"
                        type="button"
                        onClick={() => {
                            setCreating(true);
                            setOpen(false);
                        }}
                        className="mb-1 inline-flex min-h-8 [@media(pointer:coarse)]:min-h-11 items-center gap-1 rounded text-xs font-medium text-slate-500 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        Brand mới
                    </AdminButton>
                ) : null}
            </div>

            <AdminButton variant="contextual"
                id={controlId}
                type="button"
                aria-label="Chọn brand"
                aria-invalid={Boolean(error) || undefined}
                aria-describedby={error ? `${controlId}-error` : required ? `${controlId}-required` : undefined}
                aria-expanded={open}
                onClick={() => setOpen((prev) => !prev)}
                className="flex h-10 w-full items-center justify-between gap-2 border-0 border-b border-slate-200 bg-transparent px-0 text-left text-sm text-slate-900 outline-none transition hover:border-slate-400 focus-visible:border-blue-500 focus-visible:ring-0 [@media(pointer:coarse)]:min-h-11"
            >
                <span className={selectedBrand ? "" : "text-slate-400"}>
                    {selectedBrand?.name ?? "Chọn brand"}
                </span>
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
            </AdminButton>
            {required && <span id={`${controlId}-required`} className="sr-only">Bắt buộc để hoàn tất mục Thông tin.</span>}
            {error && <p id={`${controlId}-error`} className="mt-1 text-xs text-rose-700">{error}</p>}

            {!value && suggestedName.trim() ? (
                <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-3">
                    <div className="text-xs font-medium text-amber-700">
                        AI nhận diện Brand
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                            {suggestedName.trim()}
                        </span>
                        <Button
                            variant="outline"
                            type="button"
                            disabled={createPending}
                            onClick={() => handleCreate(suggestedName)}
                        >
                            <Plus className="mr-1.5 h-4 w-4" />
                            Chọn / tạo Brand
                        </Button>
                    </div>
                    <div className="mt-1 text-xs text-amber-700/80">
                        Hệ thống sẽ chọn Brand có sẵn nếu trùng tên, chỉ tạo mới khi chưa tồn tại.
                    </div>
                </div>
            ) : null}

            {open ? (
                <div className="absolute left-0 right-0 z-30 mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                    <div className="border-b border-slate-100 px-3 py-2">
                        <Input
                            autoFocus
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder="Tìm brand..."
                        />
                    </div>

                    <div className="max-h-64 overflow-y-auto py-1">
                        {searchPending ? (
                            <div className="flex items-center gap-2 px-3 py-3 text-sm text-slate-500">
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Đang tải brand...
                            </div>
                        ) : visibleOptions.length ? (
                            visibleOptions.map((brand) => {
                                const selected = brand.id === value;

                                return (
                                    <AdminButton variant="contextual"
                                        key={brand.id}
                                        type="button"
                                        onClick={() => handleSelect(brand)}
                                        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                                    >
                                        <span className="truncate">{brand.name}</span>
                                        {selected ? (
                                            <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                                        ) : null}
                                    </AdminButton>
                                );
                            })
                        ) : (
                            <div className="px-3 py-3 text-sm text-slate-500">
                                Không tìm thấy brand phù hợp.
                            </div>
                        )}
                    </div>
                </div>
            ) : null}

            {creating ? (
                <div className="mt-3 rounded-2xl bg-indigo-50/60 p-3 ring-1 ring-inset ring-indigo-100">
                    <div className="flex items-end gap-2">
                        <div className="min-w-0 flex-1">
                            <FieldLabel>Tên brand mới</FieldLabel>
                            <Input
                                value={name}
                                onChange={(event) => setName(event.target.value)}
                                placeholder="Ví dụ: Universal Genève"
                            />
                        </div>

                        <Button
                            variant="outline"
                            type="button"
                            disabled={createPending || !name.trim()}
                            onClick={() => handleCreate()}
                        >
                            {createPending ? "Đang thêm" : "Thêm"}
                        </Button>

                        <AdminButton iconOnly variant="secondary"
                            type="button"
                            onClick={() => {
                                setName("");
                                setCreating(false);
                            }}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white text-slate-500 ring-1 ring-inset ring-slate-200 hover:bg-slate-50"
                        >
                            <X className="h-4 w-4" />
                        </AdminButton>
                    </div>
                </div>
            ) : null}
        </div>
    );
}
