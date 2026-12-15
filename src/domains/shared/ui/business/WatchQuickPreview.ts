import type { CSSProperties } from "react";
import { ADMIN_UI_FOUNDATION as f } from "../admin-design-contract/admin-ui.foundation";
export const WATCH_QUICK_PREVIEW_STYLE = {
  "--quick-text": f.colors.text, "--quick-body": f.colors.body, "--quick-muted": f.colors.muted,
  "--quick-line": f.colors.divider, "--quick-border": f.colors.controlBorder, "--quick-soft": f.colors.softSurface,
  "--quick-accent": f.colors.actionAccent, "--quick-blue": f.progress.fill, "--quick-ring": f.colors.focusRing,
  "--quick-attention": f.colors.attention, "--quick-success": f.colors.success,
  "--quick-font": f.fontFamily,
} as CSSProperties;
