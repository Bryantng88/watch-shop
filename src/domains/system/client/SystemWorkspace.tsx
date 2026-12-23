"use client";
import {useSystemHealth} from "./SystemHealthProvider";
import {UnreadBadge} from "@/domains/shared/ui/badge/UnreadBadge";
import type { ReactNode } from "react";
import { AdminRouteWorkspace, type AdminRouteEntry } from "@/domains/shared/ui/admin-design-contract/AdminRouteWorkspace";
export default function SystemWorkspace({ entries, selected, children, extraNavigation }: { extraNavigation?: ReactNode; entries: AdminRouteEntry[]; selected: string; children: ReactNode }) {
  const {activeCount}=useSystemHealth();
  const navigation=entries.map(entry=>entry.href==="/admin/system/health"?{...entry,count:activeCount||undefined,badge:<UnreadBadge count={activeCount} label={`${activeCount} cảnh báo cần xử lý`}/>} :entry);
  return <AdminRouteWorkspace title="System" description="Quản lý kênh thông báo và nhật ký hệ thống." navigationLabel="System" storageKey="admin:system:menu-width:v1" entries={navigation} selected={selected} extraNavigation={extraNavigation}>{children}</AdminRouteWorkspace>;
}
