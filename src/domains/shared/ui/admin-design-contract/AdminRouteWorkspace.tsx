"use client";
import {AdminWorkspaceChromeProvider} from "./AdminWorkspaceChrome";


import { useId, type ReactNode } from "react";
import { AdminWorkspaceFilterProvider, AdminWorkspaceFilterTarget } from "./AdminWorkspaceFilters";
import { AdminManagementPage } from "./AdminManagement";
import { AdminWorkspaceNavigation } from "./AdminWorkspaceNavigation";
import { ADMIN_SPLIT_WORKSPACE as split, ADMIN_SPLIT_WORKSPACE_STYLE, useAdminSplitWorkspace } from "./AdminSplitWorkspace";
import { ADMIN_SPLIT_RESIZE as resize, useAdminSplitResize } from "./AdminSplitResize";

export type AdminRouteEntry = { href: string; label: string; badge?:ReactNode;count?:number };

/** Presentation only: callers retain permission policy, URLs and domain state. */
export function AdminRouteWorkspace({ title, navigationLabel, storageKey, entries, selected, extraNavigation, selectedNavigation, filtersUnderSelected = false, children }: {
  title: string; description?: string; navigationLabel: string; storageKey: string;
  entries: AdminRouteEntry[]; selected: string; extraNavigation?: ReactNode; selectedNavigation?: ReactNode; filtersUnderSelected?: boolean; children: ReactNode;
}) {
  const ref = useAdminSplitWorkspace<HTMLDivElement>();
  const pane = useAdminSplitResize(ref, storageKey);
  const id = useId();
  return <AdminWorkspaceChromeProvider><AdminWorkspaceFilterProvider><AdminManagementPage title={title}>
    <div ref={ref} data-admin-workspace className={`${split.layout} ${resize.layout}`} data-sidebar-collapsed={pane.width === 0} data-resizing={pane.resizing} style={{ ...ADMIN_SPLIT_WORKSPACE_STYLE, ...pane.style }}>
      <aside id={id} data-admin-pane="sidebar" className="space-y-6">
        <AdminWorkspaceNavigation label={navigationLabel} entries={entries} selected={selected} selectedNavigation={filtersUnderSelected ? <>{selectedNavigation}<AdminWorkspaceFilterTarget /></> : selectedNavigation} nestedWide={pane.wide} />
        {extraNavigation}
        {!filtersUnderSelected && <AdminWorkspaceFilterTarget />}
      </aside>
      <div {...pane.separatorProps} aria-label={`Điều chỉnh độ rộng menu ${title.toLocaleLowerCase("vi-VN")}`} aria-controls={id} className={resize.separator} />
      <div data-admin-pane="content">{children}</div>
    </div>
  </AdminManagementPage></AdminWorkspaceFilterProvider></AdminWorkspaceChromeProvider>;
}
