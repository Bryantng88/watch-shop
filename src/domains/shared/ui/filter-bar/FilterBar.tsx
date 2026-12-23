"use client";
import {AdminWorkspaceControls} from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceChrome";


import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bookmark, Filter, Search, SlidersHorizontal, Trash2, X } from "lucide-react";
import type {
    FilterBarField,
    FilterBarSearch,
    FilterBarValues,
} from "./filter-bar.types";

function valueOf(values: FilterBarValues, key: string) {
    return String(values[key] ?? "");
}

function labelFor(field: FilterBarField, value: string) {
    if (field.type === "text") return value;
    return field.options?.find((option) => option.value === value)?.label ?? value;
}

function activeFieldValue(field: FilterBarField, values: FilterBarValues) {
    const value = valueOf(values, field.key);
    const defaultValue = field.defaultValue ?? "";
    return value && value !== defaultValue ? value : "";
}

function SelectField({
    field,
    value,
    onChange,
}: {
    field: FilterBarField;
    value: string;
    onChange: (value: string) => void;
}) {
    const options = field.options ?? [];

    return (
        <select
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="h-11 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none transition focus:border-slate-400"
        >
            {options.map((option) => (
                <option key={option.value || "all"} value={option.value}>
                    {option.label}
                </option>
            ))}
        </select>
    );
}

function TextField({
    field,
    value,
    onChange,
    onApply,
}: {
    field: FilterBarField;
    value: string;
    onChange: (value: string) => void;
    onApply: () => void;
}) {
    return (
        <input
            value={value}
            enterKeyHint="search"
            inputMode={field.inputMode}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    event.currentTarget.blur();
                    onApply();
                }
            }}
            placeholder={field.placeholder ?? field.label}
            className="h-11 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-slate-400"
        />
    );
}

function FilterFieldControl({
    field,
    value,
    onChange,
    onApply,
}: {
    field: FilterBarField;
    value: string;
    onChange: (value: string) => void;
    onApply: () => void;
}) {
    if (field.type === "text") {
        return (
            <TextField
                field={field}
                value={value}
                onChange={onChange}
                onApply={onApply}
            />
        );
    }

    return (
        <SelectField
            field={field}
            value={value}
            onChange={onChange}
        />
    );
}

export default function FilterBar({
    values,
    total,
    visibleCount,
    search,
    primaryFields,
    advancedFields = [],
    sortField,
    onChange,
    onApply,
    onClearField,
    onClearAll,
    onSaveView,
    trailingActions,
    variant = "default",
}: {
    values: FilterBarValues;
    total?: number;
    visibleCount?: number;
    search?: FilterBarSearch;
    primaryFields: FilterBarField[];
    advancedFields?: FilterBarField[];
    sortField?: FilterBarField;
    onChange: (patch: FilterBarValues) => void;
    onApply: () => void;
    onClearField: (key: string) => void;
    onClearAll: () => void;
    onSaveView?: () => void;
    trailingActions?: ReactNode;
    variant?: "default" | "flat";
}) {
    const root = useRef<HTMLDivElement>(null);
    const [advancedOpen, setAdvancedOpen] = useState(false);
    useEffect(() => {
        if (!advancedOpen) return;
        const close = (event: PointerEvent) => { if (event.target instanceof Node && !root.current?.contains(event.target)) setAdvancedOpen(false); };
        const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); setAdvancedOpen(false); root.current?.querySelector<HTMLElement>('[aria-expanded]')?.focus(); } };
        document.addEventListener("pointerdown", close);
        document.addEventListener("keydown", escape, true);
        return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", escape, true); };
    }, [advancedOpen]);
    const activeFields = [...primaryFields, ...advancedFields].filter((field) =>
        activeFieldValue(field, values),
    );
    const activeCount = activeFields.length;
    const hasTotal = typeof total === "number" && Number.isFinite(total);
    const hasVisibleCount = typeof visibleCount === "number" && Number.isFinite(visibleCount);

    return (
        <AdminWorkspaceControls><div ref={root} data-workspace-filter data-admin-filter-bar={variant} className={variant === "flat" ? "bg-white py-3" : "rounded-t-xl border border-b-0 border-slate-200 bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.025)]"}>
            <div className={variant === "flat" ? "flex items-center gap-2" : "flex flex-col gap-3 sm:flex-row sm:items-center"}>
                {search ? (
                    <label className="relative block min-w-0 flex-1">
                        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                            enterKeyHint="search"
                            value={valueOf(values, search.key)}
                            onChange={(event) => onChange({ [search.key]: event.target.value })}
                            onKeyDown={(event) => {
                                if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                                    event.preventDefault();
                                    event.currentTarget.blur();
                                    onApply();
                                }
                            }}
                            placeholder={search.placeholder}
                            className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-400"
                        />
                    </label>
                ) : null}

                <AdminButton variant={variant === "flat" ? "quiet" : advancedOpen ? "primary" : "secondary"} iconOnly={variant === "flat"}
                    aria-label={`Bộ lọc${activeCount ? ` · ${activeCount} đang áp dụng` : ""}`} title="Bộ lọc"
                    type="button"
                    onClick={() => setAdvancedOpen((current) => !current)}
                    aria-expanded={advancedOpen}
                    className={variant === "flat" ? "relative" : `inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold transition ${advancedOpen ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white"}`}
                >
                    <Filter className="h-4 w-4" />
                    {variant === "flat" && activeCount > 0 && <span aria-hidden="true" className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-blue-600" />}
                    {variant !== "flat" && "Bộ lọc"}
                    {variant !== "flat" && activeCount ? (
                        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-slate-950 px-1.5 text-[11px] text-white">
                            {activeCount}
                        </span>
                    ) : null}
                </AdminButton>

                {trailingActions ? (
                    <div className="flex shrink-0 items-center justify-end gap-2">
                        {trailingActions}
                    </div>
                ) : null}
            </div>

            {advancedOpen ? (
                <div data-workspace-filter-panel data-admin-form-panel className="mt-3 grid grid-cols-1 gap-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3 md:grid-cols-2 xl:grid-cols-4">
                    {[...primaryFields, ...advancedFields].map((field) => (
                        <label key={field.key} className="flex min-w-0 flex-col gap-1">
                            <span className="text-xs font-semibold text-slate-500">
                                {field.label}
                            </span>
                            <FilterFieldControl
                                field={field}
                                value={valueOf(values, field.key)}
                                onChange={(value) => onChange({ [field.key]: value })}
                                onApply={onApply}
                            />
                        </label>
                    ))}
                    {sortField ? (
                        <label className="flex min-w-0 flex-col gap-1">
                            <span className="text-xs font-semibold text-slate-500">
                                {sortField.label}
                            </span>
                            <FilterFieldControl
                                field={sortField}
                                value={valueOf(values, sortField.key)}
                                onChange={(value) => onChange({ [sortField.key]: value })}
                                onApply={onApply}
                            />
                        </label>
                    ) : null}
                    <AdminButton variant="primary"
                        type="button"
                        onClick={() => {
                            root.current?.querySelector<HTMLInputElement>("input:focus")?.blur();
                            onApply();
                        }}
                        className="inline-flex h-11 items-center justify-center gap-2 self-end rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white transition hover:bg-slate-800"
                    >
                        <SlidersHorizontal className="h-4 w-4" />
                        Áp dụng
                    </AdminButton>
                    {onSaveView ? (
                        <AdminButton variant="secondary"
                            type="button"
                            onClick={onSaveView}
                            className="inline-flex h-11 items-center justify-center gap-2 self-end rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                        >
                            <Bookmark className="h-4 w-4" />
                            Lưu view
                        </AdminButton>
                    ) : null}
                </div>
            ) : null}

            {activeFields.length ? (
                <div data-workspace-filter-summary className="mt-4 flex flex-col gap-2 text-sm lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="mr-1 text-slate-500">Bộ lọc đang áp dụng</span>
                        {activeFields.map((field) => {
                            const value = activeFieldValue(field, values);
                            return (
                                <AdminButton variant="secondary" density="compact"
                                    key={field.key}
                                    type="button"
                                    onClick={() => onClearField(field.key)}
                                    className="inline-flex h-8 items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 transition hover:border-indigo-200"
                                >
                                    {field.label}: {labelFor(field, value)}
                                    <X className="h-3.5 w-3.5" />
                                </AdminButton>
                            );
                        })}
                        <AdminButton variant="secondary" density="compact"
                            type="button"
                            onClick={onClearAll}
                            className="inline-flex h-8 items-center gap-1 rounded-xl px-2 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                            Xóa tất cả
                        </AdminButton>
                    </div>

                    {hasTotal ? (
                        <div className="inline-flex h-8 shrink-0 items-center gap-2 self-start rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 lg:self-auto">
                            <span className="text-slate-500">Kết quả lọc</span>
                            <span className="text-slate-950">{total.toLocaleString("vi-VN")}</span>
                            {hasVisibleCount ? (
                                <span className="font-medium text-slate-400">
                                    đang hiển thị {visibleCount.toLocaleString("vi-VN")}
                                </span>
                            ) : null}
                        </div>
                    ) : null}
                </div>
            ) : null}
        </div></AdminWorkspaceControls>
    );
}
