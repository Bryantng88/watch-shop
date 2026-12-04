"use client";

import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import type { MouseEventHandler } from "react";
import {
    AlertCircle,
    BadgeCheck,
    Check,
    CircleDot,
    Clock3,
    Handshake,
    ImageIcon,
    Lock,
    Send,
    ShoppingCart,
    Wrench,
} from "lucide-react";

import { ADMIN_UI_FOUNDATION as F } from "../admin-design-contract/admin-ui.foundation";
import { cn } from "@/lib/utils";

export type VisualStatusTone = "slate" | "blue" | "emerald" | "amber" | "orange" | "rose" | "violet";
export type VisualStatusIcon =
    | "image"
    | "success"
    | "warning"
    | "service"
    | "waiting"
    | "neutral"
    | "sale"
    | "reserved"
    | "consignment"
    | "published";

const TONE_CLASSES: Record<VisualStatusTone, { icon: string; detail: string }> = {
    slate: { icon: "border-slate-200 bg-slate-50 text-slate-400", detail: "text-slate-400" },
    blue: { icon: "border-blue-200 bg-blue-50 text-blue-600", detail: "text-blue-600" },
    emerald: { icon: "border-emerald-200 bg-emerald-50 text-emerald-600", detail: "text-emerald-600" },
    amber: { icon: "border-amber-200 bg-amber-50 text-amber-600", detail: "text-amber-600" },
    orange: { icon: "border-orange-200 bg-orange-50 text-orange-600", detail: "text-orange-600" },
    rose: { icon: "border-rose-200 bg-rose-50 text-rose-600", detail: "text-rose-600" },
    violet: { icon: "border-violet-200 bg-violet-50 text-violet-600", detail: "text-violet-600" },
};

const EMPHASIZED_TEXT: Record<VisualStatusTone, string> = {
    slate: "text-slate-700", blue: "text-blue-700", emerald: "text-emerald-700",
    amber: "text-amber-800", orange: "text-orange-700", rose: "text-rose-700", violet: "text-violet-700",
};

const BADGE_TONES: Record<VisualStatusTone, string> = {
    slate: "bg-slate-100 text-slate-700", blue: "bg-blue-50 text-blue-700",
    emerald: "bg-emerald-50 text-emerald-700", amber: "bg-amber-50 text-amber-800",
    orange: "bg-orange-50 text-orange-700", rose: "bg-rose-50 text-rose-700",
    violet: "bg-violet-50 text-violet-700",
};

const ICONS = {
    image: ImageIcon,
    success: BadgeCheck,
    warning: AlertCircle,
    service: Wrench,
    waiting: Clock3,
    neutral: CircleDot,
    sale: ShoppingCart,
    reserved: Lock,
    consignment: Handshake,
    published: Send,
} satisfies Record<VisualStatusIcon, typeof Check>;

type Props = {
    label: string;
    detail?: string | null;
    tone?: VisualStatusTone;
    icon?: VisualStatusIcon;
    onClick?: MouseEventHandler<HTMLButtonElement>;
    title?: string;
    className?: string;
    detailClassName?: string;
    singleLine?: boolean;
    iconOnly?: boolean;
    variant?: "default" | "inline" | "emphasized" | "badge" | "dot";
    indicator?: boolean;
    category?: string;
    completed?: boolean;
};

export function VisualStatusSignal({
    label,
    detail,
    tone = "slate",
    icon = "neutral",
    onClick,
    title,
    className,
    detailClassName,
    singleLine = false,
    iconOnly = false,
    variant = "default",
    indicator = true,
    category,
    completed = false,
}: Props) {
    const Icon = ICONS[icon];
    const styles = TONE_CLASSES[tone];
    if (completed) {
        const titleText = title ?? [category, label, detail].filter(Boolean).join(" · ");
        const quietClass = cn("inline-flex min-w-0 items-center gap-1.5 text-xs font-medium leading-5 text-slate-500", className);
        const text = <>{variant === "dot" && <span aria-hidden="true" className="shrink-0" style={{ width: F.badge.dotSize, height: F.badge.dotSize }} />}{category && <span className="w-12 shrink-0 font-normal">{category}</span>}<span>{label}</span></>;
        return onClick
            ? <AdminButton variant="contextual" type="button" title={titleText} aria-label={titleText} onClick={onClick} className={cn(quietClass, "hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400 [@media(pointer:coarse)]:min-h-11")}>{text}</AdminButton>
            : <span title={titleText} className={quietClass}>{text}</span>;
    }
    if (variant === "dot") {
        const titleText = title ?? [category, label, detail].filter(Boolean).join(" · ");
        // List success is deliberately quiet; only outstanding work draws attention.
        const completed = tone === "emerald";
        const dotColor = ({ slate: F.colors.neutralDot, blue: F.colors.focusLabel, emerald: F.colors.successDot, amber: F.colors.attentionDot, orange: F.colors.attentionDot, rose: F.colors.dangerDot, violet: F.colors.focusLabel })[tone];
        const line = <><span aria-hidden="true" className="shrink-0 rounded-full" style={{ width: F.badge.dotSize, height: F.badge.dotSize, backgroundColor: indicator && !completed ? dotColor : "transparent" }}/><span>{label}</span></>;
        const lineClass = cn("inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium leading-5", tone === "slate" || completed ? "text-slate-500" : EMPHASIZED_TEXT[tone], className);
        return onClick ? <AdminButton variant="contextual" onClick={onClick} title={titleText} className={cn(lineClass, "focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400")}>{line}</AdminButton> : <span title={titleText} className={lineClass}>{line}</span>;
    }
    if (variant === "badge") {
        const badgeClass = cn("inline-flex min-h-6 items-center whitespace-nowrap rounded-md px-2 py-1 text-xs font-semibold leading-4", BADGE_TONES[tone], className);
        const titleText = title ?? [category, label, detail].filter(Boolean).join(" · ");
        return onClick
            ? <AdminButton variant="contextual" type="button" onClick={onClick} title={titleText} className={badgeClass}>{label}</AdminButton>
            : <span title={titleText} className={badgeClass}>{label}</span>;
    }
    if (variant === "inline" || variant === "emphasized") {
        const emphasized = variant === "emphasized";
        const titleText = [category, label, detail].filter(Boolean).join(" · ");
        const line = <><Icon aria-hidden="true" className={cn("h-3.5 w-3.5 shrink-0", emphasized ? "text-current" : styles.detail)} strokeWidth={emphasized ? 2 : 1.75} />{category && <span className="w-12 shrink-0 text-xs font-normal text-slate-500">{category}</span>}<span className={cn("min-w-0 truncate text-xs leading-5", emphasized ? "font-semibold text-current" : "font-medium text-slate-700")}>{label}</span></>;
        const lineClass = cn("flex min-w-0 max-w-full items-center gap-1.5 rounded text-left", emphasized && EMPHASIZED_TEXT[tone]);
        return onClick ? <AdminButton variant="contextual" type="button" onClick={onClick} aria-label={titleText} title={titleText} className={cn(lineClass,"hover:text-blue-700 hover:underline [@media(pointer:coarse)]:min-h-11",className)}>{line}</AdminButton> : <span title={titleText} className={cn(lineClass,className)}>{line}</span>;
    }
    const content = (
        <>
            <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg border", styles.icon)}>
                <Icon aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
            </span>
            <span className={cn("min-w-0 text-left", iconOnly && "sr-only")}>
                <span className="block truncate text-[13px] font-semibold leading-5 text-slate-800">{label}</span>
                {!singleLine && detail ? <span className={cn("block truncate text-[11px] font-medium leading-4", styles.detail, detailClassName)}>{detail}</span> : null}
            </span>
        </>
    );
    const rootClassName = cn(
        "group inline-flex min-w-[160px] max-w-[210px] items-center gap-2.5 rounded-lg",
        onClick && "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2",
        singleLine && !iconOnly && "min-w-[130px]",
        iconOnly && "min-w-0 max-w-none",
        className,
    );
    const resolvedTitle = title ?? [label, detail].filter(Boolean).join(" · ");

    if (onClick) {
        return <AdminButton variant="contextual" type="button" onClick={onClick} className={rootClassName} title={resolvedTitle}>{content}</AdminButton>;
    }

    return <span className={rootClassName} title={resolvedTitle}>{content}</span>;
}
