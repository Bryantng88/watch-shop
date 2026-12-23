import type { CSSProperties } from "react";
import { ADMIN_UI_FOUNDATION as F } from "./admin-ui.foundation";
/** Mobile conversation headers use the same blue/white pair as system actions. */
export const ADMIN_CHAT_SURFACE_STYLE = {
  fontFamily: F.fontFamily,
  "--admin-chat-header-surface": "var(--admin-color-headerSurface, #2563eb)",
  "--admin-chat-header-text": "var(--admin-color-headerText, #ffffff)",
} as CSSProperties;

