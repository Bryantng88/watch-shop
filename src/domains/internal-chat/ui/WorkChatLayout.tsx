"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { useInternalChatAssistant } from "./InternalChatAssistantContext";
import { InternalChatPanel } from "./InternalChatPanel";
import { useInternalChat } from "./chat-store";
import styles from "./InternalChat.module.css";

export function WorkChatLayout({
  userId,
  disabled = false,
  children,
}: {
  userId: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  const assistant = useInternalChatAssistant();
  const [workVisible,setWorkVisible] = useState(true);
  const [navigationTarget, setNavigationTarget] = useState<HTMLElement | null>(
    null,
  );
  const [mobileChat, setMobileChat] = useState(true),
    [mobile, setMobile] = useState(false),
    { store, state } = useInternalChat(
      userId,
      !disabled && (!mobile || mobileChat),
    );
  const params = useSearchParams(),
    handled = useRef("");
  useEffect(() => {
    const media = matchMedia("(max-width:760px)"),
      update = () => setMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    const id = params.get("chat"),
      message = params.get("chatMessage"),
      key = `${id}:${message}`;
    if (!id || handled.current === key || !state.bootstrap) return;
    handled.current = key;
    setMobileChat(true);
    void (message ? store.around(id, message) : store.select(id)).catch(
      () => undefined,
    );
  }, [params, state.bootstrap, store]);
  useEffect(() => {
    if (disabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const open = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          room?: string;
          conversationId?: string;
          prompt?: string;
          assistantConversationId?: string;
        }>
      ).detail;
      setMobileChat(true);
      const target =
        event.type === "open-local-ai-assistant" || detail?.room === "ben"
          ? "ben"
          : detail?.conversationId;
      if (target) void store.select(target).catch(() => undefined);
      if(detail?.assistantConversationId)timer=setTimeout(()=>window.dispatchEvent(new CustomEvent("ben-open-conversation",{detail:{id:detail.assistantConversationId}})),0);
      if (detail?.prompt)
        timer = setTimeout(
          () =>
            window.dispatchEvent(
              new CustomEvent("ben-compose-request", {
                detail: { prompt: detail.prompt },
              }),
            ),
          0,
        );
    };
    window.addEventListener("open-internal-chat", open);
    window.addEventListener("open-local-ai-assistant", open);
    return () => {
      window.removeEventListener("open-internal-chat", open);
      window.removeEventListener("open-local-ai-assistant", open);
      if (timer) clearTimeout(timer);
    };
  }, [disabled, store]);
  if (disabled) return <>{children}</>;
  const unread =
    state.bootstrap?.conversations.reduce((n, c) => n + c.unreadCount, 0) || 0;
  return (
    <>
      <div className={styles.mobileTabs}>
        <AdminButton
          variant="quiet"
          type="button"
          aria-pressed={!mobileChat}
          onClick={() => setMobileChat(false)}
        >
          Công việc
        </AdminButton>
        <AdminButton
          variant="quiet"
          type="button"
          aria-pressed={mobileChat}
          onClick={() => setMobileChat(true)}
        >
          Chat nội bộ{unread > 0 ? ` · ${unread}` : ""}
        </AdminButton>
      </div>
      <div
        className={styles.workLayout}
        data-work-visible={workVisible}
        data-chat-workspace
        data-mobile-chat={mobileChat}
      >
        <aside
          className={styles.workspaceNavigation}
          aria-label="Menu hội thoại"
        >
          <h2>Trao đổi</h2>
          <div ref={setNavigationTarget} />
        </aside>
        <div className={styles.workPanel}>
          <InternalChatPanel
            userId={userId}
            active={!mobile || mobileChat}
            navigationTarget={navigationTarget}
            workVisible={mobile ? !mobileChat : workVisible}
            onToggleWork={()=>mobile?setMobileChat(false):setWorkVisible(value=>!value)}
            assistant={assistant?.(
              (!mobile || mobileChat) && state.selected === "ben",
            )}
          />
        </div>
        <div className={styles.workList} aria-label="Khu vực công việc">
          {children}
        </div>
      </div>
    </>
  );
}
