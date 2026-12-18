"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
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
  const [mobileChat, setMobileChat] = useState(false),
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
      <div className={styles.workLayout} data-mobile-chat={mobileChat}>
        <div className={styles.workList}>{children}</div>
        <div className={styles.workPanel}>
          <InternalChatPanel userId={userId} active={!mobile || mobileChat} />
        </div>
      </div>
    </>
  );
}
