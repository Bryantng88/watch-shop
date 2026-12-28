"use client";
import { chatRosterPeople } from "../shared/chat-roster";
import {chatMentionIds,insertChatMention} from "../shared/chat-mentions";
import {ChatImageAttachment} from "./ChatImageAttachment";
import {UnreadBadge} from "@/domains/shared/ui/badge/UnreadBadge";
import {AdminWorkspaceCreate,AdminWorkspaceManagement} from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceChrome";
import { CHAT_ATTACHMENT_LIMIT } from "../shared/chat-limits";
import { chatReplyImage, chatReplyPreview } from "../shared/chat-reply-preview";
import { ChatDeliveryStatus } from "./ChatDeliveryStatus";
import { ChatSoundControl } from "./ChatSoundControl";
import {ChatBenResult} from "./ChatBenResult";
import { ChatMessageBody } from "./ChatMessageBody";
import { ADMIN_CHAT_SURFACE_STYLE } from "@/domains/shared/ui/admin-design-contract/AdminChatSurface";
import {NotificationAvatar} from "@/domains/notification/ui/NotificationAvatar";
import {NotificationConversation} from "@/domains/notification/ui/NotificationConversation";
import {NOTIFICATION_CONVERSATION_ID} from "@/domains/notification/shared/conversation";
import {chatObservedActivity,chatIsRecentlyActive,chatLastAccess,chatPreviewText,startsChatTimeBlock,chatTimeBlockLabel,chatDeliveryLabel} from "../shared/chat-presentation";
import {BenAccessChatReview} from "@/domains/user/ui/BenAccessChatReview";
import {AdminPanel,ADMIN_PANEL} from "@/domains/shared/ui/admin-design-contract/AdminPanel";
import {chatClock,chatFullTime,chatPreviewTime,chatPersonLabel,sameChatBurst} from "../shared/chat-presentation";
import { ChatMediaComposer, type ChatMediaHandle } from "./ChatMediaComposer";
import { ChatReferenceMobileView } from "./ChatReferenceMobileView";
import { ChatHistoryBrowser } from "./ChatHistoryBrowser";
import { ChatStoragePanel } from "./ChatStoragePanel";
import { ChatGroupEditor } from "./ChatGroupEditor";
import { ChatGroupCreate } from "./ChatGroupCreate";
import { PersonalVaultPanel } from "./PersonalVaultPanel";
import { VaultTransferReview } from "./VaultTransferReview";
import { ChatReferencePicker } from "./ChatReferencePicker";
import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import Image from "next/image";
import {
  Plus,
  Camera,
  Loader2,
  Copy,
  Reply,
  ArrowLeft,
  ArrowUpRight,
  ChevronRight,
  AtSign,
  Bell,
  BellOff,
  Info,
  HardDrive,
  PanelRight,
  ClipboardList,
  FileText,
  ImagePlus,
  MessageCircle,
  Paperclip,
  Search,
  Send,
  Sparkles,
  Users,
  Watch,
  X,
} from "lucide-react";
import { AdminRowActionMenu, type AdminRowMenuAction } from "@/domains/shared/ui/admin-design-contract/AdminRowActionMenu";
import { AdminAvatarImage } from "@/domains/shared/ui/admin-design-contract/AdminAvatarImage";
import { resolveMediaPreviewSrc } from "@/lib/media-profile";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import type {
  ChatMessage,
  ChatPerson,
  ChatReceipt,
  ChatReceiptBatch,
  ChatReferenceInput,
  ChatReference,
} from "../shared/chat.types";
import { emptyChatDraft } from "../shared/chat.types";
import { latestDeliveryMessages } from "../shared/chat-delivery";
import { currentChatConversation, useInternalChat } from "./chat-store";
import styles from "./InternalChat.module.css";
import surfaces from "@/domains/shared/ui/admin-design-contract/AdminChatSurface.module.css";

const NO_MESSAGES: ChatMessage[] = [];
const messageRenderKey=(message:ChatMessage)=>`${message.sender?.id||"system"}:${message.requestId||message.id}`;
const NO_TYPERS: import("../shared/chat.types").ChatTyping[] = [];
function ReplyExcerpt({ text, imageUrl }: { text: string; imageUrl?: string }) {
  return <div className={styles.replyExcerpt}>
    {imageUrl && <Image key={imageUrl} className={styles.replyThumbnail} src={imageUrl} alt="" width={32} height={32} loading="lazy" unoptimized onError={event => { event.currentTarget.hidden = true; }}/>}
    <span className={styles.replyExcerptText} title={text}>{text}</span>
  </div>;
}
function Button(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <AdminButton
      variant="contextual"
      density="compact"
      type="button"
      {...props}
    />
  );
}
function Avatar({
  person,
}: {
  person: { name: string; avatarUrl?: string | null } | null;
}) {
  const src = resolveMediaPreviewSrc(person?.avatarUrl);
  const fallback = person?.name?.slice(0, 1) || "?";
  return (
    <span className={styles.avatar} role="img" aria-label={person?.name || "Thành viên đã rời hệ thống"} title={person?.name || "Thành viên đã rời hệ thống"}>
      {src ? <AdminAvatarImage src={src} fallback={fallback} /> : fallback}
    </span>
  );
}
function GroupAvatar({people}:{people:ChatPerson[]}) {
  return <span className={styles.groupAvatar} aria-hidden="true">
    {people.slice(0,2).map(person=><Avatar key={person.id} person={person}/>)}
    {people.length>2&&<span className={styles.groupAvatarCount}>{people.length-2>99?"99+":`+${people.length-2}`}</span>}
    {!people.length&&<Users/>}
  </span>;
}
const icons = {
  WORK: ClipboardList,
  WATCH: Watch,
  ORDER: FileText,
  SERVICE: ClipboardList,
};
const kindNames = {
  WORK: "Công việc",
  WATCH: "Đồng hồ",
  ORDER: "Đơn hàng",
  SERVICE: "Phiếu dịch vụ",
};
const time=chatFullTime;
function ConversationMeta({message,unread=0,reader}:{message?:{createdAt:string}|null;unread?:number;reader?:{person:ChatPerson;readAt:string}|null}) {
  if(!message&&!unread)return null;
  const seen=reader&&Number.isFinite(Date.parse(reader.readAt))?reader:null;
  return <span className={styles.navMeta}>{message&&(seen?<span className={styles.navSeen} role="img" aria-label={`${seen.person.name} đã xem`} title={`${seen.person.name} đã xem · ${time(seen.readAt)}\nTin cuối · ${time(message.createdAt)}`}><span aria-hidden="true"><Avatar person={seen.person}/></span></span>:<time dateTime={message.createdAt} title={time(message.createdAt)}>{chatPreviewTime(message.createdAt)}</time>)}{unread>0&&<UnreadBadge count={unread} label={`${unread} tin nhắn chưa đọc`}/>}</span>;
}

function Modal({title,onClose,children,actionSheet=false,busy=false}:{title:string;onClose:()=>void;children:ReactNode;actionSheet?:boolean;busy?:boolean}) {
  return <AdminPanel title={title} onClose={onClose} busy={busy} dismissOnBackdrop closeLabel="Đóng cửa sổ"><div className={styles.panelContent} data-action-sheet={actionSheet||undefined}>{children}</div></AdminPanel>;
}
export function openInternalBen(prompt?: string) {
  window.dispatchEvent(
    new CustomEvent("open-internal-chat", { detail: { room: "ben", prompt } }),
  );
}
type NotificationItem = {
  id: string;
  title: string;
  body: string;
  conversationId: string;
  messageId: string;
  createdAt: string | null;
};
type ModalState =
  | { kind: "history"; section?:"search"|"files"|"references" }
  | { kind: "storage" }
  | { kind: "group"; groupId?:string }
  | { kind:"vaultInfo" }
  | { kind:"createGroup" }
  | { kind:"groups" }
  | { kind: "people" }
  | { kind: "actions"; message: ChatMessage; showReply?: boolean }
  | { kind: "receipts"; message: ChatMessage }
  | { kind: "notifications" }
  | { kind: "reference" };
export function InternalChatPanel({
  userId,
  active = true,
  mode = "work",
  onRequestBen = openInternalBen,
  navigationTarget,
  headerActionsTarget,
  workVisible,
  onToggleWork,
  onOpenConversation,
  onBack,
  mobileNavigation=false,
}: {
  userId: string;
  active?: boolean;
  mode?: "work" | "dock";
  assistant?: ReactNode;
  onRequestBen?: (prompt?: string) => void;
  navigationTarget?: HTMLElement | null;
  headerActionsTarget?: HTMLElement | null;
  workVisible?: boolean;
  onToggleWork?: () => void;
  onOpenConversation?: () => void;
  onBack?: () => void;
  mobileNavigation?: boolean;
}) {
  const { store, state } = useInternalChat(userId, active),
    conversation = currentChatConversation(
      state.bootstrap?.conversations,
      state.selected,
    ),
    id = conversation?.id || "";
  const [modalBusy,setModalBusy]=useState(false);
  const [delivery,setDelivery]=useState<{conversationId:string;messages:ChatReceiptBatch}|null>(null);
  const vault=Boolean(conversation?.isVault),vaultRoom=state.bootstrap?.conversations.find(room=>room.isVault);
  const [mobileReference,setMobileReference]=useState<ChatReference|null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [showHistoricalPeople, setShowHistoricalPeople] = useState(false);
  const [inbox, setInbox] = useState(false),
    [query, setQuery] = useState(""),
    [picker, setPicker] = useState<"people" | "ben" | ChatReferenceInput["type"] | null>(null),
    [modal, setModal] = useState<ModalState | null>(null),
    [receipts, setReceipts] = useState<ChatReceipt[] | null>(null),
    [notifications, setNotifications] = useState<NotificationItem[] | null>(
      null,
    ),
    [localErrors, setLocalErrors] = useState<Record<string, string>>({}),
    [modalError, setModalError] = useState(""),
    [uploading, setUploading] = useState<Record<string, boolean>>({}),
    [busy, setBusy] = useState(false),
    [opening, setOpening] = useState<string|null>(null),
    [jump, setJump] = useState<string | null>(null);
  const [viewingLatest,setViewingLatest]=useState(true);
  const [benResult,setBenResult]=useState<string|null>(null);
  useEffect(()=>setBenResult(null),[state.selected]);
  const accessFingerprint=useRef("");
  const entrySnapshot=useRef({id:"",keys:new Set<string>(),latest:BigInt(0),ready:false});
  const entryUnread=useRef<{id:string;through:bigint}|null>(null);
  const scroller = useRef<HTMLDivElement>(null),
    textarea = useRef<HTMLTextAreaElement>(null),
    mediaComposer = useRef<ChatMediaHandle>(null),
    atBottom = useRef(true),
    followLatest = useRef(true),
    lastThreadVisible = useRef(false),
    lastScrollPosition = useRef({ id: "", top: 0, height: 0 }),
    lastConversation = useRef(""),
    lastRead = useRef({ id: "", message: "", at: 0 }),
    readTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    marking = useRef(false);
  const benActivity=state.benActivity[id],typers=state.typing[id]||NO_TYPERS;
  useEffect(()=>{if(!active||!id)return;return()=>store.typing(id,false);},[id,active,store]);
  useEffect(()=>{if(!typers.length)return;const delay=Math.max(1,Math.min(...typers.map(person=>Date.parse(person.expiresAt)))-Date.now());const expiry=setTimeout(()=>store.expireTyping(id),delay);return()=>clearTimeout(expiry);},[id,typers,store]);
  const messages = state.messages[id] || NO_MESSAGES,
    draft = state.drafts[id] || emptyChatDraft(),
    people = state.bootstrap?.people || [],
    sending = Boolean(state.sending[id]),
    ben = state.selected === "ben-review";
  const otherActivity=conversation?.kind==="DIRECT"&&conversation.other?chatObservedActivity(conversation.other.id,conversation.other.lastActiveAt,messages,state.reads[id]?.states||[]):null;
  const entryReady=Boolean(state.reads[id]),entryLoading=Boolean(state.loading[id]);
  const inHistory = Boolean(state.historyMode[id]);
  // Initial unread history survives failed read acknowledgements. Fresh live
  // messages at the bottom must not insert a new divider and shift the bubbles.
  const entryUnreadKey=id+":"+(conversation?.accessRevision||"");
  useLayoutEffect(()=>{
    if(!entryReady||entryLoading)return;
    if(entryUnread.current?.id!==entryUnreadKey)entryUnread.current={id:entryUnreadKey,through:messages.reduce((max,message)=>{const value=BigInt(message.sequence||"0");return value>max?value:max;},BigInt(0))};
  },[entryUnreadKey,entryReady,entryLoading,messages]);
  useLayoutEffect(()=>{
    const previous=entrySnapshot.current;
    if(previous.id===id&&!messages.length&&entryLoading){
      if(previous.keys.size||!previous.ready)entrySnapshot.current={id,keys:new Set(),latest:BigInt(0),ready:false};
      return;
    }
    const replacingPage=previous.id===id&&previous.keys.size>0&&!messages.length;
    entrySnapshot.current={id,keys:new Set(messages.map(messageRenderKey)),latest:messages.reduce((max,message)=>{const value=BigInt(message.sequence||"0");return value>max?value:max;},BigInt(0)),ready:entryReady&&!replacingPage};
  },[id,messages,entryReady,entryLoading]);
  const latestOutgoing=[...messages].reverse().find(message=>!message.ben&&message.sender?.id===userId);
  const deliveryMessages = vault ? [] : latestDeliveryMessages(messages, userId, conversation?.kind === "COMMON");
  const deliveryIds = new Set(deliveryMessages.map(message=>message.id));
  const deliveryKey = deliveryMessages.map(message=>message.id).join(",");
  const canReadDelivery=Boolean(active&&id&&!vault&&!state.historyMode[id]&&deliveryKey);
  const readFingerprint=(state.reads[id]?.states||[]).map(row=>`${row.userId}:${row.sequence}:${row.readAt}`).sort().join("|")+":"+(conversation?.lastReadSequence||"");
  useEffect(()=>{
    if(!canReadDelivery||!deliveryKey)return;
    const controller=new AbortController();
    let live=true,pending=false;
    // Use recipients captured at send time, never current membership or last access.
    const load=()=>{
      if(!live||pending||document.visibilityState!=="visible")return;
      pending=true;
      void store.receiptBatch(id,deliveryKey.split(","),controller.signal).then(rows=>{
        if(live)setDelivery({conversationId:id,messages:rows});
      }).catch(()=>{/* Retain a confirmed receipt during a transient failure. */}).finally(()=>{pending=false;});
    };
    load();document.addEventListener("visibilitychange",load);window.addEventListener("focus",load);
    return()=>{live=false;controller.abort();document.removeEventListener("visibilitychange",load);window.removeEventListener("focus",load);};
  },[canReadDelivery,id,deliveryKey,readFingerprint,store,conversation?.accessRevision]);
  useLayoutEffect(() => {
    const input = textarea.current;
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
  }, [draft.body, id]);
  useEffect(() => { setToolsOpen(false); }, [id]);
  const groups = state.bootstrap?.conversations.filter(c => c.kind === "COMMON") || [];
  const roster = chatRosterPeople(people, state.bootstrap?.conversations || [], userId);
  const inboxPeople = roster.all;
  const eligiblePeople =
    conversation?.kind === "DIRECT"
      ? inboxPeople.filter(
          (p) => p.id === userId || p.id === conversation.other?.id,
        )
      : people.filter(p => !conversation?.memberIds || conversation.memberIds.includes(p.id));
  useEffect(()=>{const fingerprint=id+":"+(conversation?.accessRevision||"");if(accessFingerprint.current!==fingerprint){accessFingerprint.current=fingerprint;setModal(null);setReceipts(null);setNotifications(null);}},[id,conversation?.accessRevision,conversation?.lastReadSequence]);
  const initialUnreadThrough=entryUnread.current?.id===entryUnreadKey?entryUnread.current.through:messages.reduce((max,message)=>{const value=BigInt(message.sequence||"0");return value>max?value:max;},BigInt(0));
  const firstUnread=messages.find(m=>m.sequence!=="0"&&BigInt(m.sequence)>BigInt(conversation?.lastReadSequence||"0")&&m.sender?.id!==userId&&(!viewingLatest||BigInt(m.sequence)<=initialUnreadThrough))?.id;
  const sortedPeople=[...(showHistoricalPeople ? roster.historical : roster.active)].filter(p=>p.name.toLocaleLowerCase("vi").includes(query.toLocaleLowerCase("vi"))).sort((a,b)=>{
    const stamp=(person:ChatPerson)=>state.bootstrap?.conversations.find(c=>c.kind==="DIRECT"&&c.other?.id===person.id)?.lastMessage?.createdAt||"";
    return stamp(b).localeCompare(stamp(a))||a.name.localeCompare(b.name,"vi");
  });
  const openingPerson=opening?.startsWith("person:")?inboxPeople.find(person=>person.id===opening.slice(7)):undefined;
  const openingOther=Boolean(openingPerson&&(conversation?.kind!=="DIRECT"||conversation.other?.id!==openingPerson.id));
  const threadVisible = active && !inbox && !ben && !openingOther;
  const error = localErrors[id] || state.errors[id] || state.error;
  const mutateDraft = (patch: Parameters<typeof store.updateDraft>[1]) => {
    if (id) store.updateDraft(id, patch);
  };
  const fail = (target: string, error: unknown) =>
    setLocalErrors((current) => ({
      ...current,
      [target]:
        error instanceof Error ? error.message : "Chưa thực hiện được yêu cầu.",
    }));
  const openingRequest = useRef(0);
  useEffect(()=>()=>{openingRequest.current++;},[]);
  const select=async(target:string)=>{
    const request=++openingRequest.current;setOpening(target);setInbox(false);setPicker(null);setQuery("");atBottom.current=true;setViewingLatest(true);followLatest.current=true;setJump(null);
    const loading=store.select(target).then(()=>state.historyMode[target]?store.latest(target):undefined);onOpenConversation?.();
    try{await loading;}catch(error){if(request===openingRequest.current)fail(target,error);}finally{if(request===openingRequest.current)setOpening(null);}
  };
  useLayoutEffect(() => {
    const entering = threadVisible && (!lastThreadVisible.current || lastConversation.current !== id);
    lastThreadVisible.current = threadVisible;
    const root = scroller.current;
    if (!root || !threadVisible) return;
    if (entering) {
      lastConversation.current = id;
      followLatest.current = true;
      atBottom.current = true;
      setViewingLatest(true);
    }
    if ((atBottom.current || followLatest.current) && !inHistory && !jump) {
      root.scrollTop = root.scrollHeight;
      lastScrollPosition.current = { id, top: root.scrollTop, height: root.scrollHeight };
    }
  }, [threadVisible, id, messages.length, entryLoading, inHistory, jump, benActivity, typers.length]);
  const focusLatest=()=>{
    followLatest.current=true;atBottom.current=true;setViewingLatest(true);setJump(null);
    if(state.historyMode[id])void store.latest(id).catch(error=>fail(id,error));
    const root=scroller.current;if(root)root.scrollTop=root.scrollHeight;
  };
  useLayoutEffect(()=>{
    const root=scroller.current;if(!threadVisible||!id||!root)return;
    let frame=0,live=true;
    const pin=()=>{
      if(!live||(!atBottom.current&&!followLatest.current)||inHistory||jump)return;
      root.scrollTop=root.scrollHeight;atBottom.current=true;setViewingLatest(true);
      lastScrollPosition.current={id,top:root.scrollTop,height:root.scrollHeight};
    };
    const schedule=()=>{if(!live)return;cancelAnimationFrame(frame);frame=requestAnimationFrame(pin);};
    // Media and asynchronous message cards resize the content, not the viewport.
    // Observe existing direct children without adding a wrapper or changing history anchors.
    const observer=new ResizeObserver(schedule);observer.observe(root);
    for(const child of root.children)observer.observe(child);
    const children=new MutationObserver(records=>{
      for(const record of records){
        for(const node of record.removedNodes)if(node instanceof Element)observer.unobserve(node);
        for(const node of record.addedNodes)if(node instanceof Element)observer.observe(node);
      }
      schedule();
    });
    children.observe(root,{childList:true});
    root.addEventListener("load",schedule,true);
    window.visualViewport?.addEventListener("resize",schedule);
    window.visualViewport?.addEventListener("scroll",schedule);
    schedule();
    return()=>{live=false;cancelAnimationFrame(frame);children.disconnect();observer.disconnect();root.removeEventListener("load",schedule,true);window.visualViewport?.removeEventListener("resize",schedule);window.visualViewport?.removeEventListener("scroll",schedule);};
  },[threadVisible,id,inHistory,jump]);
  useLayoutEffect(() => {
    if (!jump || !scroller.current) return;
    followLatest.current = false; atBottom.current = false; setViewingLatest(false);
    const node = Array.from(
      scroller.current.querySelectorAll<HTMLElement>("[data-message-id]"),
    ).find((n) => n.dataset.messageId === jump);
    if (!node) return;
    const root = scroller.current;
    root.scrollTop = node.offsetTop - root.offsetTop - root.clientHeight / 2;
    node.classList.add(styles.highlight);
    const timer = setTimeout(() => {
      node.classList.remove(styles.highlight);
      setJump(null);
    }, 1800);
    return () => clearTimeout(timer);
  }, [jump, messages]);
  useEffect(() => {
    const root = scroller.current;
    if (
      !root ||
      !id ||
      !active ||
      inbox ||
      ben ||
      modal ||
      openingOther ||
      (mode === "work" && state.dockOpen)
    )
      return;
    const scan = () => {
      if (readTimer.current) clearTimeout(readTimer.current);
      if (
        document.visibilityState !== "visible" ||
        !document.hasFocus() ||
        marking.current
      )
        return;
      if (
        Array.from(
          document.querySelectorAll('dialog[open],[aria-modal="true"]'),
        ).some((el) => !el.contains(root))
      )
        return;
      const box = root.getBoundingClientRect();
      let target: HTMLElement | undefined;
      for (const el of Array.from(
        root.querySelectorAll<HTMLElement>("[data-message-sequence]"),
      )) {
        const r = el.getBoundingClientRect();
        if (
          r.bottom <= Math.min(box.bottom, window.innerHeight) + 3 &&
          r.bottom > Math.max(box.top, 0) + 4 &&
          el.dataset.messageSequence !== "0"
        )
          target = el;
      }
      const message = target?.dataset.messageId;
      if (
        !message ||
        (lastRead.current.id === id &&
          lastRead.current.message === message &&
          Date.now() - lastRead.current.at < 30000)
      )
        return;
      if (readTimer.current) clearTimeout(readTimer.current);
      readTimer.current = setTimeout(() => {
        if (document.visibilityState !== "visible" || !document.hasFocus())
          return;
        const current = target?.getBoundingClientRect(),
          clip = root.getBoundingClientRect();
        if (
          !current ||
          current.bottom > Math.min(clip.bottom, window.innerHeight) + 3 ||
          current.bottom <= Math.max(clip.top, 0) + 4
        )
          return;
        marking.current = true;
        void store
          .markRead(id, message)
          .then(() => {
            lastRead.current = { id, message, at: Date.now() };
          })
          .catch(() => undefined)
          .finally(() => {
            marking.current = false;
          });
      }, 250);
    };
    const observer = new IntersectionObserver(scan, {
      root,
      threshold: [0, 0.5, 1],
    });
    root
      .querySelectorAll("[data-message-id]")
      .forEach((node) => observer.observe(node));
    root.addEventListener("scroll", scan, { passive: true });
    window.addEventListener("focus", scan);
    document.addEventListener("visibilitychange", scan);
    const timer = setInterval(scan, 15000);
    scan();
    return () => {
      observer.disconnect();
      root.removeEventListener("scroll", scan);
      window.removeEventListener("focus", scan);
      document.removeEventListener("visibilitychange", scan);
      clearInterval(timer);
      if (readTimer.current) clearTimeout(readTimer.current);
    };
  }, [active, id, inbox, ben, modal, messages, state.dockOpen, mode, store, openingOther]);
  useEffect(() => {
    if (modal?.kind !== "receipts" || !id) return;
    let live = true;
    const load = () =>
      store
        .receipts(id, modal.message.id)
        .then((rows) => {
          if (live) {
            setReceipts(rows);
            setModalError("");
          }
        })
        .catch((error) => {
          if (live)
            setModalError(
              error instanceof Error
                ? error.message
                : "Chưa tải được trạng thái đọc.",
            );
        });
    setReceipts(null);
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 5000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [modal, id, store]);
  useEffect(() => {
    if (modal?.kind !== "notifications") return;
    let live = true;
    setNotifications(null);
    void store
      .notifications()
      .then((rows) => {
        if (live) setNotifications(rows);
      })
      .catch((error) => {
        if (live)
          setModalError(
            error instanceof Error ? error.message : "Chưa tải được thông báo.",
          );
      });
    return () => {
      live = false;
    };
  }, [modal, store]);
  const replyToMessage = (message: ChatMessage) => {
    if(state.expired||(conversation?.kind==="DIRECT"&&!conversation.other?.active))return;
    const preview = chatReplyPreview(message);
    mutateDraft({replyTo:{id:message.id,body:preview.text,senderName:message.ben?"Ben":message.sender?.name||"Thành viên",...(preview.imageUrl?{imageUrl:preview.imageUrl}:{})}});
    setModal(null);requestAnimationFrame(()=>textarea.current?.focus());
  };
  const showModal = (next: ModalState) => {
    setModalError("");
    setModal(next);
    setPicker(null);
  };
  const [mentionQuery,setMentionQuery] = useState("");
  const referenceToken = useRef<{start:number;end:number;value:string}|null>(null);
  const [referenceQuery,setReferenceQuery] = useState("");
  const chooseReferenceKind = (kind:ChatReferenceInput["type"]) => {setModalError("");setReferenceQuery("");setPicker(kind);};
  const insertMention = (person: ChatPerson | "ben") => {
    const current = store.draft(id), name = person === "ben" ? "Ben" : person.name;
    const next = insertChatMention(current.body,name,referenceToken.current);
    store.updateDraft(id, {body:next.body,mentions:person === "ben" ? current.mentions : [...new Set([...current.mentions,person.id])]});
    referenceToken.current=null;setMentionQuery("");setPicker(null);
    requestAnimationFrame(()=>{textarea.current?.focus();textarea.current?.setSelectionRange(next.caret,next.caret);});
  };
  const send = async (retryMessage?: ChatMessage) => {
    if (!id || sending || uploading[id]) return;
    textarea.current?.focus({preventScroll:true});
    followLatest.current=true;
    setLocalErrors((current) => ({ ...current, [id]: "" }));
    setPicker(null);
    atBottom.current = true;
    if(scroller.current)scroller.current.scrollTop=scroller.current.scrollHeight;
    try {
      await store.send(id,retryMessage);
    } catch (error) {
      fail(id, error);
    }
  };
  async function addReference(ref: ChatReferenceInput) {
    if (!id || busy) return;
    setBusy(true);
    setModalError("");
    try {
      const target = id,
        resolved = await store.reference(ref),
        current = store.draft(target);
      if (current.references.length >= 5)
        throw new Error("Mỗi tin nhắn tối đa 5 nghiệp vụ.");
      if (
        !current.references.some((r) => r.type === ref.type && r.id === ref.id)
      )
        store.updateDraft(target, { references: [...current.references, { type: ref.type, id: ref.id }] });
      if (!resolved.available) throw new Error("Nghiệp vụ không còn khả dụng.");

      const token = referenceToken.current;
      const latest = store.draft(target);
      if(token && latest.body.slice(token.start,token.end) === token.value) store.updateDraft(target,{body:latest.body.slice(0,token.start)+latest.body.slice(token.end)});
      referenceToken.current=null;
      setModal(null);setPicker(null);requestAnimationFrame(()=>textarea.current?.focus());
    } catch (error) {
      setModalError(
        error instanceof Error ? error.message : "Chưa gắn được nghiệp vụ.",
      );
    } finally {
      setBusy(false);
    }
  }
  function referenceNavigate(event: MouseEvent<HTMLAnchorElement>, reference:ChatReference) {
    if(window.matchMedia("(max-width:760px)").matches&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&event.button===0){event.preventDefault();setMobileReference(reference);return;}
    if (
      mode === "work" &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      event.button === 0
    )
      window.dispatchEvent(
        new CustomEvent("open-internal-chat", {
          detail: { conversationId: id },
        }),
      );
  }
  const renderText = (message: ChatMessage) => {
    const names = people
      .filter((p) => message.mentionedUserIds.includes(p.id))
      .map((p) => p.name.normalize("NFC"))
      .concat(/@Ben/.test(message.body) ? ["Ben"] : [])
      .sort((a, b) => b.length - a.length);
    if (!names.length) return message.body;
    const escaped = names.map((name) =>
      name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
    );
    const pattern = new RegExp(
      `(@(?:${escaped.join("| ").replace(/\| /g, "|")}))`,
      "giu",
    );
    return message.body.normalize("NFC").split(pattern).map((part, index) =>
      part.startsWith("@") && names.some(name=>name.normalize("NFC").toLocaleLowerCase("vi")===part.slice(1).toLocaleLowerCase("vi")) ? (
        <span className={styles.mention} key={index}>
          {part}
        </span>
      ) : (
        part
      ),
    );
  };
  async function selectPerson(personId:string){
    const request=++openingRequest.current;setOpening("person:"+personId);setInbox(false);setPicker(null);atBottom.current=true;setViewingLatest(true);followLatest.current=true;setJump(null);
    try{
      const chat=state.bootstrap?.conversations.find(c=>c.kind==="DIRECT"&&c.other?.id===personId);
      if(chat){const loading=store.select(chat.id).then(()=>state.historyMode[chat.id]?store.latest(chat.id):undefined);onOpenConversation?.();await loading;}
      else await store.direct(personId,{onSelected:()=>onOpenConversation?.(),isCurrent:()=>request===openingRequest.current});
    }catch(error){if(request===openingRequest.current)fail(id,error);}finally{if(request===openingRequest.current)setOpening(null);}
  }
  const notificationOpen=state.selected===NOTIFICATION_CONVERSATION_ID;
  const notificationPage=state.notificationPage;
  const rosterTools = (<div className={styles.rosterTools}>
      <AdminWorkspaceManagement><ChatSoundControl store={store} disabled={state.expired}/></AdminWorkspaceManagement>
      {state.bootstrap?.canCreateGroup&&<AdminWorkspaceCreate><AdminButton variant="quiet" density="compact" title="Tạo nhóm" aria-label="Tạo nhóm" onClick={()=>showModal({kind:"createGroup"})}><Plus/><span className={styles.createLabel}>Tạo nhóm</span></AdminButton></AdminWorkspaceCreate>}
      {Boolean(state.bootstrap?.managedGroups?.length)&&<AdminWorkspaceManagement><AdminButton variant="quiet" onClick={()=>showModal({kind:"groups"})}>Các nhóm bạn quản lý</AdminButton></AdminWorkspaceManagement>}
      {roster.historical.length > 0 && <AdminWorkspaceManagement><AdminButton variant="quiet" aria-pressed={showHistoricalPeople} onClick={()=>setShowHistoricalPeople(value=>!value)}>{showHistoricalPeople ? "Người đang hoạt động" : `Lịch sử người dùng đã ngừng hoạt động (${roster.historical.length})`}<UnreadBadge count={roster.historicalUnread} label={`${roster.historicalUnread} tin nhắn chưa đọc trong lịch sử`}/></AdminButton></AdminWorkspaceManagement>}
    </div>);
  const navigation = (<nav className={styles.conversationNav} aria-label="Danh sách hội thoại">
    {headerActionsTarget?createPortal(rosterTools,headerActionsTarget):rosterTools}
    <div className={styles.navPeople}>
    <Button data-mobile-row className={styles.conversationRow} data-unread={Boolean(notificationPage?.unreadCount)} aria-label="Thông báo" aria-pressed={notificationOpen} onClick={()=>void select(NOTIFICATION_CONVERSATION_ID)}>
      <span className={styles.navAvatar}><span className={`${styles.avatar} ${styles.notificationAvatar}`}><NotificationAvatar/></span></span>
      <span className={styles.navCopy}><span className={styles.navTop}><b>Thông báo</b></span><small>{notificationPage?.items[0]?.title||"Thông báo từ hệ thống"}</small></span>
      <ConversationMeta message={notificationPage?.items[0]} unread={notificationPage?.unreadCount}/>
    </Button>
    <Button data-mobile-row className={styles.conversationRow} data-unread={Boolean(vaultRoom?.unreadCount)} aria-label="Kho riêng" aria-pressed={vault} disabled={!vaultRoom||state.expired} onClick={()=>{if(vaultRoom)void select(vaultRoom.id);}}>
      <span className={styles.navAvatar}><Image src="/ben/avatar.jpg" alt="" width={48} height={48} className={styles.vaultAvatar}/></span>
      <span className={styles.navCopy}><span className={styles.navTop}><b>Kho riêng</b></span><small>{vaultRoom?.lastMessage?chatPreviewText(vaultRoom.lastMessage,userId):"Ghi chú, ảnh, tệp và @Ben"}</small></span>
      <ConversationMeta message={vaultRoom?.lastMessage} unread={vaultRoom?.unreadCount}/>
    </Button>
    {groups.map(group=>{
      const members=people.filter(person=>group.memberIds?.includes(person.id));
      return <div className={styles.groupConversation} key={group.id}>
        <div className={styles.groupRow}>
          <Button data-mobile-row className={styles.conversationRow} data-opening={opening===group.id||undefined} aria-busy={opening===group.id||undefined} data-unread={group.unreadCount > 0} aria-label={group.name} aria-pressed={!vault&&!inbox&&!ben&&conversation?.id===group.id} onClick={()=>void select(group.id)}>
            <span className={styles.navAvatar} role="img" aria-label={members.map(person=>person.name).join(", ")}><GroupAvatar people={members}/></span>
            <span className={styles.navCopy}><span className={styles.navTop}><b>{group.name}</b></span><small>{group.lastMessage ? chatPreviewText(group.lastMessage,userId) : `${members.length} thành viên`}</small></span>
            {opening===group.id&&<Loader2 className={styles.openingSpinner} aria-hidden="true"/>}
            <ConversationMeta message={group.lastMessage} unread={group.unreadCount}/>
          </Button>

        </div>
      </div>;
    })}
    {showHistoricalPeople && <p className="px-3 py-2 text-xs text-slate-500">Lịch sử người dùng đã ngừng hoạt động</p>}
    {sortedPeople.map(person=>{
      const chat=state.bootstrap?.conversations.find(c=>c.kind==="DIRECT"&&c.other?.id===person.id);
      return <Button data-mobile-row className={styles.conversationRow} data-opening={opening==="person:"+person.id||undefined} aria-busy={opening==="person:"+person.id||undefined} data-unread={Boolean(chat?.unreadCount)} key={person.id} aria-label={`Nhắn riêng với ${person.name}`} aria-pressed={!vault&&!inbox&&!ben&&conversation?.id===chat?.id&&Boolean(chat)} disabled={busy||opening==="person:"+person.id} onClick={()=>void selectPerson(person.id)}><span className={styles.navAvatar}><Avatar person={person}/></span><span className={styles.navCopy}><span className={styles.navTop}><b title={chatPersonLabel(person)}>{person.name}{person.position&&<span className={styles.personPosition}> ({person.position})</span>}</b></span>{(chat?.lastMessage||!person.active)&&<small>{chat?.lastMessage?chatPreviewText(chat.lastMessage,userId):"Chỉ xem lịch sử"}</small>}</span>{opening==="person:"+person.id&&<Loader2 className={styles.openingSpinner} aria-hidden="true"/>}<ConversationMeta message={chat?.lastMessage} unread={chat?.unreadCount} reader={chat?.kind==="DIRECT"&&!chat.isVault&&chat.other?.id===person.id&&chat.lastMessage?.senderId===userId&&!chat.lastMessage.isBen&&chat.lastMessage.seenByOtherAt?{person,readAt:chat.lastMessage.seenByOtherAt}:null}/></Button>;
    })}

    </div>
  </nav>);
  const panelHidden = !active; // Visibility is supplied by both hosts; hidden panels never mark messages read.
  return (
    <section
      className={`${styles.root} ${navigationTarget ? styles.workspaceChat : ""}`}
      aria-label="Chat nội bộ"
      style={ADMIN_CHAT_SURFACE_STYLE}
      hidden={panelHidden}
    >
      <div className={styles.header}>
        <div className={styles.heading}>
          <MessageCircle />
          Chat nội bộ
        </div>
      </div>
      {navigationTarget ? createPortal(navigation, navigationTarget) : navigation}
      {benResult&&<ChatBenResult key={benResult} messageId={benResult} onClose={()=>setBenResult(null)}/>}

      {notificationOpen?<NotificationConversation userId={userId} active={active} onBack={onBack} onRefreshSummary={store.refreshNotifications} summary={notificationPage}/>:<>
      {inbox ? (
        <div className={styles.inbox} aria-label="Danh sách tin nhắn riêng">
          <label className={styles.search}>
            <Search />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm người để nhắn riêng…"
              aria-label="Tìm người để nhắn riêng"
            />
          </label>
          {inboxPeople
            .filter(
              (p) =>
                p.id !== userId &&
                p.name
                  .toLocaleLowerCase("vi")
                  .includes(query.toLocaleLowerCase("vi")),
            )
            .map((person) => {
              const chat = state.bootstrap?.conversations.find(
                (c) => c.kind === "DIRECT" && c.other?.id === person.id,
              );
              return (
                <Button
                  className={styles.personRow}
                  key={person.id}
                  aria-label={`Nhắn riêng với ${person.name}`}
                  onClick={()=>void selectPerson(person.id)}
                  disabled={busy}
                >
                  <Avatar person={person} />
                  <span className={styles.personCopy}>
                    <span className={styles.personTop}>
                      <b title={chatPersonLabel(person)}>{person.name}{person.position&&<span className={styles.personPosition}> ({person.position})</span>}</b>
                      {chat?.lastMessage && (
                        <time dateTime={chat.lastMessage.createdAt} title={time(chat.lastMessage.createdAt)}>{chatPreviewTime(chat.lastMessage.createdAt)}</time>
                      )}
                    </span>
                    <p>
                      {!person.active
                        ? "Ngừng hoạt động · Chỉ xem lịch sử"
                        : chat?.lastMessage ? chatPreviewText(chat.lastMessage,userId) : "Bắt đầu trao đổi riêng"}
                    </p>
                  </span>
                  {Boolean(chat?.unreadCount) && (
                    <UnreadBadge count={chat?.unreadCount||0} label={`${chat?.unreadCount} tin nhắn chưa đọc`}/>
                  )}
                </Button>
              );
            })}
          <p className={styles.hint}>
            Chọn một thành viên để bắt đầu hoặc tiếp tục nhắn riêng.
          </p>
          {!state.bootstrap && !state.error && (
            <p className={styles.empty}>Đang tải nhân sự…</p>
          )}
        </div>
      ) : !id ? <p className={styles.empty}>Chọn một người ở danh sách để bắt đầu trao đổi.</p> : (
        <div className={styles.frame} aria-busy={openingOther||undefined}>
          {openingOther&&openingPerson&&<div className={styles.openingConversation} role="status"><Avatar person={openingPerson}/><b>{chatPersonLabel(openingPerson)}</b><span>Đang mở hội thoại…</span><Button onClick={()=>{openingRequest.current++;setOpening(null);}}>Quay lại</Button></div>}
          <div className={styles.thread} inert={openingOther||undefined} aria-hidden={openingOther||undefined}>
            <div className={`${styles.roomHeader} ${surfaces.header}`}>
              {onBack&&<Button className={styles.mobileBack} aria-label="Về danh sách hội thoại" onClick={onBack}><ArrowLeft/></Button>}
              {!navigationTarget && conversation?.kind === "DIRECT" && (
                <Button
                  className={styles.iconButton}
                  aria-label="Về danh sách tin nhắn riêng"
                  onClick={() => setInbox(true)}
                >
                  <ArrowLeft />
                </Button>
              )}
              <Button
                className={styles.roomIdentity}
                onClick={() => showModal({ kind: vault?"vaultInfo":"people" })}
              >
                <span className={styles.roomIcon}>
                  {vault?<Image src="/ben/avatar.jpg" alt="" width={40} height={40} className={styles.vaultAvatar}/>:conversation?.kind === "DIRECT" ? (
                    <Avatar person={conversation.other} />
                  ) : (
                    <span aria-hidden="true"><GroupAvatar people={eligiblePeople}/></span>
                  )}
                </span>
                <span className={styles.identityText}>
                  <b>{conversation?.name || "Chọn hội thoại"}{!vault&&conversation?.kind==="DIRECT"&&conversation.other?.position&&<span className={styles.personPosition}> ({conversation.other.position})</span>}</b>
                  <small className={styles.presenceLine} title={!vault&&conversation?.kind==="DIRECT"&&otherActivity?time(otherActivity):undefined}>
                    {!vault&&conversation?.kind==="DIRECT"&&conversation.other?.active&&chatIsRecentlyActive(otherActivity)&&<span className={styles.presenceDot} data-chat-presence aria-hidden="true"/>}
                    {vault?"Chỉ mình bạn":conversation?.kind === "DIRECT"
                      ? conversation.other?.active ? chatLastAccess(otherActivity) : "Chỉ xem lịch sử"
                      : `${eligiblePeople.length} thành viên`}
                  </small>
                </span>
              </Button>
              {conversation?.kind === "COMMON" && (<span className={styles.roomOptions}><AdminRowActionMenu label={`Tùy chọn nhóm ${conversation.name}`} status={null} layer={mode==="dock"?"dialogPopover":"popover"} iconOnly triggerIcon={<Info size={20}/>} actions={[
            ...((state.bootstrap?.managedGroups||[state.bootstrap?.managedGroup]).some(g=>g?.id===conversation.id)?[{key:"manage",label:"Quản lý nhóm",icon:<Users/>,onSelect:()=>showModal({kind:"group",groupId:conversation.id})}] satisfies AdminRowMenuAction[]:[]),
            {key:"mute",label:conversation.muted?"Bật thông báo":"Tắt thông báo",icon:conversation.muted?<Bell/>:<BellOff/>,onSelect:()=>{void store.mute(conversation.id,!conversation.muted).catch(error=>fail(conversation.id,error));}},
            ...(state.bootstrap?.managedGroup?.id===conversation.id?[{key:"storage",label:"Dung lượng chat",icon:<HardDrive/>,onSelect:()=>showModal({kind:"storage"})}] satisfies AdminRowMenuAction[]:[]),
          ]}/></span>)}
              {vault&&<Button className={styles.iconButton} aria-label="Thông tin Kho riêng" onClick={()=>showModal({kind:"vaultInfo"})}><Info/></Button>}
              {id&&<Button className={styles.iconButton} aria-label="Tìm trong hội thoại" title="Tìm tin nhắn, tệp và nghiệp vụ" onClick={()=>showModal({kind:"history"})}><Search/></Button>}
              {!mobileNavigation && (onToggleWork ? <Button className={styles.iconButton} aria-label={workVisible?"Ẩn công việc":"Hiển thị công việc"} aria-pressed={Boolean(workVisible)} title={workVisible?"Ẩn công việc":"Hiển thị công việc"} onClick={onToggleWork}><PanelRight/></Button> : id ? <Button className={styles.iconButton} aria-label={conversation?.muted?"Bật thông báo cuộc hội thoại":"Tắt thông báo cuộc hội thoại"} onClick={()=>void store.mute(id,!conversation?.muted).catch(error=>fail(id,error))}>{conversation?.muted?<BellOff/>:<Bell/>}</Button> : null)}
            </div>
            <div
              ref={scroller}
              onWheel={()=>{followLatest.current=false;}}
              onTouchMove={()=>{followLatest.current=false;}}
              onKeyDown={event=>{if(["ArrowUp","ArrowDown","PageUp","PageDown","Home","End"," "].includes(event.key))followLatest.current=false;}}
              onPointerDown={event=>{
                const root=event.currentTarget,bounds=root.getBoundingClientRect();
                if(event.target===root&&(event.clientX-bounds.left>=root.clientWidth||event.clientY-bounds.top>=root.clientHeight))followLatest.current=false;
              }}
              className={styles.messages}
              onScroll={() => {
                const root = scroller.current;
                if (root) {
                  const latest=root.scrollHeight-root.scrollTop-root.clientHeight<70,previous=lastScrollPosition.current;
                  if(jump)followLatest.current=false;
                  else if(latest)followLatest.current=true;
                  else if(previous.id===id&&root.scrollTop<previous.top-1&&root.scrollHeight===previous.height)followLatest.current=false;
                  atBottom.current=latest&&!jump;setViewingLatest(latest&&!jump);
                  lastScrollPosition.current={id,top:root.scrollTop,height:root.scrollHeight};
                }
              }}
            >
              {state.hasOlder[id] && (
                <Button
                  className={styles.older}
                  disabled={state.loading[id]}
                  onClick={() => {
                    const root = scroller.current,
                      before = root?.scrollHeight || 0;
                    void store
                      .older(id)
                      .then(() =>
                        requestAnimationFrame(() => {
                          if (root)
                            root.scrollTop += root.scrollHeight - before;
                        }),
                      )
                      .catch((error) => fail(id, error));
                  }}
                >
                  Xem tin nhắn cũ hơn
                </Button>
              )}
              {messages.map((message,index) => {
                const reply = message.replyTo;
                const quoted = reply ? (reply.body && reply.body !== "Tệp hoặc nghiệp vụ"
                  ? { text: reply.body, imageUrl: chatReplyImage(reply.imageUrl) }
                  : chatReplyPreview(messages.find(source => source.id === reply.id))) : null;
                const messageReceipts = delivery?.conversationId === id ? delivery.messages[message.id] || [] : [];
                const summary = delivery?.conversationId === id && delivery.messages[message.id] ? { seen: messageReceipts.filter(row=>row.seen).length, total: messageReceipts.length } : undefined;
                const renderKey=messageRenderKey(message),snapshot=entrySnapshot.current;
                const animate=active&&!state.historyMode[id]&&!message.error&&(message.pending||((atBottom.current||followLatest.current)&&snapshot.id===id&&snapshot.ready&&!snapshot.keys.has(renderKey)&&BigInt(message.sequence||"0")>snapshot.latest));
                return (
                <Fragment key={renderKey}>
                {startsChatTimeBlock(messages[index-1],message)&&<div className={styles.dateMarker}><time dateTime={message.createdAt} title={time(message.createdAt)}>{chatTimeBlockLabel(message.createdAt)}</time></div>}
                {message.id===firstUnread&&<div className={styles.unreadMarker}>Tin nhắn chưa đọc</div>}
                <article
                  key={renderKey}
                  className={styles.message}
                  data-own={!message.ben && message.sender?.id === userId || undefined}
                  data-grouped={sameChatBurst(messages[index-1],message,firstUnread)||undefined}
                  data-reply={Boolean(message.replyTo)||undefined}
                  aria-label={`Tin nhắn của ${message.ben?"Ben":message.sender?.name || "thành viên"}`}
                  data-media={message.attachments.length>0&&message.attachments.every(file=>file.mimeType.startsWith("image/"))&&!message.references.length||undefined}
                  data-message-id={message.id}
                  data-message-sequence={message.sequence}
                  tabIndex={-1}
                >
                  {message.ben?<Image className={`${styles.avatar} ${styles.benAvatar}`} src="/ben/avatar.jpg" alt="Ben" width={32} height={32}/>:message.sender?.id!==userId?<Avatar person={message.sender} />:null}
                  {message.replyTo && quoted && <div className={styles.replyContext} data-chat-reply-context>
                    <span className={styles.replyContextLabel}><Reply aria-hidden="true"/><span>{!message.ben&&message.sender?.id===userId?"Bạn đã trả lời":"Trả lời"} {message.replyTo.senderName}</span></span>
                    <ReplyExcerpt text={quoted.text} imageUrl={quoted.imageUrl}/>
                  </div>}
                  <ChatMessageBody
                    animate={Boolean(animate)}
                    available={!message.pending&&!message.error}
                    canReply={!state.expired&&!(conversation?.kind==="DIRECT"&&!conversation.other?.active)}
                    label={`Thao tác tin nhắn của ${message.ben?"Ben":message.sender?.name||"thành viên"}`}
                    onReply={()=>replyToMessage(message)}
                    onActions={origin=>showModal({kind:"actions",message,showReply:origin!=="menu"})}
                  >
                    {conversation?.kind==="COMMON"&&message.sender?.id!==userId&&!sameChatBurst(messages[index-1],message,firstUnread)&&<span className={styles.senderLabel}>{message.ben?"Ben":message.sender?chatPersonLabel(message.sender):"Thành viên"}</span>}
                    <div className={styles.body}>{renderText(message)}</div>
                    {message.references.length > 0 && (
                      <div className={styles.references}>
                        {message.references.map((ref) => {
                          const Icon = icons[ref.type];
                          const content = (
                            <>
                              <span className={ref.type==="WATCH"&&ref.available&&ref.imageUrl?styles.referenceThumbnail:styles.referenceIcon}>
                                {ref.type==="WATCH"&&ref.available&&ref.imageUrl?<AdminAvatarImage src={ref.imageUrl} alt={`Ảnh ${ref.title}`} fallback={<Icon/>}/>:<Icon/>}
                              </span>
                              <span className={styles.referenceCopy}>
                                <b>{ref.title}</b>
                                <small>{kindNames[ref.type]}</small>
                              </span>
                              <ArrowUpRight />
                            </>
                          );
                          return ref.available && ref.href ? (
                            <Link
                              key={ref.type + ref.id}
                              href={ref.href}
                              onClick={event=>referenceNavigate(event,ref)}
                              className={styles.reference}
                              aria-label={`Mở ${kindNames[ref.type].toLowerCase()} ${ref.title}`}
                            >
                              {content}
                            </Link>
                          ) : (
                            <span
                              key={ref.type + ref.id}
                              className={styles.reference}
                              aria-disabled="true"
                            >
                              {content}
                            </span>
                          );
                        })}
                      </div>
                    )}
                    {message.attachments.map((file) =>
                      file.mimeType.startsWith("image/") ? (
                        <ChatImageAttachment key={file.id} file={file}/>
                      ) : (
                        <a
                          className={styles.attachment}
                          href={file.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          key={file.id}
                        >
                          <Paperclip />
                          {file.name}
                        </a>
                      ),
                    )}
                    {message.error ? (
                      <div className={styles.failure}>
                        {message.error}
                        {message.sender?.id === userId && (
                          <Button
                            onPointerDown={event=>{if(event.button===0)event.preventDefault();}}
                            onClick={() => void send(message)}
                            disabled={sending}
                          >
                            Thử gửi lại
                          </Button>
                        )}
                      </div>
                    ) : null}
                    {!vault&&message.ben?.privateConversationId&&<Button className={styles.toBen} onClick={event=>{event.stopPropagation();setBenResult(message.id);}}><Sparkles/>Chi tiết yêu cầu</Button>}
                    {message.ben?.benAccess&&<BenAccessChatReview value={message.ben.benAccess}/>}
                    {message.ben?.vaultTransfer&&<VaultTransferReview review={message.ben.vaultTransfer}/>}
                    {!message.error&&(!messages[index+1]||!sameChatBurst(message,messages[index+1],firstUnread))&&<span className={styles.bubbleStamp}>
                      <time dateTime={message.createdAt} title={time(message.createdAt)}>{chatClock(message.createdAt)}</time>
                    </span>}
                  </ChatMessageBody>
                  {message.pending&&<span className={styles.deliveryStatus} role="status">Đang gửi…</span>}
                  {/* Pending status replaces our previous marker immediately, keeping acknowledgement geometry stable. */}
                  {!state.historyMode[id]&&!message.pending&&!message.error&&(message.id===latestOutgoing?.id||(message.sender?.id!==userId&&deliveryIds.has(message.id)))&&<ChatDeliveryStatus label={chatDeliveryLabel(message,summary,{vault,group:conversation?.kind==="COMMON"})} receipts={messageReceipts} interactive={!vault} onDetails={()=>showModal({kind:"receipts",message})}/>}
                </article>
                </Fragment>
              );})}
              {Boolean(typers.length)&&!state.historyMode[id]&&<div className={styles.benActivity} role="status" aria-live="polite"><span>{typers.slice(0,2).map(person=>person.name).join(", ")}{typers.length>2?` và ${typers.length-2} người khác`:""} đang soạn tin</span><span className={styles.typingDots} aria-hidden="true"><i/><i/><i/></span></div>}
              {benActivity&&!state.historyMode[id]&&<div className={styles.benActivity} role="status" aria-live="polite"><Image src="/ben/avatar.jpg" alt="" width={28} height={28}/><span>{benActivity==="PROCESSING"?"Ben đang trả lời":"Ben đang chuẩn bị trả lời"}</span><span className={styles.typingDots} aria-hidden="true"><i/><i/><i/></span></div>}
              {!messages.length && ((state.loading[id]&&!state.reads[id])||!state.bootstrap?<div className={styles.loadingThread} role="status" aria-label="Đang tải tin nhắn"><span className="sr-only">Đang tải tin nhắn…</span><i aria-hidden="true"/><i aria-hidden="true"/><i aria-hidden="true"/></div>:<p className={styles.empty}>{vault?"Nhắn trực tiếp với Ben, gửi ảnh hoặc tệp để được hỗ trợ.":"Chưa có tin nhắn. Bắt đầu trao đổi tại đây."}</p>)}
            </div>
            {state.historyMode[id] && (
              <Button
                className={styles.historyButton}
                onClick={() => {
                  followLatest.current = true; atBottom.current = true;
                  void store.latest(id).catch((error) => fail(id, error));
                }}
              >
                Về tin nhắn mới nhất
              </Button>
            )}
            <div className={styles.composerArea}>
              {error && (
                <div role="alert" className={styles.error}>
                  {error}
                  <Button
                    onClick={() => {
                      setLocalErrors((current) => ({ ...current, [id]: "" }));
                      void store
                        .refresh()
                        .then(() => store.select(id || "common"))
                        .catch((error) => fail(id, error));
                    }}
                  >
                    Thử lại
                  </Button>
                </div>
              )}
              {picker && (!vault||picker==="people") && (
                <div className={styles.picker}>
                  <div className={styles.pickerHead}>
                    {picker === "people"
                      ? vault?"Nhắc Ben":"Nhắc người hoặc gắn nghiệp vụ"
                      : picker === "ben" ? "Nhờ Ben hỗ trợ riêng" : kindNames[picker]}
                    <Button
                      className={styles.iconButton}
                      onClick={() => setPicker(null)}
                      aria-label="Đóng gợi ý"
                    >
                      <X />
                    </Button>
                  </div>
                  {picker === "people" ? (
                    <>
                      {!vault&&<div className={styles.referenceKinds}>
                        {(["WATCH","ORDER","WORK","SERVICE"] as const).map(kind=><Button key={kind} className={styles.pickerRow} onClick={()=>chooseReferenceKind(kind)}>{kindNames[kind]}<small>@{({WATCH:"watch",ORDER:"order",WORK:"task",SERVICE:"service"})[kind]}</small></Button>)}
                      </div>}
                      <div className={styles.infoTabs}><Button onClick={()=>showModal({kind:"history",section:"files"})}>Tệp đã chia sẻ</Button>{!vault&&<Button onClick={()=>showModal({kind:"history",section:"references"})}>Nghiệp vụ đã gắn</Button>}</div>
              {(vault?[]:eligiblePeople).filter(person=>person.name.toLocaleLowerCase("vi").startsWith(mentionQuery.toLocaleLowerCase("vi"))).map((person) => (
                        <Button
                          className={styles.pickerRow}
                          key={person.id}
                          onClick={() => insertMention(person)}
                        >
                          <Avatar person={person} />
                          {person.name}
                          {person.id === userId && <small>Bạn</small>}
                        </Button>
                      ))}
                      <Button
                        className={styles.pickerRow}
                        onClick={() => insertMention("ben")}
                      >
                        <Sparkles />
                        Ben<small>Trả lời ngay tại hội thoại này</small>
                      </Button>
                    </>
                  ) : picker !== "ben" ? (
                    <ChatReferencePicker key={picker} kind={picker} initialQuery={referenceQuery} search={store.searchReferences} busy={busy} onSelect={addReference} onDismiss={()=>{setPicker(null);textarea.current?.focus();}} />
                  ) : (
                    <>
                      <Button
                        className={styles.pickerRow}
                        onClick={() =>
                          onRequestBen("Tóm tắt các công việc của tôi hôm nay")
                        }
                      >
                        Tóm tắt công việc hôm nay
                      </Button>
                      <Button
                        className={styles.pickerRow}
                        onClick={() =>
                          onRequestBen(
                            draft.body || "Giúp tôi chuẩn bị một đầu việc mới",
                          )
                        }
                      >
                        Chuẩn bị yêu cầu với Ben
                      </Button>
                    </>
                  )}
                  {modalError && <p role="alert" className={styles.error}>{modalError}</p>}
                </div>
              )}
              <div className={styles.composer} data-tools-open={toolsOpen} data-replying={Boolean(draft.replyTo)}>
                {draft.replyTo && (
                  <div className={`${styles.quote} ${styles.composeQuote}`} role="group" aria-label="Tin nhắn đang trả lời">
                    <b>Trả lời {draft.replyTo.senderName}</b>
                    <ReplyExcerpt text={draft.replyTo.body || "Tin nhắn gốc"} imageUrl={chatReplyImage(draft.replyTo.imageUrl)}/>
                    <Button
                      className={styles.iconButton}
                      aria-label="Bỏ trả lời"
                      onClick={() => mutateDraft({ replyTo: null })}
                    >
                      <X />
                    </Button>
                  </div>
                )}
                {(draft.references.length > 0 ||
                  draft.attachments.length > 0) && (
                  <div className={styles.draftChips}>
                    {draft.references.map((ref) => (
                      <span
                        className={styles.draftChip}
                        key={ref.type + ref.id}
                      >
                        <span>{store.referenceLabel(ref)}</span>
                        <Button
                          aria-label={`Bỏ ${kindNames[ref.type]}`}
                          onClick={() =>
                            mutateDraft({
                              references: draft.references.filter(
                                (r) => r.type !== ref.type || r.id !== ref.id,
                              ),
                            })
                          }
                        >
                          <X />
                        </Button>
                      </span>
                    ))}
                    {draft.attachments.map((file) => (
                      <span className={`${styles.draftChip} ${file.mimeType.startsWith("image/")?styles.draftPhoto:""}`} key={file.id}>
                        {file.mimeType.startsWith("image/")?<Image src={file.url} alt={file.name} width={80} height={80} unoptimized/>:<Paperclip />}
                        <span>{file.name}</span>
                        <Button
                          aria-label={`Bỏ tệp ${file.name}`}
                          onClick={() =>
                            void store
                              .removeFile(id, file.id)
                              .catch((error) => fail(id, error))
                          }
                        >
                          <X />
                        </Button>
                      </span>
                    ))}
                  </div>
                )}
                <ChatMediaComposer key={id} scope={store} conversationId={id} ref={mediaComposer} count={draft.attachments.length} disabled={!id||sending||state.expired} upload={(file,uploadId)=>store.upload(id,file,uploadId)} onBusy={value=>setUploading(current=>current[id]===value?current:({...current,[id]:value}))} onError={error=>fail(id,new Error(error))}/>
                <Button className={styles.mobileToolsToggle} aria-label="Mở công cụ tin nhắn" aria-expanded={toolsOpen} onClick={() => setToolsOpen(value => !value)}><Plus /></Button>
                <Button className={styles.mobileCamera} aria-label="Chụp ảnh nhanh" disabled={!id||sending||uploading[id]||draft.attachments.length>=CHAT_ATTACHMENT_LIMIT} onClick={()=>mediaComposer.current?.camera()}><Camera /></Button>
                <textarea
                  className={surfaces.composerEditor}
                  data-admin-composed-editor
                  onPaste={event=>{const images=Array.from(event.clipboardData.items).filter(item=>item.kind==="file"&&item.type.startsWith("image/")).map(item=>item.getAsFile()).filter((file):file is File=>Boolean(file));if(images.length){event.preventDefault();mediaComposer.current?.add(images);}}}
                  ref={textarea}
                  aria-label="Nội dung tin nhắn"
                  title="Enter để gửi · Shift + Enter để xuống dòng"
                  value={draft.body}
                  maxLength={8000}
                  rows={1}
                  aria-busy={sending||undefined}
                  disabled={
                    !id ||
                    state.expired ||
                    (conversation?.kind === "DIRECT" &&
                      !conversation.other?.active)
                  }
                  placeholder={
                    vault?"Nhắn Ben hoặc gửi ảnh, tệp…":conversation?.kind === "DIRECT"
                      ? `Nhắn riêng cho ${conversation.name}…`
                      : `Nhắn vào ${conversation?.name || "Vintic"}, @nhắc một người…`
                  }
                  onFocus={focusLatest}
                  onPointerDown={event=>{if(document.activeElement===event.currentTarget)focusLatest();}}
                  onBlur={()=>{store.typing(id,false);}}
                  onChange={(e) => {
                    if(active)store.typing(id,Boolean(e.target.value.trim()));
                    mutateDraft({ body: e.target.value, mentions:vault?[]:chatMentionIds(e.target.value,eligiblePeople,draft.mentions) });
                    const before=e.target.value.slice(0,e.target.selectionStart);
                    const token=/(?:^|\s)(@(watch|order|task|service)\b([^@\n]*))$/i.exec(before);
                    if(token&&!vault) {
                      referenceToken.current={start:before.length-token[1].length,end:before.length,value:token[1]};
                      setReferenceQuery(token[3].trim());
                      setPicker(({watch:"WATCH",order:"ORDER",task:"WORK",service:"SERVICE"} as const)[token[2].toLowerCase() as "watch"|"order"|"task"|"service"]);
                    } else {
                      const mention=/(?:^|\s)(@([^@\n]*))$/.exec(before), search=mention?.[2]||"";
                      const matches=[...(vault?[]:eligiblePeople).map(person=>person.name),"Ben"].filter(name=>name.toLocaleLowerCase("vi").startsWith(search.toLocaleLowerCase("vi")));
                      if(mention&&matches.length){referenceToken.current={start:before.length-mention[1].length,end:before.length,value:mention[1]};setMentionQuery(search);setPicker("people");}
                      else {referenceToken.current=null;setMentionQuery("");setPicker(null);}
                    }
                  }}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      void send();
                    }
                    if (e.key === "Escape") {
                      setPicker(null);
                      e.stopPropagation();
                    }
                  }}
                />
                <div className={styles.composeBottom}>
                  <div className={styles.tools}>
                    {!vault&&<Button
                      className={styles.iconButton}
                      disabled={!id || sending}
                      aria-label={vault?"Nhắc Ben":"Nhắc người hoặc gắn nghiệp vụ"}
                      title={vault?"Nhờ Ben hỗ trợ ảnh hoặc tài liệu":"Người, Ben, @watch, @order, @task"}
                      onClick={() =>
                        {referenceToken.current=null;setMentionQuery("");setPicker(picker === "people" ? null : "people");}
                      }
                    >
                      <AtSign />
                    </Button>}
                    <Button className={`${styles.iconButton} ${styles.cameraButton}`} aria-label="Chụp ảnh" title="Chụp ảnh nhanh" disabled={!id||sending||uploading[id]||draft.attachments.length>=CHAT_ATTACHMENT_LIMIT} onClick={()=>mediaComposer.current?.camera()}><Camera/></Button>
                    <Button
                      className={styles.iconButton}
                      disabled={
                        !id ||
                        sending ||
                        uploading[id] ||
                        draft.attachments.length >= CHAT_ATTACHMENT_LIMIT
                      }
                      aria-label="Đính kèm tệp"
                      title="Ảnh, PDF, DOCX, XLSX · Tối đa 10 MB"
                      onClick={() => mediaComposer.current?.choose()}
                    >
                      <ImagePlus />
                    </Button>
                    {!vault&&<Button
                      className={styles.iconButton}
                      aria-label="Tag Ben"
                      title="Nhờ Ben hỗ trợ"
                      onClick={()=>insertMention("ben")}
                    >
                      <Sparkles />
                    </Button>}
                  </div>
                  <Button
                    className={styles.send}
                    aria-label="Gửi tin nhắn"
                    onPointerDown={event=>{if(event.button===0)event.preventDefault();}}
                    disabled={
                      !id ||
                      sending ||
                      uploading[id] ||
                      state.expired ||
                      (conversation?.kind === "DIRECT" &&
                        !conversation.other?.active) ||
                      (!draft.body.trim() &&
                        !draft.references.length &&
                        !draft.attachments.length)
                    }
                    onClick={() => void send()}
                  >
                    <Send />
                  </Button>
                </div>
              </div>
              {uploading[id] && (
                <div className={styles.footer} role="status">Hoàn tất tải ảnh/tệp trước khi gửi.</div>
              )}
            </div>
          </div>
        </div>
      )}
      {inbox && error && (
        <div role="alert" className={styles.error}>
          {error}
        </div>
      )}
      {mobileReference&&<ChatReferenceMobileView reference={mobileReference} onClose={()=>setMobileReference(null)}/>}
      </>}
      {modal && (
        <Modal
          busy={modalBusy}
          actionSheet={modal.kind === "actions"}
          title={
            modal.kind==="vaultInfo"?"Thông tin Kho riêng":modal.kind==="createGroup"?"Tạo nhóm":modal.kind==="groups"?"Các nhóm bạn quản lý":
            modal.kind === "actions" ? "Thao tác tin nhắn" : modal.kind === "history" ? "Tìm & xem lại hội thoại" : modal.kind === "storage" ? "Lưu trữ hội thoại" : modal.kind === "group" ? "Quản lý nhóm" : modal.kind === "people"
              ? conversation?.kind === "DIRECT"
                ? "Thông tin hội thoại"
                : `Thành viên ${conversation?.name || "nhóm"}`
              : modal.kind === "receipts"
                ? "Ai đã xem tin nhắn?"
                : modal.kind === "notifications"
                  ? "Thông báo & nhắc đến bạn"
                  : "Gắn nghiệp vụ"
          }
          onClose={() => setModal(null)}
        >
          {modal.kind === "actions" && <>
          <div className={surfaces.preview}><b>{modal.message.ben?"Ben":modal.message.sender?.name||"Thành viên"}</b><p>{modal.message.body||"Ảnh, tệp hoặc nghiệp vụ đã chia sẻ"}</p></div>
          <div className={surfaces.grid}>
            {modal.showReply!==false && !state.expired && !(conversation?.kind==="DIRECT"&&!conversation.other?.active) && <Button onClick={()=>replyToMessage(modal.message)}><Reply aria-hidden="true"/><span>Trả lời</span></Button>}
            {Boolean(modal.message.body)&&<Button onClick={()=>{void navigator.clipboard.writeText(modal.message.body).then(()=>setModal(null)).catch(()=>setModalError("Chưa sao chép được. Bạn có thể chọn nội dung để sao chép."));}}><Copy aria-hidden="true"/><span>Sao chép nội dung</span></Button>}
            <Button onClick={()=>showModal({kind:"receipts",message:modal.message})}><Info aria-hidden="true"/><span>Xem chi tiết</span></Button>
          </div></>}
          {modal.kind === "history"&&id&&<ChatHistoryBrowser key={id+conversation?.accessRevision} initialKind={modal.section} conversationId={id} load={store.historyItems} onJump={messageId=>{setModal(null);void store.around(id,messageId).then(()=>setJump(messageId)).catch(e=>fail(id,e));}}/>}
          {modal.kind === "storage"&&state.bootstrap?.managedGroup&&<ChatStoragePanel load={store.storageSummary}/>}
          {modal.kind==="vaultInfo"&&<PersonalVaultPanel/>}
          {modal.kind==="createGroup"&&state.bootstrap?.canCreateGroup&&<ChatGroupCreate onBusyChange={setModalBusy} people={people} userId={userId} save={store.createGroup} onSaved={()=>{setModal(null);onOpenConversation?.();}}/>}
          {modal.kind==="groups"&&<div className={ADMIN_PANEL.list}>{(state.bootstrap?.managedGroups||[]).map(group=><Button className={ADMIN_PANEL.listRow} key={group.id} onClick={()=>showModal({kind:"group",groupId:group.id})}><Users aria-hidden="true"/><span><b>{group.name}</b><small>{group.memberIds.length} thành viên</small></span><ChevronRight aria-hidden="true"/></Button>)}</div>}
          {modal.kind === "group" && (()=>{const group=(state.bootstrap?.managedGroups||[state.bootstrap?.managedGroup]).find(g=>g?.id===(modal.groupId||conversation?.id));return group?<ChatGroupEditor onBusyChange={setModalBusy} key={group.id} group={group} people={people} userId={userId} save={store.updateGroup} loadAudit={()=>store.groupAudit(group.id)} onSaved={()=>setModal(null)}/>:null;})()}
          {modal.kind === "people" && (
            <>
              {eligiblePeople.map((person) => (
                <div className={styles.readPerson} key={person.id}>
                  <Avatar person={person} />
                  <div>
                    <b>
                      {person.name}
                      {person.id === userId ? " · Bạn" : ""}
                    </b>
                    <small>Thành viên nội bộ</small>
                  </div>
                  {person.id !== userId && (
                    <Button
                      className={styles.primary}
                      onClick={() => {
                        setModal(null);
                        void store
                          .direct(person.id)
                          .then(() => setInbox(false))
                          .catch((error) => fail(id, error));
                      }}
                    >
                      Nhắn riêng
                    </Button>
                  )}
                </div>
              ))}
              <p className={styles.hint}>
                Chỉ admin được đổi tên nhóm và thêm hoặc bỏ thành viên.
              </p>
            </>
          )}
          {modal.kind === "receipts" && (
            <>
              <p className={styles.hint}>Đã gửi lúc <time dateTime={modal.message.createdAt}>{time(modal.message.createdAt)}</time></p>
              <div className={styles.quote}>
                <b>{modal.message.ben?"Ben":modal.message.sender?.name || "Thành viên"}</b>
                <p>{modal.message.body || "Tệp hoặc nghiệp vụ"}</p>
              </div>
              {receipts === null ? (
                <p className={styles.hint}>Đang tải trạng thái đọc…</p>
              ) : (
                <>
                  {receipts.map((r) => (
                    <div
                      className={styles.readPerson}
                      data-seen={r.seen || undefined}
                      key={r.person.id}
                    >
                      <Avatar person={r.person} />
                      <div>
                        <b>{r.person.name}</b>
                        <small>
                          {r.person.active ? "Người nhận lúc gửi" : "Ngừng hoạt động"}
                        </small>
                      </div>
                      <span className={styles.receiptSeen}>{r.seen ? <>Đã xem{r.readAt&&<small><time dateTime={r.readAt}>{time(r.readAt)}</time></small>}</> : "Chưa xem"}</span>
                    </div>
                  ))}
                  {receipts.length === 0 && (
                    <p className={styles.hint}>{modal.message.recipientSnapshotKnown===false?"Tin cũ chưa có danh sách người nhận được ghi tại thời điểm gửi.":"Không có người nhận khác tại thời điểm gửi."}</p>
                  )}
                </>
              )}
            </>
          )}
          {modal.kind === "notifications" && (
            <>
              {notifications === null ? (
                <p className={styles.hint}>Đang tải thông báo…</p>
              ) : notifications.length ? (
                notifications.map((n) => (
                  <Button
                    key={n.id}
                    className={styles.notification}
                    onClick={() => {
                      setModal(null);
                      setInbox(false);
                      void store
                        .around(n.conversationId, n.messageId)
                        .then(() => setJump(n.messageId))
                        .catch((error) => fail(id, error));
                    }}
                  >
                    <b>{n.title}</b>
                    <p>{n.body}</p>
                    <small>
                      {n.createdAt ? time(n.createdAt) : ""} · Mở tin nhắn
                    </small>
                  </Button>
                ))
              ) : (
                <p className={styles.hint}>Bạn đã xem hết thông báo chat.</p>
              )}
            </>
          )}
          {modal.kind === "reference" && (
            <ChatReferencePicker search={store.searchReferences} busy={busy} onSelect={addReference} />
          )}
          {modalError && (
            <p role="alert" className={styles.error}>
              {modalError}
            </p>
          )}
        </Modal>
      )}
    </section>
  );
}


