import type { CSSProperties } from "react";
import { ADMIN_UI_FOUNDATION as f } from "./admin-ui.foundation";

/** Shared owners for top-level pane spacing; record/detail spacing stays separate. */
export const ADMIN_WORKSPACE_RHYTHM_STYLE = {
  "--admin-workspace-header-height": `${f.splitWorkspace.headerHeight}px`,
  "--admin-workspace-content-inset": `${f.spacing.panel}px`,
  "--admin-workspace-navigation-inset": `${f.splitWorkspace.sidebarInset}px`,
  "--admin-workspace-header-gap": `${f.page.headerContentGap}px`,
  "--admin-workspace-related-gap": `${f.spacing.related}px`,
} as CSSProperties;
