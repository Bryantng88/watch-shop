"use client";
import type { ReactNode } from "react";
import { AdminManagementPage } from "@/domains/shared/ui/admin-design-contract/AdminManagement";
import { WorkChatLayout } from "@/domains/internal-chat/ui/WorkChatLayout";
import { mobileBusinessPageClassName } from "@/domains/shared/ui/navigation/MobileBusinessWorkspace";
import chatSurfaces from "@/domains/shared/ui/admin-design-contract/AdminChatSurface.module.css";
import styles from "./PersonalWorkList.module.css";

/** Stable chat/navigation frame; work reads may stream into its right-hand pane. */
export function PersonalWorkFrame({ userId, children }: { userId: string; children: ReactNode }) {
  return <AdminManagementPage title="Quản lý công việc" className={`${mobileBusinessPageClassName} ${chatSurfaces.page} ${styles.workspacePage}`} hideHeadingOnMobile>
    <WorkChatLayout userId={userId}>{children}</WorkChatLayout>
  </AdminManagementPage>;
}
