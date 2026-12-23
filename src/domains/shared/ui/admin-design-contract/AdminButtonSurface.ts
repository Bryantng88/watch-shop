import type { CSSProperties } from "react";
import { ADMIN_UI_FOUNDATION as F } from "./admin-ui.foundation";

/** Shared, opt-in raised finish; static statuses and row surfaces stay flat. */
export const ADMIN_BUTTON_SURFACE_STYLE = {
  "--admin-button-font": F.fontFamily,
  "--admin-button-radius": `${F.radius.control}px`,
  "--admin-button-gap": `${F.controls.iconGap}px`,
  "--admin-button-padding-x": `${F.controls.buttonPaddingX}px`,
  "--admin-button-compact-padding-x": `${F.controls.compactPaddingX}px`,
  "--admin-button-height": `${F.controls.height}px`,
  "--admin-button-compact-height": `${F.controls.compactHeight}px`,
  "--admin-button-touch-height": `${F.controls.touchMinHeight}px`,
  "--admin-button-text": F.colors.body,
  "--admin-button-text-hover": F.colors.text,
  "--admin-button-canvas": F.colors.canvas,
  "--admin-button-focus": F.colors.focusRing,
  "--admin-button-primary-bg": "var(--admin-color-actionSolid, #2563eb)",
  "--admin-button-primary-hover-bg": "var(--admin-color-actionSolidHover, #1d4ed8)",
  "--admin-button-primary-pressed-bg": "var(--admin-color-actionSolidPressed, #1e40af)",
  "--admin-button-primary-border": "var(--admin-color-actionSolidHover, #1d4ed8)",
  "--admin-button-primary-text": F.primaryAction.foreground,
  "--admin-button-danger-bg": F.buttonSurface.dangerBackground,
  "--admin-button-danger-hover-bg": F.buttonSurface.dangerHover,
  "--admin-button-disabled-opacity": F.controls.disabledOpacity,
  "--admin-button-neutral-gradient": F.buttonSurface.neutral,
  "--admin-button-neutral-hover": "var(--admin-color-buttonNeutralHover, "+F.buttonSurface.neutralHover+")",
  "--admin-button-neutral-pressed": F.buttonSurface.neutralPressed,
  "--admin-button-neutral-border": F.buttonSurface.neutralBorder,
  "--admin-button-neutral-hover-border": "var(--admin-color-interactionBorder, "+F.buttonSurface.neutralHoverBorder+")",
  "--admin-button-neutral-shadow": F.buttonSurface.neutralShadow,
  "--admin-button-neutral-inset": F.buttonSurface.neutralInset,
  "--admin-button-primary-gradient": F.buttonSurface.primary,
  "--admin-button-primary-pressed": F.buttonSurface.primaryPressed,
  "--admin-button-primary-shadow": F.buttonSurface.primaryShadow,
  "--admin-button-primary-inset": F.buttonSurface.primaryInset,
} as CSSProperties;

