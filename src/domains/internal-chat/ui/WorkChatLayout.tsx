"use client";
import {AdminWorkspaceNavigationHeader} from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceHeading";
import {AdminWorkspaceManagement,AdminWorkspaceChromeProvider} from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceChrome";

import { useEffect, useLayoutEffect, useCallback, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {useAdminSplitResize} from "@/domains/shared/ui/admin-design-contract/AdminSplitResize";
import { MobileBusinessNavigation,useMobileBusiness } from "@/domains/shared/ui/navigation/MobileBusinessNavigation";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { InternalChatPanel } from "./InternalChatPanel";
import { useInternalChat } from "./chat-store";
import styles from "./InternalChat.module.css";
import surfaces from "@/domains/shared/ui/admin-design-contract/AdminChatSurface.module.css";
import { ADMIN_CHAT_SURFACE_STYLE } from "@/domains/shared/ui/admin-design-contract/AdminChatSurface";

const THREE_PANE_MIN_WIDTH = 1000;
const CHAT_MIN_WIDTH = 360;
const WORK_MIN_WIDTH = 400;

export function WorkChatLayout({
  userId,
  disabled = false,
  canViewWork = true,
  children,
}: {
  userId: string;
  disabled?: boolean;
  canViewWork?: boolean;
  children: ReactNode;
}) {
  const business=useMobileBusiness();
  const params=useSearchParams();
  const [headerActionsTarget,setHeaderActionsTarget]=useState<HTMLDivElement|null>(null);
  const [mobileThread,setMobileThread]=useState(false);
  const [retrying,setRetrying]=useState(false);
  const workspace=useRef<HTMLDivElement>(null);
  const [workspaceWidth,setWorkspaceWidth]=useState(0);
  const lastLayout=useRef<{width:number;mobile:boolean}|null>(null);
  const lastFocusedPane=useRef<"messages"|"work"|null>(null);
  const focusRevealedWork=useRef(false);
  const [workVisible,setWorkVisible] = useState(true);
  const wideWorkspace=workspaceWidth>=THREE_PANE_MIN_WIDTH;
  const rosterPane=useAdminSplitResize(workspace,"admin:chat:roster-width:v1",true,{gap:0,initialWidth:240,minWidth:180,maxWidth:360,minContentWidth:canViewWork&&workVisible&&wideWorkspace?WORK_MIN_WIDTH+CHAT_MIN_WIDTH:520,collapseWidth:761,collapsible:false,label:"Điều chỉnh độ rộng danh sách hội thoại"});
  const workPane=useAdminSplitResize(workspace,"admin:chat:work-width:v1",canViewWork,{gap:0,initialWidth:420,minWidth:WORK_MIN_WIDTH,maxWidth:800,minContentWidth:rosterPane.width+CHAT_MIN_WIDTH,collapseWidth:THREE_PANE_MIN_WIDTH,collapsible:false,direction:-1,label:"Điều chỉnh độ rộng công việc"});
  const [navigationTarget, setNavigationTarget] = useState<HTMLElement | null>(
    null,
  );
  const [mobileChat, setMobileChat] = useState(()=>!(canViewWork&&params.get("section")==="work")),
    [mobile, setMobile] = useState(false),
    { store, state } = useInternalChat(
      userId,
      !disabled,
    );
  const compactWorkspace=canViewWork&&!mobile&&!wideWorkspace;
  const displayedWork=canViewWork&&(compactWorkspace?!mobileChat:workVisible);
  // Move focus after React commits the revealed pane, never into its hidden DOM.
  useLayoutEffect(()=>{
    if(!focusRevealedWork.current)return;
    focusRevealedWork.current=false;
    if(!compactWorkspace||mobileChat)return;
    const pane=workspace.current?.querySelector<HTMLElement>('[data-chat-pane="work"]');
    const target=pane?.querySelector<HTMLElement>('[data-work-toolbar] button:not(:disabled)')||pane;
    target?.focus({preventScroll:true});
  },[compactWorkspace,mobileChat]);
  const handled = useRef("");
  useEffect(() => {
    const media = matchMedia("(max-width:760px)"),
      update = () => setMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useLayoutEffect(() => {
    const element = workspace.current;
    if (!element) return;
    const frame = element.closest("main");
    const measure = () => {
      const width=element.clientWidth,isPhone=window.matchMedia("(max-width:760px)").matches;
      const previous=lastLayout.current;
      if(previous&&((previous.width>=THREE_PANE_MIN_WIDTH&&width<THREE_PANE_MIN_WIDTH)||(!previous.mobile&&isPhone))){
        const focused=document.activeElement;
        // A breakpoint can hide/blur the focused editor before ResizeObserver
        // runs. Preserve the last actual content focus across that brief gap.
        const pane=element.querySelector('[data-chat-pane="messages"]')?.contains(focused)?"messages":element.querySelector('[data-chat-pane="work"]')?.contains(focused)?"work":!focused||focused===document.body?lastFocusedPane.current:null;
        if(pane==="messages"){
          setMobileChat(true);
          if(isPhone)setMobileThread(true);
        }else if(pane==="work")setMobileChat(false);
      }
      lastLayout.current={width,mobile:isPhone};
      setWorkspaceWidth(width);
      const viewport = window.visualViewport;
      const bottom = Math.min(viewport ? viewport.height + viewport.offsetTop : window.innerHeight, frame?.getBoundingClientRect().bottom ?? window.innerHeight);
      const top = Math.max(0, element.getBoundingClientRect().top);
      const tabs = mobile && !(mobileChat && mobileThread) ? 64 : 0;
      element.style.setProperty("--chat-workspace-height", `${Math.max(0, bottom - top - tabs)}px`);
    };
    const observer = new ResizeObserver(measure);
    if (frame) observer.observe(frame);
    observer.observe(element);
    measure();
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, [mobile, mobileChat, mobileThread, workVisible]);
  useEffect(()=>{if(canViewWork&&params.get("section")==="work")setMobileChat(false);},[params,canViewWork]);
  useEffect(()=>{if(mobileThread&&mobileChat&&state.selected!=="common"&&state.selected!=="ben"&&state.selected!=="ben-review")business.setConversation(state.selected);},[mobileThread,mobileChat,state.selected,business]);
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
          : detail?.room === "ben-review" ? "ben-review" : detail?.conversationId;
      if (target) void store.select(target).catch(() => undefined);

      if (detail?.prompt) {
        const prompt = detail.prompt;
        void store.select("ben").then(() => {
          const id = store.getSnapshot().selected;
          store.updateDraft(id, {body: prompt});
        }).catch(() => undefined);
      }
    };
    window.addEventListener("open-internal-chat", open);
    window.addEventListener("open-local-ai-assistant", open);
    return () => {
      window.removeEventListener("open-internal-chat", open);
      window.removeEventListener("open-local-ai-assistant", open);
      if (timer) clearTimeout(timer);
    };
  }, [disabled, store]);
  const unread =
    (state.bootstrap?.conversations.reduce((n, c) => n + c.unreadCount, 0) || 0)+(state.notificationPage?.unreadCount||0);
  const showMessages=useCallback(()=>{setMobileChat(true);setMobileThread(false);},[]);
  const showWork=useCallback(()=>setMobileChat(false),[]);
  const chatNavigation=useMemo(()=>({active:mobileChat?"messages" as const:"work" as const,hidden:mobileChat&&mobileThread,unread,onMessages:showMessages,onWork:showWork}),[mobileChat,mobileThread,unread,showMessages,showWork]);
  const {navigationInShell,registerChatNavigation}=business;
  useLayoutEffect(()=>{if(!disabled&&navigationInShell)return registerChatNavigation(chatNavigation);},[disabled,navigationInShell,registerChatNavigation,chatNavigation]);
  if (disabled) return <>{children}</>;
  return (
    <AdminWorkspaceChromeProvider onReveal={()=>{setWorkVisible(true);if(mobile||compactWorkspace)setMobileChat(false);}}>
      {!navigationInShell&&<MobileBusinessNavigation {...chatNavigation}/>}
      {mobile&&business.pushControls&&<AdminWorkspaceManagement>{business.pushControls}</AdminWorkspaceManagement>}
      <div
        ref={workspace}
        className={styles.workLayout}
        style={{...ADMIN_CHAT_SURFACE_STYLE,"--chat-roster-width":`${rosterPane.width}px`,"--chat-work-width":`${workPane.width}px`} as CSSProperties}
        data-resizing={rosterPane.resizing||workPane.resizing||undefined}
        data-work-visible={displayedWork}
        data-chat-layout={mobile?"mobile":compactWorkspace?"compact":"wide"}
        data-chat-workspace
        data-mobile-chat={mobileChat}
        data-mobile-thread={mobileThread}
      >
        <aside
          className={styles.workspaceNavigation}
          aria-label="Menu hội thoại"
        >
          <AdminWorkspaceNavigationHeader mobileTab title={mobile?"Tin nhắn":"Trao đổi"} className={`${styles.chatNavigationHeader} ${mobile ? surfaces.header : ""}`} actions={<><div ref={setHeaderActionsTarget}/></>}/>

          <div className={styles.rosterStatus}>
            {state.error ? <div role="alert"><p>{state.error}</p>{state.expired ? <Link href="/login?next=%2Fadmin%2Fpersonal-work">Đăng nhập lại</Link> : <AdminButton variant="secondary" density="compact" disabled={retrying} onClick={()=>{setRetrying(true);void store.refresh().finally(()=>setRetrying(false));}}>{retrying?"Đang thử lại…":"Thử tải lại hội thoại"}</AdminButton>}</div> : !state.bootstrap ? <p role="status">Đang tải hội thoại…</p> : !state.bootstrap.conversations.length&&!state.bootstrap.people.some(person=>person.id!==userId) ? <p role="status">Chưa có hội thoại khả dụng.</p> : null}
          </div>
          <div ref={setNavigationTarget} />
        </aside>
        <div {...rosterPane.separatorProps} className={`${styles.paneResize} ${styles.rosterResize}`}/>
        <div className={styles.workPanel} data-chat-pane="messages" onFocusCapture={()=>{lastFocusedPane.current="messages";}}>
          <InternalChatPanel
            userId={userId}
            active={mobile?(mobileChat&&mobileThread):(!compactWorkspace||mobileChat)}
            navigationTarget={navigationTarget}
            headerActionsTarget={headerActionsTarget}
            onOpenConversation={()=>{setMobileChat(true);setMobileThread(true);}}
            onBack={mobile?()=>setMobileThread(false):undefined}
            mobileNavigation={mobile}
            workVisible={canViewWork&&((mobile||compactWorkspace)?!mobileChat:workVisible)}
            onToggleWork={canViewWork?()=>{
              if(mobile||compactWorkspace){
                focusRevealedWork.current=compactWorkspace;
                setMobileChat(false);
              }else setWorkVisible(value=>!value);
            }:undefined}
          />
        </div>
        {canViewWork&&<div {...workPane.separatorProps} className={`${styles.paneResize} ${styles.workResize}`}/>}
        {canViewWork&&<div className={styles.workList} data-chat-pane="work" tabIndex={-1} aria-label="Khu vực công việc" onFocusCapture={()=>{lastFocusedPane.current="work";}}>
          <AdminWorkspaceChromeProvider>{children}</AdminWorkspaceChromeProvider>
        </div>}
      </div>
    </AdminWorkspaceChromeProvider>
  );
}

