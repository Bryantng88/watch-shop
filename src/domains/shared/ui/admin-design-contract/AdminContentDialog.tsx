"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { AdminButton } from "./AdminButton";

type DialogProps = {title: string; children: ReactNode; footer?: ReactNode; onClose: () => void; layout?: "content" | "workspace" | "media"; leading?: ReactNode; description?: ReactNode};
/** Read-only content keeps its existing closing behavior. */
export function AdminContentDialog(props: DialogProps) { return <AdminDialog {...props}/>; }
/** Editable forms share dialog geometry/focus behavior, with guarded dismissal during a request. */
export function AdminFormDialog(props: DialogProps & {busy?: boolean}) { return <AdminDialog {...props} form/>; }
function AdminDialog({title, children, footer, onClose, busy = false, form = false, layout = "content", leading, description}: DialogProps & {busy?: boolean; form?: boolean}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current!;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    return () => {
      dialog.close(); document.body.style.overflow = overflow;
      requestAnimationFrame(() => {if (previous?.isConnected) previous.focus({preventScroll: true});});
    };
  }, []);
  if (layout === "workspace" || layout === "media") return <dialog ref={ref} aria-labelledby={titleId} aria-modal="true" onCancel={event => {event.preventDefault(); if (!busy) onClose();}} className={`m-auto max-h-[calc(100dvh_-_16px)] w-[calc(100%_-_16px)] ${layout === "media" ? "max-w-[1200px]" : "max-w-[800px]"} overflow-hidden rounded-2xl bg-white p-0 shadow-2xl shadow-slate-950/15 backdrop:bg-slate-950/25 backdrop:backdrop-blur-[1px] sm:max-h-[calc(100dvh_-_32px)] sm:w-[calc(100%_-_32px)]`}>
    <div className="flex max-h-[calc(100dvh_-_16px)] flex-col sm:max-h-[calc(100dvh_-_32px)]">
      <header className="flex shrink-0 items-start gap-3 border-b border-slate-100 p-4 sm:p-5">
        {leading}<div className="min-w-0 flex-1"><h2 id={titleId} className="break-words text-lg font-bold leading-7 text-slate-950">{title}</h2>{description && <div className="mt-1 text-xs text-slate-500">{description}</div>}</div>
        <AdminButton iconOnly variant="quiet" density="compact" aria-label="Đóng hộp thoại" title="Đóng" disabled={busy} onClick={onClose}><X aria-hidden="true" /></AdminButton>
      </header>
      <div className={layout === "media" ? "min-h-0 overflow-y-auto" : "min-h-0 overflow-y-auto p-4 sm:p-5"}>{children}</div>
      {footer && <footer className="shrink-0 border-t border-slate-100 bg-white p-4 sm:p-5">{footer}</footer>}
    </div>
  </dialog>;
  return <dialog ref={ref} aria-labelledby={titleId} aria-modal="true" onCancel={event => {event.preventDefault(); if (!busy) onClose();}} onClick={event => {if (!busy && !form && event.target === event.currentTarget) onClose();}} className="m-auto w-[calc(100%_-_32px)] max-w-2xl max-h-[calc(100dvh_-_32px)] overflow-y-auto rounded-2xl bg-white p-0 shadow-2xl backdrop:bg-slate-950/25 backdrop:backdrop-blur-[1px]">
    <div className="space-y-4 p-5" onClick={event => event.stopPropagation()}>
      <header className="flex items-start justify-between gap-3"><h2 id={titleId} className="text-lg font-bold leading-7 text-slate-950">{title}</h2><AdminButton iconOnly variant="quiet" density="compact" aria-label={form ? "Đóng hộp thoại" : "Đóng xem nhanh"} disabled={busy} onClick={onClose}><X className="h-4 w-4"/></AdminButton></header>
      {children}
      {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">{footer}</footer>}
    </div>
  </dialog>;
}
