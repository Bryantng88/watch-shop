"use client";
import { useCallback, useRef, useState } from "react";
import { Eye } from "lucide-react";
import { AdminButton, AdminUserAvatar } from "@/domains/shared/ui/admin-design-contract";
import type { PersonalWorkShare } from "../shared/personal-work.types";
import { PersonalWorkFloatingPanel } from "./PersonalWorkFloatingPanel";
import { PersonalWorkShareViewed } from "./PersonalWorkShareViewed";

export function PersonalWorkShareViews({ shares, compact = false }: { shares: PersonalWorkShare[]; compact?: boolean }) {
  const [open, setOpen] = useState(false), trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  if (!shares.length) return null;
  return <div className={compact ? "relative" : "relative mt-1"}>
    <AdminButton ref={trigger} variant="quiet" density="compact" type="button" aria-label="Người nhận đã xem công việc" aria-expanded={open} onClick={() => setOpen(value => !value)}><Eye size={14}/>
      Đã xem {shares.filter(share => share.firstViewedAt).length}/{shares.length}
    </AdminButton>
    {open && <PersonalWorkFloatingPanel anchor={trigger.current} onClose={close} label="Người nhận đã xem công việc" className="rounded-lg border border-slate-200 bg-white p-3 shadow-lg">
      <p className="mb-2 text-xs text-slate-500">Ghi nhận lần mở chi tiết đầu tiên, không phải xác nhận hoàn thành.</p>
      {shares.map(share => <div key={share.user.id} className="flex min-h-9 items-center gap-2"><AdminUserAvatar user={share.user} size="xs"/><span className="min-w-0 flex-1 truncate text-xs">{share.user.name || share.user.email}</span><PersonalWorkShareViewed firstViewedAt={share.firstViewedAt}/></div>)}
    </PersonalWorkFloatingPanel>}
  </div>;
}
