"use client";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { useCallback, useRef, useState } from "react";
import { Settings2, SlidersHorizontal, X } from "lucide-react";
import type { PersonalWorkCategory } from "../shared/personal-work.types";
import { AdminViewTabs } from "@/domains/shared/ui/admin-design-contract";
import styles from "./PersonalWorkList.module.css";
import { PersonalWorkFloatingPanel } from "./PersonalWorkFloatingPanel";
export type WorkListView = "OPEN" | "TODAY" | "OVERDUE" | "UPCOMING" | "ALL" | "EVENTS" | "DONE" | "CANCELLED";
export const PERSONAL_WORK_VIEWS = [["OPEN", "Đang mở"], ["TODAY", "Hôm nay"], ["OVERDUE", "Quá hạn"], ["UPCOMING", "Sắp tới"], ["ALL", "Tất cả"], ["EVENTS", "Sự kiện"], ["DONE", "Đã xong"], ["CANCELLED", "Đã hủy"]] as const;
export function PersonalWorkListToolbar({ inline = false, hideViews = false, view, onView, counts, scope, onScope, domain, onDomain, categories, onManage }: {
  counts?: Record<WorkListView, number>; inline?: boolean; hideViews?: boolean; view: WorkListView; onView: (value: WorkListView) => void;
  scope: "MINE" | "SHARED" | "ALL"; onScope: (value: "MINE" | "SHARED" | "ALL") => void;
  domain: string; onDomain: (value: string) => void;
  categories: PersonalWorkCategory[]; onManage: () => void;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const scopeLabel = scope === "MINE" ? "Của tôi" : scope === "SHARED" ? "Được chia sẻ" : "Tất cả";
  const filterLabel = domain === "ALL" ? scopeLabel : `${scopeLabel} · ${categories.find(category => category.key === domain)?.label || domain}`;
  return <div className={styles.toolbar} data-inline={inline || undefined} data-views-hidden={hideViews || undefined}>
    {!hideViews && <AdminViewTabs label="Hiển thị công việc" value={view} onValueChange={onView}
      items={PERSONAL_WORK_VIEWS.map(([value, label]) => ({ value, label, count: counts?.[value] }))} className={styles.viewTabs} />}
    <AdminButton variant="quiet" density="compact" ref={trigger} type="button" aria-label={`Bộ lọc công việc: ${filterLabel}`} aria-expanded={open} onClick={() => setOpen(value => !value)} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-slate-50 px-2 text-xs text-slate-600 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-blue-300"><SlidersHorizontal className="h-3.5 w-3.5" />{filterLabel}{(domain !== "ALL" || scope !== "ALL") && <span className="h-1.5 w-1.5 rounded-full bg-blue-600" aria-label="Đang lọc công việc" />}</AdminButton>
    <AdminButton variant="quiet" density="compact" type="button" onClick={onManage} aria-label="Quản lý nhóm, dạng việc và màu"><Settings2 className="h-3.5 w-3.5"/>Loại việc & màu</AdminButton>
    {open && <PersonalWorkFloatingPanel anchor={trigger.current} onClose={close} label="Bộ lọc công việc" className={styles.filters}>
      <div data-panel-heading className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-700">Bộ lọc<AdminButton iconOnly variant="quiet" density="compact" type="button" aria-label="Đóng bộ lọc" className="grid h-8 w-8 place-items-center rounded hover:bg-slate-50" onClick={() => { setOpen(false); trigger.current?.focus(); }}><X className="h-3.5 w-3.5" /></AdminButton></div>
      <label className="block text-xs text-slate-500">Phạm vi công việc<select value={scope} onChange={event => onScope(event.target.value as typeof scope)} className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700"><option value="MINE">Của tôi</option><option value="SHARED">Được chia sẻ</option><option value="ALL">Tất cả công việc</option></select></label>
      <label className="mt-3 block text-xs text-slate-500">Loại công việc<select value={domain} onChange={event => onDomain(event.target.value as typeof domain)} className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700"><option value="ALL">Tất cả loại</option>{categories.map(category => <option value={category.key} key={category.key}>{category.parentKey?`WatchShop / ${category.label}`:category.label}</option>)}</select></label>
      <AdminButton variant="quiet" density="compact" type="button" onClick={() => { setOpen(false); onManage(); }} className="mt-3 inline-flex h-8 items-center gap-2 rounded px-1 text-xs text-slate-500 hover:bg-slate-50"><Settings2 className="h-3.5 w-3.5" />Quản lý loại công việc</AdminButton>
    </PersonalWorkFloatingPanel>}
  </div>;
}
