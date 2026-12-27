"use client";
import { Save, RotateCcw } from "lucide-react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { Badge } from "@/domains/shared/ui/badge/Badge";
import { ADMIN_UI_FOUNDATION as F } from "@/domains/shared/ui/admin-design-contract/admin-ui.foundation";

export function WatchMediaPartActions({ label, done, dirty, ready, statusUnknown, onRecheck, disabled, onSaveDraft, onComplete, placement = "status" }: {
  label: string; done: boolean; dirty: boolean; ready: boolean; statusUnknown: boolean;
  onRecheck: () => void; disabled?: boolean; onSaveDraft: () => void; onComplete: () => void; placement?: "status" | "footer" | "inline";
}) {
  const status = statusUnknown ? "Chưa xác nhận được trạng thái" : !ready ? "Đang tải kho ảnh…" : done ? (dirty ? "Đã hoàn tất · chưa lưu" : "Đã hoàn tất") : dirty ? "Có thay đổi chưa lưu" : "Đã lưu · chưa hoàn tất";
  if (placement === "inline") return <div className="flex flex-wrap items-center gap-2"><span role="status" className="text-xs text-slate-500">{status}</span>{statusUnknown ? <AdminButton variant="quiet" density="compact" type="button" disabled={disabled} onClick={onRecheck} iconOnly aria-label="Kiểm tra lại"><RotateCcw size={16}/></AdminButton> : ready && <><AdminButton variant="quiet" density="compact" type="button" disabled={disabled || (done && !dirty)} onClick={onSaveDraft} iconOnly aria-label="Lưu tạm"><Save size={16}/></AdminButton><AdminButton variant="primary" density="compact" type="button" disabled={disabled || done} onClick={onComplete}>Hoàn tất mục</AdminButton></>}</div>;
  if (placement === "status") return <span role="status"><Badge variant="status" tone={statusUnknown || dirty ? "warning" : ready && done ? "success" : "muted"}>{status}</Badge></span>;
  if (!statusUnknown && (!ready || (done && !dirty))) return null;
  return <div data-media-part-footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 py-4" style={{ marginTop: F.spacing.block, borderColor: F.colors.divider }}>
    <span className="text-xs text-slate-500">{label}</span>
    <div className="flex items-center gap-2">
      {statusUnknown ? <AdminButton variant="secondary" density="compact" type="button" disabled={disabled} onClick={onRecheck}><RotateCcw size={16}/>Kiểm tra lại</AdminButton> : ready && <>
        {dirty && <AdminButton variant="quiet" density="compact" iconOnly shape="circle" aria-label="Lưu tạm" title="Lưu tạm" type="button" disabled={disabled} onClick={onSaveDraft}><Save size={16}/></AdminButton>}
        {!done && <AdminButton variant="primary" density="compact" type="button" disabled={disabled} onClick={onComplete} title={`Lưu và xác nhận hoàn tất ${label}`}>Hoàn tất mục</AdminButton>}
      </>}
    </div>
  </div>;
}
