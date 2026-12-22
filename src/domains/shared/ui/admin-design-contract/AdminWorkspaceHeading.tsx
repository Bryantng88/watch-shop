import type { CSSProperties, ReactNode } from "react";
import clsx from "clsx";
import { ADMIN_UI_FOUNDATION as f } from "./admin-ui.foundation";
import s from "./AdminWorkspaceHeading.module.css";

const headingStyle = {
  "--workspace-heading-height": `${f.controls.height}px`,
  "--workspace-heading-touch-height": `${f.controls.touchMinHeight}px`,
  fontFamily: f.fontFamily,
} as CSSProperties;

/** Actions may wrap independently; the title itself stays on one line. */
export function AdminWorkspaceHeadingRow({ children, className, primary = false }: { children: ReactNode; className?: string; primary?: boolean }) {
  return <div data-admin-workspace-heading data-admin-primary-workspace-heading={primary || undefined} className={clsx(s.row, className)} style={headingStyle}>{children}</div>;
}

export function AdminWorkspaceHeading({ children, navigation = false, compact = false, level }: {
  children: ReactNode; navigation?: boolean; compact?: boolean; level?: "area" | "workspace" | "section" | "filter";
}) {
  const role = level ?? (compact ? "filter" : navigation ? "area" : "workspace");
  const type = role === "area" ? f.typography.areaTitle : role === "workspace" ? f.typography.workspaceTitle : role === "section" ? f.typography.sectionTitle : f.typography.badge;
  return <h2 data-admin-heading={role} className={clsx(s.heading, navigation && s.navigation)}
    title={typeof children === "string" ? children : undefined}
    style={{ ...headingStyle, fontSize: type.size, fontWeight: type.weight, lineHeight: `${type.lineHeight}px`, color: role === "workspace" ? f.colors.body : f.colors.text, ...(role === "filter" ? {minHeight:24} : {}) }}>
    <span className={s.text}>{children}</span>
  </h2>;
}
