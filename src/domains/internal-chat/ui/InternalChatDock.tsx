"use client";
import {
  Suspense,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useSearchParams } from "next/navigation";
import { Maximize2, MessageCircle, Minimize2, X } from "lucide-react";
import BenLauncher from "@/domains/ai-assistant/BenLauncher";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { InternalChatPanel } from "./InternalChatPanel";
import { useInternalChat } from "./chat-store";
import styles from "./InternalChat.module.css";

export function InternalChatDock({
  userId,
  live,
  fullPage = false,
  assistant,
}: {
  userId: string;
  live: boolean;
  fullPage?: boolean;
  assistant: (active: boolean) => ReactNode;
}) {
  const [open, setOpen] = useState(fullPage),
    [expanded, setExpanded] = useState(false),
    [mobile, setMobile] = useState(false);
  const launcher = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLElement>(null),
    { store, state } = useInternalChat(userId, open);
  const owner = useId();
  useEffect(()=>{if(fullPage&&!new URLSearchParams(window.location.search).has("chat"))void store.select("ben");},[fullPage,store]);
  const visibilityKey = `watchshop:internal-chat:window:${userId}`;
  const setWindow = useCallback(
    (value: boolean) => {
      setOpen(fullPage || value);
      try {
        sessionStorage.setItem(visibilityKey, value ? "open" : "closed");
      } catch {
        /* In-memory state still works. */
      }
    },
    [fullPage, visibilityKey],
  );
  useEffect(() => {
    if (fullPage) {
      setOpen(true);
      return;
    }
    try {
      setOpen(sessionStorage.getItem(visibilityKey) === "open");
    } catch {
      /* Start collapsed. */
    }
  }, [fullPage, visibilityKey]);
  useEffect(() => {
    if (!open || fullPage) return;
    const frame = requestAnimationFrame(() => {
      const root = panel.current;
      if (!root || root.contains(document.activeElement)) return;
      const target = Array.from(
        root.querySelectorAll<HTMLElement>(
          "textarea:not(:disabled),button:not(:disabled)",
        ),
      ).find(
        (node) => node.getClientRects().length && !node.closest("[hidden]"),
      );
      target?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open, fullPage]);
  useEffect(() => {
    store.setDockOpen(open, owner);
    return () => store.setDockOpen(false, owner);
  }, [store, open, owner]);
  useEffect(() => {
    const viewport = window.visualViewport;
    const update = () => {
      const element = panel.current;
      if (element) {
        element.style.setProperty(
          "--chat-viewport-height",
          `${viewport?.height || window.innerHeight}px`,
        );
        element.style.setProperty(
          "--chat-viewport-top",
          `${viewport?.offsetTop || 0}px`,
        );
      }
      setMobile(window.innerWidth < 640);
    };
    update();
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  useEffect(() => {
    if (!open || !mobile || fullPage) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      if (document.body.style.overflow === "hidden")
        document.body.style.overflow = previous;
    };
  }, [open, mobile, fullPage]);
  useEffect(() => {
    let pendingPrompt: ReturnType<typeof setTimeout> | undefined;
    const openChat = (event: Event) => {
      if(document.querySelector("[data-chat-workspace]"))return;
      const detail = (
        event as CustomEvent<{
          room?: string;
          conversationId?: string;
          prompt?: string;
          assistantConversationId?: string;
        }>
      ).detail;
      setWindow(true);
      const target = detail?.room === "ben" ? "ben" : detail?.room === "ben-review" ? "ben-review" : detail?.conversationId;
      if (target) void store.select(target).catch(() => undefined);
      if(detail?.room==="ben-review"&&detail.assistantConversationId&&!document.querySelector("[data-chat-workspace]"))pendingPrompt=setTimeout(()=>window.dispatchEvent(new CustomEvent("ben-open-conversation",{detail:{id:detail.assistantConversationId}})),0);
      if (detail?.prompt) {
        const prompt = detail.prompt;
        void store.select("ben").then(() => {
          const id = store.getSnapshot().selected;
          store.updateDraft(id, {body: /^@Ben\b/i.test(prompt) ? prompt : "@Ben " + prompt});
        }).catch(() => undefined);
      }
    };
    const openAssistant = () =>
      openChat(
        new CustomEvent("open-internal-chat", { detail: { room: "ben" } }),
      );
    const shortcut = (event: KeyboardEvent) => {
      if (event.altKey && event.code === "KeyB") {
        event.preventDefault();
        setWindow(!open);
      }
    };
    window.addEventListener("open-internal-chat", openChat);
    window.addEventListener("open-local-ai-assistant", openAssistant);
    window.addEventListener("keydown", shortcut);
    return () => {
      window.removeEventListener("open-internal-chat", openChat);
      window.removeEventListener("open-local-ai-assistant", openAssistant);
      window.removeEventListener("keydown", shortcut);
      if (pendingPrompt) clearTimeout(pendingPrompt);
    };
  }, [open, setWindow, store]);
  const close = () => {
    if (fullPage) return;
    setWindow(false);
    requestAnimationFrame(() => launcher.current?.focus());
  };
  const unread =
    state.bootstrap?.conversations.reduce((n, c) => n + c.unreadCount, 0) || 0;
  return (
    <>
      <Suspense fallback={null}>
        <ChatDeepLink
          store={store}
          ready={Boolean(state.bootstrap)}
          open={() => setWindow(true)}
        />
      </Suspense>
      {!fullPage && (
        <BenLauncher
          buttonRef={launcher}
          open={open}
          live={live}
          unreadCount={unread}
          onToggle={() => setWindow(!open)}
        />
      )}
      <aside
        ref={panel}
        hidden={!open && !fullPage}
        role={mobile && !fullPage ? "dialog" : undefined}
        aria-modal={(mobile && !fullPage && open) || undefined}
        aria-label="Hộp hội thoại Ben"
        className={`${styles.dock} ${expanded ? styles.expanded : ""} ${fullPage ? styles.fullPage : ""}`}
        onKeyDown={(event) => {
          if ((event.target as HTMLElement).closest("dialog[open]")) return;
          if (event.key === "Escape" && !fullPage && !event.defaultPrevented) {
            event.preventDefault();
            close();
          }
          if (event.key === "Tab" && mobile && open) {
            const nodes = panel.current?.querySelectorAll<HTMLElement>(
              "button:not(:disabled),textarea:not(:disabled),input:not(:disabled),select:not(:disabled),a[href]",
            );
            const visible = Array.from(nodes || []).filter(
              (n) => n.getClientRects().length && !n.closest("[hidden]"),
            );
            const first = visible[0],
              last = visible.at(-1);
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault();
              last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first?.focus();
            }
          }
        }}
      >
        <div className={styles.dockHeader}>
          <div className={styles.dockBrand}>
            <MessageCircle />
            Trao đổi
          </div>
          <div className={styles.dockControls}>
            {!fullPage && (
              <>
                <AdminButton
                  variant="quiet"
                  iconOnly
                  type="button"
                  className={styles.expandButton}
                  aria-label={
                    expanded ? "Thu về khung gọn" : "Mở rộng hộp hội thoại"
                  }
                  onClick={() => setExpanded((value) => !value)}
                >
                  {expanded ? <Minimize2 /> : <Maximize2 />}
                </AdminButton>
                <AdminButton
                  variant="quiet"
                  iconOnly
                  type="button"
                  aria-label="Thu gọn hộp hội thoại"
                  onClick={close}
                >
                  <X />
                </AdminButton>
              </>
            )}
          </div>
        </div>
        <div className={styles.dockContent}>
          <InternalChatPanel
            userId={userId}
            active={open}
            mode="dock"
            assistant={assistant(open && state.selected === "ben-review")}
          />
        </div>
      </aside>
    </>
  );
}

function ChatDeepLink({
  store,
  ready,
  open,
}: {
  store: ReturnType<typeof useInternalChat>["store"];
  ready: boolean;
  open: () => void;
}) {
  const params = useSearchParams(),
    handled = useRef("");
  useEffect(() => {
    const id = params.get("chat"),
      message = params.get("chatMessage"),
      key = `${id}:${message}`;
    if (!ready || !id || handled.current === key) return;
    handled.current = key;
    open();
    void (message ? store.around(id, message) : store.select(id)).catch(
      () => undefined,
    );
  }, [params, ready, store, open]);
  return null;
}
