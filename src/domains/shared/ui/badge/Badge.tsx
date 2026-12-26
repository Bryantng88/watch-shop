"use client";

import { cx } from "@/domains/shared/ui/form/fields";
import { ADMIN_UI_FOUNDATION as F } from "@/domains/shared/ui/admin-design-contract/admin-ui.foundation";

type Tone = "success" | "warning" | "muted" | "info";

export function Badge({
    children,
    tone = "muted",
    variant = "legacy",
}: {
    children: React.ReactNode;
    tone?: Tone;
    variant?: "legacy" | "status";
}) {
    if (variant === "status") {
        const colors = tone === "success" ? [F.colors.successSurface, F.colors.success]
            : tone === "warning" ? [F.colors.attentionSurface, F.colors.attention]
            : tone === "info" ? [F.colors.focusSurface, F.colors.focusLabel]
            : [F.colors.softSurface, F.colors.muted];
        return <span data-admin-status-badge style={{
            display: "inline-flex", alignItems: "center", minHeight: F.badge.minHeight,
            padding: `${F.badge.paddingY}px ${F.badge.paddingX}px`, gap: F.badge.gap,
            borderRadius: F.radius.badge, fontFamily: F.fontFamily,
            fontSize: F.typography.badge.size, lineHeight: `${F.typography.badge.lineHeight}px`,
            fontWeight: F.typography.badge.weight, background: colors[0], color: colors[1],
        }}>{children}</span>;
    }
    const toneClass =
        tone === "success"
            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
            : tone === "warning"
                ? "bg-amber-50 text-amber-700 ring-amber-200"
                : tone === "info"
                    ? "bg-blue-50 text-blue-700 ring-blue-200"
                    : "bg-slate-100 text-slate-700 ring-slate-200";

    return (
        <span
            className={cx(
                "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset",
                toneClass
            )}
        >
            {children}
        </span>
    );
}
