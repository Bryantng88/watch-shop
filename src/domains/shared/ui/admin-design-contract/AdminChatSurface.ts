import type { CSSProperties } from "react";
import { ADMIN_UI_FOUNDATION as F } from "./admin-ui.foundation";
/** Mobile conversation headers use the same blue/white pair as system actions. */
export const ADMIN_CHAT_SURFACE_STYLE = {
  fontFamily: F.fontFamily,
  "--admin-chat-header-surface": F.primaryAction.background,
  "--admin-chat-header-text": F.primaryAction.foreground,
} as CSSProperties;

