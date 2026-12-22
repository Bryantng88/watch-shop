"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { MoreHorizontal, Reply } from "lucide-react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import styles from "./InternalChat.module.css";

type ActionOrigin = "hold" | "menu" | "keyboard";
/** Touch holds open the shared action sheet; pointer users get Reply and More on hover. */
export function ChatMessageBody({
  children,
  label,
  available,
  animate = false,
  canReply,
  onReply,
  onActions,
}: {
  children: ReactNode;
  label: string;
  available: boolean;
  animate?: boolean;
  canReply: boolean;
  onReply: () => void;
  onActions: (origin: ActionOrigin) => void;
}) {
  const [entering,setEntering]=useState(()=>animate&&typeof window!=="undefined"&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(()=>{
    if(!entering)return;
    const media=window.matchMedia("(prefers-reduced-motion: reduce)"),stop=()=>{if(media.matches)setEntering(false);};
    stop();media.addEventListener("change",stop);return()=>media.removeEventListener("change",stop);
  },[entering]);
  const press = useRef<{
    x: number;
    y: number;
    timer: ReturnType<typeof setTimeout>;
    opened: boolean;
    dispose: () => void;
  } | null>(null);
  const touch = useRef(false),
    suppressClick = useRef(false);
  const cancel = useCallback(() => {
    if (press.current) {
      clearTimeout(press.current.timer);
      press.current.dispose();
    }
    press.current = null;
  }, []);
  useEffect(() => {
    if (!available) cancel();
    return cancel;
  }, [available, cancel]);
  const interactive = (target: EventTarget | null) =>
    target instanceof Element &&
    Boolean(
      target.closest('button,input,textarea,select,[contenteditable="true"]'),
    );
  function hold() {
    if (!press.current || press.current.opened) return;
    clearTimeout(press.current.timer);
    press.current.opened = true;
    suppressClick.current = true;
    onActions("hold");
  }
  return (
    <div
      className={styles.messageBody}
      data-entering={entering || undefined}
      onAnimationEnd={event=>{if(event.target===event.currentTarget)setEntering(false);}}
      role="group"
      tabIndex={available ? 0 : undefined}
      aria-label={available ? label : undefined}
      aria-keyshortcuts={available ? "Enter Shift+F10" : undefined}
      onPointerDown={(event) => {
        cancel();
        suppressClick.current = false;
        touch.current =
          event.pointerType === "touch" || event.pointerType === "pen";
        if (
          !available ||
          !touch.current ||
          event.button !== 0 ||
          !event.isPrimary ||
          interactive(event.target)
        )
          return;
        press.current = {
          x: event.clientX,
          y: event.clientY,
          opened: false,
          timer: setTimeout(hold, 500),
          dispose: () => window.removeEventListener("scroll", cancel, true),
        };
        window.addEventListener("scroll", cancel, true);
      }}
      onPointerMove={(event) => {
        const current = press.current;
        if (
          current &&
          Math.hypot(event.clientX - current.x, event.clientY - current.y) > 10
        )
          cancel();
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onPointerLeave={cancel}
      onContextMenu={(event) => {
        if (available && touch.current && !interactive(event.target)) {
          event.preventDefault();
          hold();
        }
      }}
      onClickCapture={(event) => {
        if (suppressClick.current) {
          suppressClick.current = false;
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      onKeyDown={(event) => {
        suppressClick.current = false;
        if (!available || event.target !== event.currentTarget) return;
        if (
          event.key === "Enter" ||
          event.key === " " ||
          (event.shiftKey && event.key === "F10")
        ) {
          event.preventDefault();
          onActions("keyboard");
        }
      }}
    >
      {children}
      {available && (
        <div
          className={styles.messageActionBar}
          role="toolbar"
          aria-label="Thao tác tin nhắn"
        >
          {canReply && (
            <AdminButton
              type="button"
              variant="quiet"
              iconOnly
              density="compact"
              className={styles.messageAction}
              title="Trả lời tin nhắn"
              aria-label="Trả lời tin nhắn"
              onClick={onReply}
            >
              <Reply aria-hidden="true" />
            </AdminButton>
          )}
          <AdminButton
            type="button"
            variant="quiet"
            iconOnly
            density="compact"
            className={styles.messageAction}
            title="Thêm thao tác"
            aria-label="Thêm thao tác tin nhắn"
            aria-haspopup="dialog"
            onClick={() => onActions("menu")}
          >
            <MoreHorizontal aria-hidden="true" />
          </AdminButton>
        </div>
      )}
    </div>
  );
}
