import type { CSSProperties } from "react";
import { ADMIN_UI_FOUNDATION as F } from "./admin-ui.foundation";
import { ADMIN_BUTTON_SURFACE_STYLE } from "./AdminButtonSurface";
import styles from "./AdminPrimaryAction.module.css";

/** Blue primary actions are opt-in; secondary/destructive semantics stay distinct. */
export const ADMIN_PRIMARY_ACTION = styles.primary;
export const ADMIN_PRIMARY_ACTION_STYLE = {
  ...ADMIN_BUTTON_SURFACE_STYLE,
  "--admin-action-bg": "var(--admin-color-actionSolid, #2563eb)", "--admin-action-hover": "var(--admin-color-actionSolidHover, #1d4ed8)",
  "--admin-action-pressed": "var(--admin-color-actionSolidPressed, #1e40af)", "--admin-action-border": "var(--admin-color-actionSolidHover, #1d4ed8)",
  "--admin-action-text": F.primaryAction.foreground, "--admin-action-focus": F.colors.focusRing,
  "--admin-action-radius": `${F.radius.control}px`, "--admin-action-height": `${F.controls.height}px`,
  "--admin-action-touch": `${F.controls.touchMinHeight}px`, "--admin-action-font": F.fontFamily,
} as CSSProperties;

