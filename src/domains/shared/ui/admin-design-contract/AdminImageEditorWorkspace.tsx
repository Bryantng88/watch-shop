"use client";

import type { CSSProperties, ReactNode } from "react";
import { ADMIN_UI_FOUNDATION as f } from "./admin-ui.foundation";
import styles from "./AdminImageEditorWorkspace.module.css";

export const ADMIN_IMAGE_EDITOR_STYLE = {
  fontFamily: f.fontFamily, fontSize: f.typography.body.size, lineHeight: `${f.typography.body.lineHeight}px`,
  "--ce-text": f.colors.text, "--ce-body": f.colors.body, "--ce-muted": f.colors.muted,
  "--ce-canvas": f.colors.canvas, "--ce-surface": f.colors.softSurface, "--ce-divider": f.colors.divider,
  "--ce-border": f.colors.controlBorder, "--ce-accent": f.colors.actionAccent, "--ce-blue": f.colors.focusLabel,
  "--ce-focus": f.colors.focusSurface, "--ce-ring": f.colors.focusRing,
  "--ce-danger": f.colors.danger, "--ce-danger-surface": f.colors.dangerSurface,
  "--ce-radius": `${f.radius.control}px`, "--ce-padding": `${f.spacing.panel}px`,
} as CSSProperties;

/** Shared geometry only. Cover and Gallery retain their own tools and save contracts. */
export function AdminImageEditorWorkspace({ preview, tools, className }: {
  preview: ReactNode; tools: ReactNode; className?: string;
}) {
  return <div className={`${styles.workspace} ${className || ""}`} style={ADMIN_IMAGE_EDITOR_STYLE}>
    <div className={styles.preview}>{preview}</div><div className={styles.tools}>{tools}</div>
  </div>;
}
