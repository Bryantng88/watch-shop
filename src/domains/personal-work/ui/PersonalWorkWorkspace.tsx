"use client";
import { type ReactNode } from "react";
import Link from "next/link";
import { AdminPageCanvas } from "@/domains/shared/ui/admin-design-contract/AdminPage";
import { AdminPageHeading } from "@/domains/shared/ui/admin-design-contract/AdminShellHeading";
import { AdminManagementPage } from "@/domains/shared/ui/admin-design-contract/AdminManagement";
import {MobileBusinessChrome,mobileBusinessPageClassName,MobileBusinessHeader,MobileBusinessToolbar,MobileBusinessViews} from "@/domains/shared/ui/navigation/MobileBusinessWorkspace";
import {
  PERSONAL_WORK_VIEWS,
  type WorkListView,
} from "./PersonalWorkListToolbar";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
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
        <MobileBusinessChrome searchable={false}>
        <MobileBusinessHeader title="Công việc" compact summary={<><span>{PERSONAL_WORK_VIEWS.find(([key])=>key===view)?.[1]} ·</span>{summary}</>} actions={primaryAction}/>
        <MobileBusinessToolbar plain><div className={styles.workspaceWorkTools}>{tools}</div></MobileBusinessToolbar>
        <MobileBusinessViews label="Hiển thị công việc">
          {PERSONAL_WORK_VIEWS.map(([value, label]) => (
            <AdminButton
              key={value}
              variant="quiet"
              density="compact"
              type="button"
              aria-pressed={view === value}
              onClick={() => onView(value)}
            >
              {label}
              <span>{counts?.[value] ?? 0}</span>
            </AdminButton>
          ))}
        </MobileBusinessViews>
        <div className={styles.workspaceWorkBody} data-work-scroll>{children}</div>
        </MobileBusinessChrome>
      </WorkChatLayout>
    </AdminManagementPage>
  );
}
