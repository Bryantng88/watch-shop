"use client";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { useCallback, useId, useRef, useState, type ReactNode } from "react";
import { Settings2, SlidersHorizontal, X } from "lucide-react";
import type { PersonalWorkCategory } from "../shared/personal-work.types";
import { AdminViewTabs } from "@/domains/shared/ui/admin-design-contract";
import styles from "./PersonalWorkList.module.css";
import { PersonalWorkFloatingPanel } from "./PersonalWorkFloatingPanel";
export type WorkListView = "OPEN" | "TODAY" | "OVERDUE" | "UPCOMING" | "ALL" | "EVENTS" | "DONE" | "CANCELLED";
export const PERSONAL_WORK_VIEWS = [["OPEN", "Đang mở"], ["TODAY", "Hôm nay"], ["OVERDUE", "Quá hạn"], ["UPCOMING", "Sắp tới"], ["ALL", "Tất cả"], ["EVENTS", "Sự kiện"], ["DONE", "Đã xong"], ["CANCELLED", "Đã hủy"]] as const;
export function PersonalWorkListToolbar({ inline = false, hideViews = false, view, onView, counts, scope, onScope, domain, onDomain, categories, onManage, summary }: {
  counts?: Record<WorkListView, number>; inline?: boolean; hideViews?: boolean; view: WorkListView; onView: (value: WorkListView) => void;
  scope: "MINE" | "SHARED" | "ALL"; onScope: (value: "MINE" | "SHARED" | "ALL") => void;
  domain: string; onDomain: (value: string) => void;
  categories: PersonalWorkCategory[]; onManage: () => void; summary?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const close = useCallback(() => setOpen(false), []);
  const scopeLabel = scope === "MINE" ? "Của tôi" : scope === "SHARED" ? "Được chia sẻ" : "Tất cả";
  const filterLabel = domain === "ALL" ? scopeLabel : `${scopeLabel} · ${categories.find(category => category.key === domain)?.label || domain}`;
  return <div className={styles.toolbar} data-inline={inline || undefined} data-views-hidden={hideViews || undefined}>
    {!hideViews && <AdminViewTabs label="Hiển thị công việc" value={view} onValueChange={onView}
      items={PERSONAL_WORK_VIEWS.map(([value, label]) => ({ value, label, count: counts?.[value] }))} className={styles.viewTabs} />}
    <div className={`${styles.filterContent} ${styles.mobileFilterFields}`}>
      <label>Trạng thái<select aria-label="Trạng thái công việc" value={view} onChange={event=>onView(event.target.value as WorkListView)}>{PERSONAL_WORK_VIEWS.map(([value,label])=><option key={value} value={value}>{label} · {counts?.[value]??0}</option>)}</select></label>
      <label>Phạm vi<select aria-label="Phạm vi công việc" value={scope} onChange={event=>onScope(event.target.value as typeof scope)}><option value="MINE">Của tôi</option><option value="SHARED">Được chia sẻ</option><option value="ALL">Tất cả công việc</option></select></label>
      <label>Loại công việc<select aria-label="Loại công việc" value={domain} onChange={event=>onDomain(event.target.value)}><option value="ALL">Tất cả loại</option>{categories.map(category=><option key={category.key} value={category.key}>{category.parentKey?`WatchShop / ${category.label}`:category.label}</option>)}</select></label>
      <AdminButton variant="quiet" density="compact" type="button" onClick={onManage}><Settings2 aria-hidden="true"/>Loại việc & màu</AdminButton>
    </div>
    <AdminButton variant="quiet" density="compact" ref={trigger} type="button" aria-label={`Bộ lọc công việc: ${filterLabel}`} aria-controls={open?panelId:undefined} aria-expanded={open} onClick={() => setOpen(value => !value)}><SlidersHorizontal aria-hidden="true"/>Bộ lọc{(domain !== "ALL" || scope !== "ALL") && <span aria-label="Đang lọc công việc">{Number(domain!=="ALL")+Number(scope!=="ALL")}</span>}</AdminButton>
    {open && <PersonalWorkFloatingPanel anchor={trigger.current} onClose={close} label="Bộ lọc công việc" id={panelId} className={styles.filters}>
      <div className={styles.filterContent}>
      <div data-panel-heading className={styles.filterHeading}><strong>Bộ lọc công việc</strong><AdminButton iconOnly variant="quiet" density="compact" type="button" aria-label="Đóng bộ lọc" onClick={() => { setOpen(false); trigger.current?.focus(); }}><X aria-hidden="true" /></AdminButton></div>
      {summary}
      <label>Phạm vi công việc<select value={scope} onChange={event => onScope(event.target.value as typeof scope)}><option value="MINE">Của tôi</option><option value="SHARED">Được chia sẻ</option><option value="ALL">Tất cả công việc</option></select></label>
      <label>Loại công việc<select value={domain} onChange={event => onDomain(event.target.value as typeof domain)}><option value="ALL">Tất cả loại</option>{categories.map(category => <option value={category.key} key={category.key}>{category.parentKey?`WatchShop / ${category.label}`:category.label}</option>)}</select></label>
      <div className={styles.filterFooter}><AdminButton variant="quiet" density="compact" type="button" onClick={() => { setOpen(false); onManage(); }}><Settings2 aria-hidden="true" />Loại việc & màu</AdminButton></div>
      </div>
    </PersonalWorkFloatingPanel>}
  </div>;
}
