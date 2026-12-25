"use client";
import { type ReactNode } from "react";
import Link from "next/link";
import { AdminPageCanvas } from "@/domains/shared/ui/admin-design-contract/AdminPage";
import { AdminPageHeading } from "@/domains/shared/ui/admin-design-contract/AdminShellHeading";
import { AdminManagementPage } from "@/domains/shared/ui/admin-design-contract/AdminManagement";
import {MobileBusinessChrome,mobileBusinessPageClassName,MobileBusinessHeader,MobileBusinessToolbar} from "@/domains/shared/ui/navigation/MobileBusinessWorkspace";
import {
  PERSONAL_WORK_VIEWS,
  type WorkListView,
} from "./PersonalWorkListToolbar";
import { PersonalWorkViewMenu } from "./PersonalWorkViewMenu";
import { AdminWorkspaceIconProvider } from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceIcon";
import chatSurfaces from "@/domains/shared/ui/admin-design-contract/AdminChatSurface.module.css";
import { WorkChatLayout } from "@/domains/internal-chat/ui/WorkChatLayout";
import styles from "./PersonalWorkList.module.css";

export function PersonalWorkWorkspace({
  userId,
  compact,
  view,
  onView,
  counts,
  summary,
  tools,
  primaryAction,
  mobilePrimaryAction,
  search,
  children,
}: {
  userId: string;
  counts?: Record<WorkListView, number>;
  compact: boolean;
  view: WorkListView;
  onView: (value: WorkListView) => void;
  summary: ReactNode;
  tools?: ReactNode;
  primaryAction?: ReactNode;
  mobilePrimaryAction?:ReactNode;
  search?:ReactNode;
  children: ReactNode;
}) {
  if (compact)
    return (
      <AdminPageCanvas className="min-w-0 !px-4 !py-3 sm:!px-6 sm:!py-5">
        <Link
          href="/admin/ben"
          className={`${styles.back} focus-visible:ring-2 focus-visible:ring-blue-300`}
        >
          ← Trò chuyện với Ben
        </Link>
        <header className={styles.header}>
          <AdminPageHeading className="text-xl font-bold text-slate-950 sm:text-2xl">
            Quản lý công việc
          </AdminPageHeading>
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            {summary}
            {primaryAction}
          </div>
        </header>
        {children}
      </AdminPageCanvas>
    );
  return (
    <AdminManagementPage title="Quản lý công việc" className={`${mobileBusinessPageClassName} ${chatSurfaces.page} ${styles.workspacePage}`} hideHeadingOnMobile>
      <WorkChatLayout userId={userId}>
        <AdminWorkspaceIconProvider iconId="work"><MobileBusinessChrome>
        <MobileBusinessHeader title="Công việc" compact workspace localControls hideActionsOnMobile summary={<><span className={styles.desktopWorkView}><PersonalWorkViewMenu view={view} onView={onView} counts={counts}/></span><span className={styles.mobileWorkSummary}>{PERSONAL_WORK_VIEWS.find(([key])=>key===view)?.[1]} · {counts?.[view]??0} việc</span></>} actions={primaryAction}/>
        <MobileBusinessToolbar plain localControls desktopInHeader>{search}<div className={styles.workspaceWorkTools} data-work-toolbar aria-label="Công cụ công việc">{tools}</div></MobileBusinessToolbar>
        <div className={styles.workspaceWorkBody} data-work-scroll>{children}</div>
        <div className={styles.mobileQuickCreate}>{mobilePrimaryAction}</div>
        </MobileBusinessChrome></AdminWorkspaceIconProvider>
      </WorkChatLayout>
    </AdminManagementPage>
  );
}

