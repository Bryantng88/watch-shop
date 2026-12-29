import type { CSSProperties } from "react";
import { ADMIN_UI_FOUNDATION as F } from "../admin-design-contract/admin-ui.foundation";
import styles from "./ProgressMetric.module.css";
import { cn } from "@/lib/utils";

type ProgressMetricProps = {
  value: number;
  tone?: "default" | "neutral" | "success";
  numerator?: number;
  denominator?: number;
  caption?: string;
  /** Optional fraction percentage for task/operation rows; accessible value is retained. */
  showPercentage?: boolean;
  label?: string;
  semantic?: "completion" | "ratio";
  size?: "sm" | "md";
  appearance?: "default" | "quiet" | "summary" | "task" | "operation";
  layout?: "stacked" | "inline" | "compact";
  className?: string;
};

export function ProgressMetric({
  value,
  tone = "default",
  numerator,
  denominator,
  caption,
  showPercentage = true,
  label,
  semantic = "completion",
  size = "sm",
  layout = "stacked",
  appearance = "default",
  className,
}: ProgressMetricProps) {
  const normalized = Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : 0;
  const hasFraction = numerator !== undefined && denominator !== undefined;
  const isComplete = normalized === 100;
  const fractionLabel = semantic === "ratio" ? "đang ở đây" : "đầu việc";
  const accessibleLabel = label ?? (hasFraction ? `${numerator}/${denominator} · ${normalized}%` : `${normalized}%`);

  if (appearance === "task" || appearance === "operation") {
    return <span role="progressbar" aria-label={accessibleLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={normalized}
      title={hasFraction ? `${numerator}/${denominator} ${fractionLabel} · ${normalized}%` : `${normalized}%`}
      data-progress-tone={tone} className={cn(styles.task, appearance === "operation" && styles.operation, className)}>
      <span className={styles.taskTrack}><span style={{width:`${normalized}%`}} /></span>
      <span>{hasFraction ? <>{numerator}/{denominator}{showPercentage && <span className={styles.taskPercent}> · {normalized}%</span>}</> : `${normalized}%`}</span>
    </span>;
  }

  if (appearance === "quiet" || appearance === "summary") {
    const quietStyle = {
      "--progress-gap": `${F.progress.quietGap}px`,
      "--progress-summary-height": `${F.progress.summaryTrackHeight}px`,
      "--progress-summary-width": `${F.progress.summaryWidth}px`,
      "--progress-summary-size": `${F.typography.rowTitle.size}px`,
      "--progress-summary-line": `${F.typography.rowTitle.lineHeight}px`,
      "--progress-summary-weight": F.typography.rowTitle.weight,
      "--progress-font-size": `${F.typography.metadata.size}px`,
      "--progress-line": `${F.typography.metadata.lineHeight}px`,
      "--progress-muted": F.colors.muted,
      "--progress-body": tone === "neutral" ? F.colors.muted : F.progress.fill,
      "--progress-radius": `${F.radius.pill}px`,
      "--progress-track": F.colors.divider,
      "--progress-height": `${F.progress.quietTrackHeight}px`,
      "--progress-fill": tone === "neutral" ? F.colors.tertiary : F.progress.fill,
      "--progress-success": tone === "neutral" ? F.colors.tertiary : F.progress.successFill,
      "--progress-success-text": tone === "neutral" ? F.colors.muted : F.colors.success,
    } as CSSProperties;
    return (
      <span role="progressbar" aria-label={accessibleLabel} aria-valuemin={0}
        aria-valuemax={100} aria-valuenow={normalized}
        aria-valuetext={hasFraction ? `${numerator}/${denominator} · ${normalized}%` : `${normalized}%`}
        className={cn(styles.quiet, appearance === "summary" && styles.summary, isComplete && styles.complete, className)} style={quietStyle} data-progress-tone={tone}>
        <span className={styles.values} aria-hidden="true">
          <span className={styles.caption}>{caption || (hasFraction ? `${numerator}/${denominator}` : "Tiến độ")}</span>
          <span className={styles.percentage}>{normalized}%</span>
        </span>
        <span className={styles.track} aria-hidden="true"><span className={styles.fill} style={{ width: `${normalized}%` }} /></span>
      </span>
    );
  }

  return (
    <span
      role="progressbar"
      aria-label={accessibleLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={normalized}
      className={cn("inline-flex min-w-0 gap-2", layout === "inline" ? "flex-row items-center" : "flex-col", size === "md" ? "w-full max-w-sm" : "w-full max-w-xs", className)}
    >
      <span className={cn("flex min-w-0 items-center justify-between gap-3", layout === "inline" && "order-last shrink-0")}>
        {caption ? <span className="truncate text-xs font-bold text-slate-900">{caption}</span> : layout === "compact" && hasFraction ? <span className="text-[10px] font-semibold tabular-nums text-slate-700">{numerator}/{denominator}</span> : layout !== "inline" ? <span /> : null}
        <strong className={cn("inline-flex min-w-10 shrink-0 items-center justify-center rounded-md px-2 py-1.5 text-[10px] font-extrabold tabular-nums", isComplete ? "bg-emerald-100 text-emerald-800" : "bg-blue-50 text-blue-700")}>{normalized}%</strong>
      </span>
      <span className={cn("flex min-w-0 items-center gap-2.5", layout === "inline" && "flex-1")}>
        <span className={cn("block min-w-20 flex-1 overflow-hidden rounded-full bg-slate-100", size === "md" ? "h-2" : "h-1.5")}>
          <span
            className={cn("block h-full rounded-full transition-[width,background-color] duration-500 ease-out", isComplete ? "bg-emerald-500" : "bg-blue-600")}
            style={{ width: `${normalized}%` }}
          />
        </span>
        {hasFraction && layout !== "compact" ? <span className="shrink-0 whitespace-nowrap text-[10px] font-medium tabular-nums text-slate-500"><strong className="font-semibold text-slate-700">{numerator}/{denominator}</strong> {fractionLabel}</span> : null}
      </span>
    </span>
  );
}
