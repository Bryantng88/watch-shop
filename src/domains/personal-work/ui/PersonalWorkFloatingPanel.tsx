"use client";
import {AdminPanel,ADMIN_PANEL} from "@/domains/shared/ui/admin-design-contract/AdminPanel";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ADMIN_UI_FOUNDATION as f } from "@/domains/shared/ui/admin-design-contract/admin-ui.foundation";

/** Kept outside the scrolling list so the last row's details remain reachable. */
export function PersonalWorkFloatingPanel({ anchor, children, onClose, role = "group", label, id, className, focusOnOpen = true }: {
  anchor: HTMLElement | null; children: ReactNode; onClose: () => void;
  role?: "group" | "tooltip"; label?: string; id?: string; className?: string; focusOnOpen?: boolean;
}) {
  const [mobile,setMobile]=useState(false);
  useEffect(()=>{const media=matchMedia("(max-width:760px)");const update=()=>setMobile(media.matches);update();media.addEventListener("change",update);return()=>media.removeEventListener("change",update);},[]);
  const panel = useRef<HTMLDivElement>(null), focused = useRef(false);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    // The narrow screen's first render still has mobile=false. Do not position
    // or focus the temporary desktop node before the shared mobile panel mounts.
    if (role!=="tooltip"&&(mobile||matchMedia("(max-width:760px)").matches)||!anchor||!panel.current) return;
    const place=()=>{
      if(!panel.current)return;
      const bounds=anchor.getBoundingClientRect(),box=panel.current.getBoundingClientRect();
      const gutter=f.floating.viewportGutter,gap=f.floating.popoverGap;
      const left=Math.max(gutter,Math.min(bounds.right-box.width,window.innerWidth-box.width-gutter));
      const top=bounds.bottom+box.height+gap<=window.innerHeight-gutter?bounds.bottom+gap:Math.max(gutter,bounds.top-box.height-gap);
      setPosition(current=>current?.left===left&&current.top===top?current:{left,top});
    };
    place();
    const observer=new ResizeObserver(place);observer.observe(panel.current);
    const outside = (e: PointerEvent) => { if (!panel.current?.contains(e.target as Node) && !anchor.contains(e.target as Node)) onClose(); };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") { onClose(); if (role !== "tooltip" && focusOnOpen) anchor.focus(); } };
    const scroll = (e: Event) => {
      const target=e.target;
      if(target instanceof Node&&panel.current?.contains(target))return;
      // Caret/selection can scroll a text input after blur without moving the anchor.
      if(target===document||target===window||target instanceof Element&&target!==anchor&&target.contains(anchor))place();
    };
    document.addEventListener("pointerdown", outside); document.addEventListener("keydown", escape); window.addEventListener("resize", place); window.addEventListener("scroll", scroll, true);
    return () => { observer.disconnect(); document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); window.removeEventListener("resize", place); window.removeEventListener("scroll", scroll, true); };
  }, [anchor, onClose, role, focusOnOpen, mobile]);
  useLayoutEffect(() => {
    if (!position || role !== "group" || !focusOnOpen || focused.current) return;
    focused.current = true;
    const first = panel.current?.querySelector<HTMLElement>("button:not(:disabled),select:not(:disabled),input:not(:disabled),textarea:not(:disabled),a[href]");
    (first || panel.current)?.focus({ preventScroll: true });
  }, [position, role, focusOnOpen]);
  if(mobile&&role!=="tooltip")return <AdminPanel title={label||"Thông tin công việc"} onClose={onClose} dismissOnBackdrop><div className={ADMIN_PANEL.form} ref={panel} role={role} aria-label={label} id={id}>{children}</div></AdminPanel>;
  return createPortal(<div ref={panel} tabIndex={role === "group" ? -1 : undefined} id={id} role={role} aria-label={label} className={className} onClick={e => e.stopPropagation()}
    style={{ position: "fixed", zIndex: role==="tooltip"?f.layers.tooltip:anchor?.closest('[role="dialog"],dialog')?f.layers.dialogPopover:f.layers.popover, left: position?.left ?? f.floating.viewportGutter, top: position?.top ?? f.floating.viewportGutter, width: role === "tooltip" ? 224 : f.floating.popoverWidth, maxWidth: `calc(100vw - ${2*f.floating.viewportGutter}px)`, maxHeight:`calc(100dvh - ${f.floating.maxHeightViewportGutter}px)`, overflowY:"auto", visibility: position ? "visible" : "hidden" }}>{children}</div>, document.body);
}
