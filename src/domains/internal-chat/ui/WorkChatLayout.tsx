"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MessageCircle, ClipboardList } from "lucide-react";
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
  const [mobileThread,setMobileThread]=useState(false);
  const workspace=useRef<HTMLDivElement>(null);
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
  useEffect(()=>{
    if(!mobile)return;
    const measure=()=>{const element=workspace.current;if(!element)return;const viewport=window.visualViewport;const bottom=viewport?viewport.height+viewport.offsetTop:window.innerHeight;const top=Math.max(0,element.getBoundingClientRect().top);const tabs=mobileChat&&mobileThread?0:64; element.style.setProperty("--chat-mobile-height",`${Math.max(240,bottom-top-tabs)}px`);};
    measure();window.addEventListener("resize",measure);window.visualViewport?.addEventListener("resize",measure);
    return()=>{window.removeEventListener("resize",measure);window.visualViewport?.removeEventListener("resize",measure);};
  },[mobile,mobileChat,mobileThread]);
  useEffect(() => {
    const id = params.get("chat"),
      message = params.get("chatMessage"),
      key = `${id}:${message}`;
    if (!id || handled.current === key || !state.bootstrap) return;
    handled.current = key;
    setMobileChat(true);setMobileThread(true);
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
      setMobileChat(true);setMobileThread(true);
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
      <nav className={styles.mobileTabs} aria-label="Điều hướng chính" data-mobile-thread={mobileChat&&mobileThread}>
        <AdminButton variant="quiet" type="button" aria-pressed={mobileChat} onClick={()=>{setMobileChat(true);setMobileThread(false);}}><MessageCircle size={20}/><span>Tin nhắn{unread>0&&<small className={styles.unreadBadge}>{unread>99?"99+":unread}</small>}</span></AdminButton>
        <AdminButton variant="quiet" type="button" aria-pressed={!mobileChat} onClick={()=>setMobileChat(false)}><ClipboardList size={20}/><span>Công việc</span></AdminButton>
      </nav>
      <div
        ref={workspace}
        className={styles.workLayout}
        data-work-visible={workVisible}
        data-chat-workspace
        data-mobile-chat={mobileChat}
        data-mobile-thread={mobileThread}
      >
        <aside
          className={styles.workspaceNavigation}
          aria-label="Menu hội thoại"
        >
          <h2>Trao đổi</h2><h2 className={styles.mobileRosterTitle}>Tin nhắn</h2>
          <div ref={setNavigationTarget} />
        </aside>
        <div className={styles.workPanel}>
          <InternalChatPanel
            userId={userId}
            active={!mobile || (mobileChat&&mobileThread)}
            navigationTarget={navigationTarget}
            onOpenConversation={()=>setMobileThread(true)}
            onBack={mobile?()=>setMobileThread(false):undefined}
            mobileNavigation={mobile}
            workVisible={mobile ? !mobileChat : workVisible}
            onToggleWork={()=>mobile?setMobileChat(false):setWorkVisible(value=>!value)}
            assistant={assistant?.(
              (!mobile || (mobileChat&&mobileThread)) && state.selected === "ben",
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
