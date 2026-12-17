"use client";

import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
    CheckCircle2,
    ArrowLeft,
    Eye,
    PenLine,
    Send,
    Loader2,
} from "lucide-react";

type Props = {
    open: boolean;
    title?: string;
    message?: string;
    detailHref: string;
    fallbackBackHref?: string;

    continueLabel?: string;
    continueIcon?: "edit" | "send";

    onContinue: () => void | Promise<void>;
};

export default function AfterSaveDialog({
    open,
    title = "Đã lưu thành công",
    message = "Bạn muốn tiếp tục chỉnh sửa hay điều hướng sang màn hình khác?",
    detailHref,
    fallbackBackHref = "/admin/watches",
    continueLabel = "Chỉnh tiếp",
    continueIcon = "edit",
    onContinue,
}: Props) {
    const router = useRouter();
    const [pending, setPending] = useState(false);

    if (!open) return null;

    const ContinueIcon = continueIcon === "send" ? Send : PenLine;

    async function handleContinue() {
        if (pending) return;

        try {
            setPending(true);
            await onContinue();
        } finally {
            setPending(false);
        }
    }

    return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/40 p-4">
            <div data-admin-keep-border className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
                <div className="flex items-start gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                        <CheckCircle2 className="h-6 w-6" />
                    </div>

                    <div className="min-w-0 flex-1">
                        <h2 className="text-lg font-semibold text-slate-950">
                            {title}
                        </h2>
                        <p className="mt-1 text-sm leading-6 text-slate-500">
                            {message}
                        </p>
                    </div>
                </div>

                <div className="mt-6 grid gap-3 sm:grid-cols-3">
                    <AdminButton variant="contextual"
                        type="button"
                        onClick={handleContinue}
                        disabled={pending}
                        className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        {pending ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                            <ContinueIcon className="h-4 w-4" />
                        )}
                        {continueLabel}
                    </AdminButton>

                    <AdminButton variant="contextual"
                        type="button"
                        disabled={pending}
                        onClick={() => {
                            if (window.history.length > 1) {
                                router.back();
                            } else {
                                router.push(fallbackBackHref);
                            }
                        }}
                        className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Quay lại
                    </AdminButton>

                    <AdminButton variant="contextual"
                        type="button"
                        disabled={pending}
                        onClick={() => router.push(detailHref)}
                        className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-950 px-4 py-3 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        <Eye className="h-4 w-4" />
                        Xem detail
                    </AdminButton>
                </div>
            </div>
        </div>
    );
}
