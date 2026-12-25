"use client";
import { useRouter } from "next/navigation";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { AdminContentSkeleton } from "@/domains/shared/ui/admin-design-contract/AdminContentSkeleton";
import { AdminWorkspaceIconProvider } from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceIcon";
import { MobileBusinessChrome, MobileBusinessHeader } from "@/domains/shared/ui/navigation/MobileBusinessWorkspace";
import styles from "./PersonalWorkList.module.css";

export function PersonalWorkPanelState({ failed = false, compact = false }: { failed?: boolean; compact?: boolean }) {
  const router = useRouter();
  const body = <div className="p-4 sm:p-6">{failed
    ? <div role="alert"><p className="mb-2 text-sm text-slate-500">Chưa tải được công việc. Vui lòng thử lại.</p><AdminButton variant="quiet" onClick={() => router.refresh()}>Thử tải lại</AdminButton></div>
    : <AdminContentSkeleton variant="list" label="Đang tải công việc…" />}</div>;
  if (compact) return body;
  return <AdminWorkspaceIconProvider iconId="work"><MobileBusinessChrome>
    <MobileBusinessHeader title="Công việc" compact workspace localControls hideActionsOnMobile summary={<span>{failed ? "Chưa tải được công việc" : "Đang tải công việc…"}</span>} />
    <div className={styles.workspaceWorkBody} data-work-scroll>{body}</div>
  </MobileBusinessChrome></AdminWorkspaceIconProvider>;
}
