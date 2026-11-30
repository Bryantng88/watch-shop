"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { AdminButton } from "./AdminButton";

/** Read-only content dialog, using the shared detail dialog geometry and native focus trap. */
export function AdminContentDialog({title, children, footer, onClose}: {title: string; children: ReactNode; footer?: ReactNode; onClose: () => void}) {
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
  return <dialog ref={ref} aria-labelledby={titleId} aria-modal="true" onCancel={event => {event.preventDefault(); onClose();}} onClick={event => {if (event.target === event.currentTarget) onClose();}} className="m-auto w-[calc(100%_-_32px)] max-w-2xl max-h-[calc(100dvh_-_32px)] overflow-y-auto rounded-2xl bg-white p-0 shadow-2xl backdrop:bg-slate-950/25 backdrop:backdrop-blur-[1px]">
    <div className="space-y-4 p-5" onClick={event => event.stopPropagation()}>
      <header className="flex items-start justify-between gap-3"><h2 id={titleId} className="text-lg font-bold leading-7 text-slate-950">{title}</h2><AdminButton iconOnly variant="quiet" density="compact" aria-label="Đóng xem nhanh" onClick={onClose}><X className="h-4 w-4"/></AdminButton></header>
      {children}
      {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">{footer}</footer>}
    </div>
  </dialog>;
}
