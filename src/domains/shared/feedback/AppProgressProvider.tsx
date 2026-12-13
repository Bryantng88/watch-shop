"use client";

import { AdminButton, AdminDisclosureSummary } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import * as React from "react";
import { X } from "lucide-react";
import styles from "./AppProgressProvider.module.css";
import { ADMIN_UI_FOUNDATION as F } from "@/domains/shared/ui/admin-design-contract/admin-ui.foundation";

export type AppProgressStep = {
    id: string;
    label: string;
    detail?: string;
    status?: "pending" | "running" | "done" | "skipped" | "error";
};

type ProgressOptions = {
    title?: string;
    message?: string;
    percent?: number;
    steps?: AppProgressStep[];
    cancellable?: boolean;
    cancelLabel?: string;
    onCancel?: () => void;
};

type AppProgressApi = {
    show: (options?: ProgressOptions) => void;
    update: (options?: ProgressOptions) => void;
    hide: () => void;
};

type ProgressState = {
    open: boolean;
    title?: string;
    message?: string;
    percent?: number;
    steps: AppProgressStep[];
    cancellable: boolean;
    cancelLabel: string;
    onCancel?: () => void;
};

const AppProgressContext = React.createContext<AppProgressApi | null>(null);

export function AppProgressProvider({
    children,
}: {
    children: React.ReactNode;
}) {
    const [state, setState] = React.useState<ProgressState>({
        open: false,
        title: "",
        message: "",
        percent: undefined,
        steps: [],
        cancellable: false,
        cancelLabel: "Hủy",
    });

    const show = React.useCallback((options?: ProgressOptions) => {
        setState({
            open: true,
            title: options?.title ?? "Đang xử lý",
            message: options?.message ?? "Vui lòng chờ trong giây lát",
            percent: options?.percent,
            steps: options?.steps ?? [],
            cancellable: options?.cancellable ?? false,
            cancelLabel: options?.cancelLabel ?? "Hủy",
            onCancel: options?.onCancel,
        });
    }, []);

    const update = React.useCallback((options?: ProgressOptions) => {
        setState((prev) => ({
            ...prev,
            open: true,
            title: options?.title ?? prev.title,
            message: options?.message ?? prev.message,
            percent: options?.percent ?? prev.percent,
            steps: options?.steps ?? prev.steps,
            cancellable: options?.cancellable ?? prev.cancellable,
            cancelLabel: options?.cancelLabel ?? prev.cancelLabel,
            onCancel: options?.onCancel ?? prev.onCancel,
        }));
    }, []);

    const hide = React.useCallback(() => {
        setState({
            open: false,
                title: "",
            message: "",
            percent: undefined,
            steps: [],
            cancellable: false,
            cancelLabel: "Hủy",
            onCancel: undefined,
        });
    }, []);

    const value = React.useMemo<AppProgressApi>(
        () => ({
            show,
            update,
            hide,
        }),
        [show, update, hide],
    );

    const cancel = React.useCallback(() => {
        state.onCancel?.();
        hide();
    }, [hide, state]);

    const rawPercent = state.percent ?? (state.steps.length
        ? state.steps.filter(step => step.status === "done" || step.status === "skipped").length / state.steps.length * 100
        : undefined);
    const linePercent = typeof rawPercent === "number" && Number.isFinite(rawPercent)
        ? Math.max(0, Math.min(100, Math.round(rawPercent))) : undefined;
    const hasError = state.steps.some(step => step.status === "error");
    const activeStep = state.steps.find(step => step.status === "error")
        ?? state.steps.find(step => step.status === "running");
    const stepLabels = { pending: "Chờ xử lý", running: "Đang xử lý", done: "Đã xong", skipped: "Bỏ qua", error: "Có lỗi" };

    return (
        <AppProgressContext.Provider value={value}>
            {children}

            {state.open ? (
                <div className="fixed inset-0 z-[1100] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-slate-950/35 backdrop-blur-[1px]" />
                    <div className="relative z-[1] w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
                        role="dialog" aria-modal="true" aria-label={state.title}>
                        <div className="flex items-center gap-4">
                            <div className="min-w-0">
                                <div className="text-base font-semibold text-slate-950">
                                    {state.title}
                                </div>
                                {state.message ? (
                                    <div className="mt-1 text-sm text-slate-500" role="status" aria-live="polite">
                                        {state.message}
                                    </div>
                                ) : null}
                            </div>

                            {state.cancellable ? (
                                <AdminButton variant="secondary" density="compact"
                                    type="button"
                                    onClick={cancel}
                                    className="ml-auto inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                                >
                                    <X className="h-4 w-4" />
                                    {state.cancelLabel}
                                </AdminButton>
                            ) : null}
                        </div>

                        <div className="mt-4" role="progressbar" aria-label={state.title}
                            aria-valuemin={0} aria-valuemax={100} aria-valuenow={linePercent}
                            aria-valuetext={linePercent === undefined ? state.message : `${linePercent}% · ${state.message ?? ""}`}>
                            <div className="mb-2 flex items-center justify-between gap-3 text-xs text-slate-500" aria-hidden="true">
                                <span>Tiến độ xử lý</span>
                                <span className="font-medium tabular-nums text-slate-700">{linePercent === undefined ? "Đang xử lý…" : `${linePercent}%`}</span>
                            </div>
                            <div className={styles.track} style={{ background: F.colors.divider, "--progress-fill": F.progress.fill, "--progress-error": F.colors.danger } as React.CSSProperties}>
                                <div className={linePercent !== undefined || hasError ? styles.fill : styles.indeterminate}
                                    data-error={hasError || undefined}
                                    style={linePercent !== undefined ? { width: `${linePercent}%` } : undefined} />
                            </div>
                        </div>
                        {activeStep ? <p className={`mt-2 text-xs ${hasError ? "text-rose-700" : "text-slate-500"}`} role="status">
                            {activeStep.label}{hasError && activeStep.detail ? ` · ${activeStep.detail}` : ""}
                        </p> : null}
                        {state.steps.length ? <details className="mt-3 text-xs text-slate-500">
                            <AdminDisclosureSummary className="cursor-pointer rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400">Chi tiết xử lý ({state.steps.length})</AdminDisclosureSummary>
                            <ul className="mt-2 max-h-48 space-y-2 overflow-y-auto">
                                {state.steps.map(step => <li key={step.id} className={step.status === "error" ? "text-rose-700" : undefined}>
                                    <span className="font-medium">{step.label}</span> · {stepLabels[step.status ?? "pending"]}
                                    {step.detail ? <p className="mt-1">{step.detail}</p> : null}
                                </li>)}
                            </ul>
                        </details> : null}
                    </div>
                </div>
            ) : null}
        </AppProgressContext.Provider>
    );
}

export function useAppProgress() {
    const context = React.useContext(AppProgressContext);
    if (!context) {
        throw new Error("useAppProgress must be used inside <AppProgressProvider>");
    }
    return context;
}
