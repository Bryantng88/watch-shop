"use client";
import { chatErrorMessage, chatPollDelay, isChatCancellation, isChatConnectionError, type ChatConnection } from "../shared/chat-connection";
import { CHAT_ATTACHMENT_LIMIT } from "../shared/chat-limits";
import {INBOX_CHANGED,parseInboxPage,type InboxPage} from "@/domains/notification/shared/inbox";
import {NOTIFICATION_CONVERSATION_ID} from "@/domains/notification/shared/conversation";
import { boundedMessageWindow } from "../shared/chat-window";
import { benChatCommand } from "../shared/ben-mention";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import type {
  ChatAttachment,
  ChatBootstrap,
  ChatConversation,
  ChatDraft,
  ChatMessage,
  ChatMessagePage,
  ChatReceipt,
  ChatReadState,
  ChatReference,
  ChatReferenceInput,
  ChatReferenceSearchResult,
} from "../shared/chat.types";
import { emptyChatDraft } from "../shared/chat.types";

type Selection = "common" | "ben" | string;
type State = {
  connection: ChatConnection;
  notificationPage:InboxPage|null;
  bootstrap: ChatBootstrap | null;
  selected: Selection;
  dockOpen: boolean;
  messages: Record<string, ChatMessage[]>;
  typing: Record<string, NonNullable<ChatMessagePage["typing"]>>;
  benActivity: Record<string, ChatMessagePage["benActivity"]>;
  drafts: Record<string, ChatDraft>;
  hasOlder: Record<string, boolean>;
  historyMode: Record<string, boolean>;
  loading: Record<string, boolean>;
  sending: Record<string, boolean>;
  error: string;
  errors: Record<string, string>;
  reads: Record<string, { states: ChatReadState[]; recipients: string[] }>;
  expired: boolean;
  revision: number;
};
const initial = (): State => ({
  connection: "online",
  notificationPage:null,
  bootstrap: null,
  selected: "common",
  dockOpen: false,
  messages: {},
  typing: {},
  benActivity: {},
  drafts: {},
  hasOlder: {},
  historyMode: {},
  loading: {},
  sending: {},
  error: "",
  errors: {},
  reads: {},
  expired: false,
  revision: 0,
});
const endpoint = "/api/admin/internal-chat";
type Pending = {
  requestId: string;
  signature: string;
  restoredDraft?: ChatDraft;
  payload: {
    conversationId: string;
    requestId: string;
    body: string;
    mentions: string[];
    references: ChatReferenceInput[];
    attachmentIds: string[];
    replyToId: string | null;
  };
};
export class ChatRequestError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
const uniqueMessages = (rows: ChatMessage[]) => {
  const map = new Map<string, ChatMessage>();
  for (const m of rows) {
    for (const [key, old] of map)
      if (old.requestId === m.requestId && old.sender?.id === m.sender?.id)
        map.delete(key);
    map.set(m.id, m);
  }
  return [...map.values()].sort((a, b) =>
    a.sequence !== "0" && b.sequence !== "0"
      ? BigInt(a.sequence) < BigInt(b.sequence)
        ? -1
        : BigInt(a.sequence) > BigInt(b.sequence)
          ? 1
          : 0
      : a.createdAt.localeCompare(b.createdAt),
  );
};

export function createChatStore(userId: string) {
  // Requests overlap, but draft attachments commit in picker order.
  const uploadCommits = new Map<string, Promise<void>>();
  let selectionIntent=0;
  let state = initial(),
    listeners = new Set<() => void>(),
    members = 0,
    visible = 0,
    timer: ReturnType<typeof setTimeout> | undefined,
    draftTimer: ReturnType<typeof setTimeout> | undefined,
    channel: BroadcastChannel | undefined,
    booting: Promise<void> | undefined,
    disposed = false,
    ticking = false,
    lastBootstrap = 0;
  const syncFailures = new Set<string>();
  let reconnectAttempts = 0;
  const publishConnection = () => {
    if (state.expired || disposed) return;
    const failed = syncFailures.has("bootstrap") || syncFailures.has(`messages:${state.selected}`);
    const connection: ChatConnection = typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : failed ? "reconnecting" : "online";
    if (connection !== state.connection) emit({ connection });
  };
  const syncSucceeded = (scope: string) => { syncFailures.delete(scope); publishConnection(); };
  const syncFailed = (scope: string) => { syncFailures.add(scope); publishConnection(); };
  const references = new Map<string, ChatReference>();
  const serverState = initial(),
    pending = new Map<string, Pending>(),
    cursor = new Map<string, string>(),
    draftTimes = new Map<string,number>(),
    reading = new Map<string, Promise<void>>(),
    loading = new Map<string, Promise<void>>(),
    controllers = new Set<AbortController>();
  const dockOwners = new Set<string>();
  const storageKey = `watchshop:internal-chat:drafts:v1:${userId}`;
  const emit = (next: Partial<State>) => {
    state = { ...state, ...next, revision: state.revision + 1 };
    for (const fn of listeners) fn();
  };
  const reset = () => {
    syncFailures.clear();
    reconnectAttempts = 0;
    for (const burst of typingBursts.values()) clearTimeout(burst.idle);
    typingBursts.clear();
    for (const c of controllers) c.abort();
    controllers.clear();
    pending.clear();
    cursor.clear();
    draftTimes.clear();
    references.clear();
    emit({
      ...initial(),
      expired: true,
      error: "Phiên đăng nhập đã thay đổi. Vui lòng đăng nhập lại.",
    });
    try {
      localStorage.removeItem(storageKey);
    } catch {
      /* Storage is optional. */
    }
  };
  async function request<T>(url: string, init?: RequestInit): Promise<T> {
    if (state.expired)
      throw new ChatRequestError("Phiên đăng nhập đã hết hạn.", 401);
    const controller = new AbortController();
    controllers.add(controller);
    const externalAbort=()=>controller.abort();
    if(init?.signal?.aborted)controller.abort();
    init?.signal?.addEventListener("abort",externalAbort,{once:true});
    let timedOut = false;
    const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, 20000);
    try {
      const response = await fetch(url, {
        ...init,
        cache: "no-store",
        credentials: "same-origin",
        signal: controller.signal,
      });
      const body = await response.json().catch(() => { if (response.ok) throw new ChatRequestError("Chưa kết nối được máy chủ.", 502); return {}; });
      if (!response.ok) {
        if (response.status === 401) reset();
        throw new ChatRequestError(
          body.error || "Chưa thực hiện được yêu cầu. Vui lòng thử lại.",
          response.status,
        );
      }
      if (disposed || state.expired)
        throw new ChatRequestError("Phiên chat không còn hoạt động.", 401);
      return body as T;
    } catch (error) {
      if (init?.signal?.aborted || disposed || state.expired) throw new DOMException("Request cancelled", "AbortError");
      if (!timedOut && isChatCancellation(error)) throw error;
      if (timedOut) { if (url.startsWith(endpoint)) syncFailed("bootstrap"); throw new ChatRequestError("Kết nối đang chậm. Hệ thống sẽ tự thử lại.", 0); }
      if (isChatConnectionError(error)) { if (url.startsWith(endpoint)) syncFailed("bootstrap"); throw new ChatRequestError("Kết nối tạm gián đoạn. Hệ thống sẽ tự thử lại.", error instanceof ChatRequestError ? error.status : 0); }
      throw error;
    } finally {
      clearTimeout(timeout);
      controllers.delete(controller);
      init?.signal?.removeEventListener("abort",externalAbort);
    }
  }
  const post = <T>(body: unknown) =>
    request<T>(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  let noticeLoading:Promise<void>|undefined,noticeAgain=false;
  async function refreshNotifications(){
    if(noticeLoading){noticeAgain=true;return noticeLoading;}
    noticeLoading=(async()=>{try{
      const value=await request<InboxPage&{userId:string}>("/api/admin/notifications?channel=system&take=1&order=created");
      if(value.userId!==userId){if(value.userId)reset();return;}
      emit({notificationPage:parseInboxPage(value)});
    }catch{/* Notification outages must not interrupt ordinary conversations. */}finally{noticeLoading=undefined;if(noticeAgain&&!disposed&&members){noticeAgain=false;void refreshNotifications();}}})();
    return noticeLoading;
  }
  const notificationChanged=(event:Event)=>{const owner=(event as CustomEvent).detail?.userId;if(!owner||owner===userId)void refreshNotifications();};
  const typingBursts=new Map<string,{sessionId:string;sentAt:number;idle:ReturnType<typeof setTimeout>}>();
  const typingWrites=new Map<string,Promise<unknown>>();
  function sendTyping(id:string,sessionId:string,active:boolean){
    const next=(typingWrites.get(id)||Promise.resolve()).catch(()=>{}).then(()=>{
      if(disposed||state.expired)return;
      return post({action:"typing",conversationId:id,sessionId,active});
    }).catch(()=>{}).finally(()=>{if(typingWrites.get(id)===next)typingWrites.delete(id);});
    typingWrites.set(id,next);
  }
  function typing(id:string,active:boolean){
    const previous=typingBursts.get(id);
    if(!active){if(previous){clearTimeout(previous.idle);typingBursts.delete(id);sendTyping(id,previous.sessionId,false);}return;}
    if(disposed||state.expired||state.selected!==id||document.visibilityState!=="visible"||!visible)return;
    const room=state.bootstrap?.conversations.find(room=>room.id===id);
    if(!room||room.isVault)return;
    if(previous)clearTimeout(previous.idle);
    const burst=previous||{sessionId:crypto.randomUUID(),sentAt:0,idle:undefined as unknown as ReturnType<typeof setTimeout>};
    burst.idle=setTimeout(()=>typing(id,false),4000);
    if(!previous||Date.now()-burst.sentAt>=3000){burst.sentAt=Date.now();sendTyping(id,burst.sessionId,true);}
    typingBursts.set(id,burst);
  }
  function stopTyping(){for(const id of [...typingBursts.keys()])typing(id,false);}
  function readStoredDrafts() {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const stored=JSON.parse(raw);
      const entries: Array<[string,{updatedAt:number;draft:ChatDraft}]> = stored?.format===2 ? Object.entries(stored.entries||{}) : Object.entries(stored).map(([id,draft])=>[id,{updatedAt:Date.now(),draft:draft as ChatDraft}]);
      const parsed=Object.fromEntries(entries.filter(([,v])=>v&&typeof v.updatedAt==="number"&&v.updatedAt>Date.now()-7*86400000).sort((a,b)=>b[1].updatedAt-a[1].updatedAt).slice(0,30).map(([id,v])=>{draftTimes.set(id,v.updatedAt);return[id,v.draft];}));
      const drafts: Record<string, ChatDraft> = {};
      for (const [key, draft] of Object.entries(parsed)) {
        if (
          !/^[\w-]{1,128}$/.test(key) ||
          !draft ||
          typeof draft.body !== "string" ||
          draft.body.length > 8000
        )
          continue;
        drafts[key] = {
          body: draft.body,
          mentions: Array.isArray(draft.mentions)
            ? draft.mentions.filter((v) => typeof v === "string").slice(0, 30)
            : [],
          references: Array.isArray(draft.references)
            ? draft.references
                .filter(
                  (v) =>
                    v &&
                    ["WORK", "WATCH", "ORDER", "SERVICE"].includes(v.type) &&
                    typeof v.id === "string",
                )
                .slice(0, 5)
            : [],
          attachments: Array.isArray(draft.attachments)
            ? draft.attachments
                .filter(
                  (a) =>
                    a &&
                    typeof a.id === "string" &&
                    typeof a.name === "string" &&
                    a.url ===
                      `/api/admin/internal-chat/files/${encodeURIComponent(a.id)}`,
                )
                .slice(0, CHAT_ATTACHMENT_LIMIT)
            : [],
          replyTo:
            draft.replyTo && typeof draft.replyTo.id === "string"
              ? {
                  id: draft.replyTo.id,
                  body: String(draft.replyTo.body || "").slice(0, 300),
                  senderName: String(draft.replyTo.senderName || "").slice(
                    0,
                    100,
                  ),
                }
              : null,
        };
      }
      emit({ drafts });
    } catch {
      /* Never prevent chat when local storage is unavailable. */
    }
  }
  function saveDrafts() {
    if (draftTimer) clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      try {
        localStorage.setItem(storageKey, JSON.stringify({format:2,entries:Object.fromEntries(Object.entries(state.drafts).filter(([id])=>(draftTimes.get(id)||0)>Date.now()-7*86400000).sort(([a],[b])=>(draftTimes.get(b)||0)-(draftTimes.get(a)||0)).slice(0,30).map(([id,draft])=>[id,{draft,updatedAt:draftTimes.get(id)}]))}));
      } catch {
        /* The in-memory shared draft remains available. */
      }
    }, 120);
  }
  async function refreshBootstrap() {
    if (booting) return booting;
    booting = (async () => {
      try {
        const bootstrap = await request<ChatBootstrap>(endpoint);
        if (bootstrap.userId !== userId) {
          reset();
          return;
        }
        lastBootstrap = Date.now();
        syncSucceeded("bootstrap");
        void refreshNotifications();
        const allowed = new Set(bootstrap.conversations.map(c => c.id));
        const revoked = new Set([...Object.keys(state.drafts).filter(id=>!allowed.has(id)),...(state.bootstrap?.conversations || []).filter(c => !allowed.has(c.id)||c.accessRevision!==bootstrap.conversations.find(n=>n.id===c.id)?.accessRevision).map(c => c.id)]);
        emit({ bootstrap, error: "", benActivity:Object.fromEntries(Object.entries(state.benActivity).filter(([id])=>!revoked.has(id))), typing:Object.fromEntries(Object.entries(state.typing).filter(([id])=>!revoked.has(id))), messages: Object.fromEntries(Object.entries(state.messages).filter(([id]) => !revoked.has(id))), drafts: Object.fromEntries(Object.entries(state.drafts).filter(([id]) => !revoked.has(id))), ...(revoked.has(state.selected) ? { selected: "common" as const } : {}) });
        if(revoked.size) { for(const id of revoked){cursor.delete(id);pending.delete(id);draftTimes.delete(id);} references.clear(); saveDrafts(); }
        if (state.selected === "ben") {
          const vault = bootstrap.conversations.find(c => c.isVault);
          if (vault) emit({selected:vault.id});
        }
        if (state.selected === "common") {
          const common = bootstrap.conversations.find(
            (c) => c.kind === "COMMON",
          );
          if (common) emit({ selected: common.id });
        }
      } catch (e) {
        if (isChatCancellation(e) || disposed) return;
        if (e instanceof ChatRequestError && e.status === 403) reset();
        else if (!state.expired && isChatConnectionError(e)) { syncFailed("bootstrap"); emit({error: ""}); }
        else if (!state.expired)
          emit({
            error: chatErrorMessage(e, "Chưa tải được hội thoại. Vui lòng thử lại."),
          });
      } finally {
        booting = undefined;
      }
    })();
    return booting;
  }
  async function loadMessages(id: string, older = false) {
    if (!id || id === "ben" || id === "ben-review" || id === NOTIFICATION_CONVERSATION_ID || id === "common" || state.expired) return;
    const key = id + ":" + (older ? "older" : "newer");
    if (loading.has(key)) return loading.get(key);
    const work = (async () => {
      emit({ loading: { ...state.loading, [id]: true } });
      try {
        const existing = state.messages[id] || [],
          oldest = existing.find((m) => m.sequence !== "0")?.sequence;
        const after = cursor.get(id),
          query =
            older && oldest
              ? `&before=${oldest}`
              : after
                ? `&after=${after}`
                : "";
        const revision=state.bootstrap?.conversations.find(c=>c.id===id)?.accessRevision;
        const page = await request<ChatMessagePage>(
          `${endpoint}?conversationId=${encodeURIComponent(id)}${query}`,
        );
        syncSucceeded(`messages:${id}`);
        if(state.bootstrap&&(!state.bootstrap.conversations.some(c=>c.id===id)||revision!==state.bootstrap.conversations.find(c=>c.id===id)?.accessRevision))return;
        const windowed=page.items.length ? boundedMessageWindow(uniqueMessages([
          ...(state.messages[id] || []),
          ...page.items,
        ]),older) : {items: state.messages[id] || existing, trimmed: false};
        const items=windowed.items;
        for (const m of page.items) {
          for (const ref of m.references)
            references.set(ref.type + ":" + ref.id, ref);
          if (!cursor.has(id) || BigInt(m.sequence) > BigInt(cursor.get(id)!))
            cursor.set(id, m.sequence);
        }
        emit({
          benActivity: {...state.benActivity,[id]:page.benActivity||null},
          typing: {...state.typing,[id]:page.typing||[]},
          reads: {
            ...state.reads,
            [id]: { states: page.readStates, recipients: page.recipientIds },
          },
          messages: { ...state.messages, [id]: items },
          hasOlder: {
            ...state.hasOlder,
            ...(older || !after ? { [id]: page.hasOlder } : windowed.trimmed ? {[id]:true} : {}),
          },
          historyMode: {...state.historyMode,[id]: older && windowed.trimmed ? true : state.historyMode[id]||false},
          errors: { ...state.errors, [id]: "" },
        });
        const keepReferences=new Set([...Object.values({...state.messages,[id]:items}).flatMap(rows=>rows.flatMap(m=>m.references.map(r=>r.type+":"+r.id))),...Object.values(state.drafts).flatMap(d=>d.references.map(r=>r.type+":"+r.id))]);
        for(const key of references.keys())if(!keepReferences.has(key))references.delete(key);
        if(older&&windowed.trimmed)cursor.set(id,items.at(-1)?.sequence||"0");
        if (page.hasNewer && !older)
          setTimeout(() => void loadMessages(id).catch(() => undefined), 0);
      } catch (e) {
        if (isChatCancellation(e) || disposed) return;
        if (!state.expired && isChatConnectionError(e)) {
          syncFailed(`messages:${id}`);
          emit({errors: {...state.errors, [id]: ""}});
        } else if (!state.expired)
          emit({
            errors: {
              ...state.errors,
              [id]: chatErrorMessage(e, "Chưa tải được tin nhắn. Vui lòng thử lại."),
            },
          });
        throw e;
      } finally {
        loading.delete(key);
        emit({ loading: { ...state.loading, [id]: false } });
        if(!ticking&&members&&visible&&!disposed&&state.selected===id&&(state.benActivity[id]||state.typing[id]?.length)){
          if(timer)clearTimeout(timer);
          timer=setTimeout(()=>void tick(),1000);
        }
      }
    })();
    loading.set(key, work);
    return work;
  }
  function broadcast() {
    channel?.postMessage({ kind: "invalidate" });
    window.dispatchEvent(new Event("internal-chat-changed"));
    window.dispatchEvent(new Event("admin-notifications-changed"));
  }
  async function tick() {
    if (disposed || !members || ticking || state.expired) return;
    ticking = true;
    try {
      if (navigator.onLine === false) { publishConnection(); return; }
      if (document.visibilityState === "visible") {
        if (!state.bootstrap || state.connection !== "online" || Date.now() - lastBootstrap > 10000)
          await refreshBootstrap();
        if (
          visible &&
          state.selected !== "ben-review" &&
          !state.historyMode[state.selected]
        )
          await loadMessages(state.selected);
      }
    } catch {
      /* The next bounded poll retries. */
    } finally {
      ticking = false;
      if (timer) clearTimeout(timer);
      reconnectAttempts = state.connection === "online" ? 0 : Math.min(3, reconnectAttempts + 1);
      if (members && !disposed && !state.expired)
        timer = setTimeout(() => void tick(), chatPollDelay(state.connection, reconnectAttempts, Boolean(visible), Boolean(state.benActivity[state.selected] || state.typing[state.selected]?.length)));
    }
  }
  const pushVisibility=(event:MessageEvent)=>{
    if(event.data?.type!=="CHAT_PUSH_VISIBILITY"||!event.ports?.[0])return;
    const room=currentChatConversation(state.bootstrap?.conversations,state.selected);
    const active=Boolean(!disposed&&document.visibilityState==="visible"&&document.hasFocus()&&room?.id===event.data.conversationId&&Array.from(document.querySelectorAll<HTMLElement>("[data-message-id]")).some(element=>{if(element.dataset.messageId!==event.data.messageId||!element.getClientRects().length)return false;const box=element.getBoundingClientRect(),scroller=element.parentElement?.getBoundingClientRect();return box.top>=Math.max(0,scroller?.top||0)&&box.bottom<=Math.min(window.innerHeight,scroller?.bottom||window.innerHeight);}));
    event.ports[0].postMessage({active});
    if(!active&&!disposed)void refreshBootstrap().catch(()=>{});
  };
  if(typeof navigator!=="undefined"&&"serviceWorker" in navigator)navigator.serviceWorker.addEventListener("message",pushVisibility);
  const offline = () => { if (!state.expired) emit({connection:"offline"}); stopTyping(); };
  const wake = () => {
    if (document.visibilityState !== "visible")stopTyping();
    if (document.visibilityState === "visible") {
      if (state.connection === "offline" && navigator.onLine !== false) { syncFailures.add("bootstrap"); publishConnection(); }
      if (timer) clearTimeout(timer);
      void tick();
    }
  };
  const storage = (e: StorageEvent) => {
    if (e.key === storageKey) readStoredDrafts();
    if(e.key===INBOX_CHANGED&&e.newValue){try{if(JSON.parse(e.newValue).userId===userId)void refreshNotifications();}catch{/* Ignore unrelated storage. */}}
  };
  function connect(active: boolean) {
    members++;
    if (active) visible++;
    if (members === 1) {
      disposed = false;
      readStoredDrafts();
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel(`watchshop:internal-chat:${userId}`);
        channel.onmessage = () => {
          void refreshBootstrap();
          if (visible) void loadMessages(state.selected).catch(() => undefined);
        };
      }
      document.addEventListener("visibilitychange", wake);
      window.addEventListener("focus", wake);
      window.addEventListener("online", wake);
      window.addEventListener("offline", offline);
      window.addEventListener("storage", storage);
      window.addEventListener(INBOX_CHANGED,notificationChanged);
      void tick();
    } else if (active) wake();
    return () => {
      members--;
      if (active) visible--;
      if (!visible)stopTyping();
      if (!members) {
        if (timer) clearTimeout(timer);
        document.removeEventListener("visibilitychange", wake);
        window.removeEventListener("focus", wake);
        window.removeEventListener("online", wake);
        window.removeEventListener("offline", offline);
        window.removeEventListener("storage", storage);
        window.removeEventListener(INBOX_CHANGED,notificationChanged);
        channel?.close();
        channel = undefined;
      }
    };
  }
  const store = {
    refreshNotifications,
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getSnapshot: () => state,
    getServerSnapshot: () => serverState,
    connect,
    refresh: refreshBootstrap,
    async retryConnection() {
      if (state.expired || disposed) return;
      if (navigator.onLine === false) { offline(); return; }
      await refreshBootstrap();
      if (!state.expired) await loadMessages(state.selected).catch(() => {});
      if (members && !ticking && !disposed && !state.expired) {
        if (timer) clearTimeout(timer);
        if (state.connection === "online") reconnectAttempts = 0;
        timer = setTimeout(() => void tick(), chatPollDelay(state.connection, reconnectAttempts, Boolean(visible), Boolean(state.benActivity[state.selected] || state.typing[state.selected]?.length)));
      }
    },
    typing,
    expireTyping(id:string){const people=state.typing[id]||[];const live=people.filter(person=>Date.parse(person.expiresAt)>Date.now());if(live.length!==people.length)emit({typing:{...state.typing,[id]:live}});},
    async createGroup(input:{requestId:string;name:string;memberIds:string[]}) {
      const group=await post<{id:string}>({action:"createGroup",input});
      await refreshBootstrap();
      await store.select(group.id);
    },
    groupAudit(id:string) {return request<import("../shared/chat.types").ChatGroupEvent[]>(endpoint+"?groupAudit="+encodeURIComponent(id));},
    storageSummary() {return request<import("../shared/chat.types").ChatStorageSummary>(endpoint+"?storage=1");},
    historyItems(id:string,kind:"search"|"files"|"references",query:string,cursor?:string) {return request<import("../shared/chat.types").ChatHistoryPage>(endpoint+"?conversationId="+encodeURIComponent(id)+"&history="+kind+"&q="+encodeURIComponent(query)+(cursor?"&cursor="+encodeURIComponent(cursor):""));},
    async updateGroup(input: import("zod").input<typeof import("../shared/chat-input").chatGroupInput>) {
      await post({ action: "group", input });
      await refreshBootstrap();
    },
    setDockOpen(open: boolean, owner = "default") {
      if (open) dockOwners.add(owner);
      else dockOwners.delete(owner);
      emit({ dockOpen: dockOwners.size > 0 });
    },
    async select(id: string) {
      if(state.selected!==id)typing(state.selected,false);
      selectionIntent++;
      if (id === "ben" || id === "ben-review") {
        if (!state.bootstrap) await refreshBootstrap();
        const vault = state.bootstrap?.conversations.find(c => c.isVault);
        if (!vault) throw new Error("Chưa mở được Kho riêng. Vui lòng thử lại.");
        id = vault.id;
      }
      const retained=Object.keys(state.messages).filter(key=>key!==id&&!state.sending[key]).slice(-7);
      const keep=(key:string)=>key===id||retained.includes(key)||Boolean(state.sending[key]);
      for(const key of Object.keys(state.messages))if(!keep(key))cursor.delete(key);
      emit({ selected: id, error: "", benActivity:Object.fromEntries(Object.entries(state.benActivity).filter(([key])=>keep(key))), typing:Object.fromEntries(Object.entries(state.typing).filter(([key])=>keep(key))), messages:Object.fromEntries(Object.entries(state.messages).filter(([key])=>keep(key))), historyMode:Object.fromEntries(Object.entries(state.historyMode).filter(([key])=>keep(key))), hasOlder:Object.fromEntries(Object.entries(state.hasOlder).filter(([key])=>keep(key))), reads:Object.fromEntries(Object.entries(state.reads).filter(([key])=>keep(key))) });
      if (!state.historyMode[id]) await loadMessages(id);
    },
    draft(id: string) {
      return state.drafts[id] || emptyChatDraft();
    },
    updateDraft(id: string, patch: Partial<ChatDraft>) {
      draftTimes.set(id,Date.now());
      emit({
        drafts: {
          ...state.drafts,
          [id]: { ...(state.drafts[id] || emptyChatDraft()), ...patch },
        },
      });
      saveDrafts();
    },
    async direct(personId:string,options?:{onSelected?:()=>void;isCurrent?:()=>boolean}){
      const intent=++selectionIntent;
      const result=await post<{id:string}>({action:"direct",userId:personId});
      if(intent!==selectionIntent||(options?.isCurrent&&!options.isCurrent())){void refreshBootstrap();return result.id;}
      const bootstrap=state.bootstrap,other=bootstrap?.people.find(p=>p.id===personId);
      if(bootstrap&&other&&!bootstrap.conversations.some(c=>c.id===result.id))emit({bootstrap:{...bootstrap,conversations:[...bootstrap.conversations,{id:result.id,kind:"DIRECT",name:other.name,other,latestSequence:"0",lastReadSequence:"0",muted:false,unreadCount:0,lastMessage:null,accessRevision:"direct"}]}});
      const loading=store.select(result.id);
      options?.onSelected?.();
      void refreshBootstrap();
      await loading;
      return result.id;
    },
    async send(id: string, retryMessage?: ChatMessage) {
      if (state.sending[id]) return;
      typing(id,false);
      if (state.historyMode[id]) await store.latest(id);
      if(retryMessage&&(!retryMessage.error||retryMessage.sender?.id!==userId||retryMessage.conversationId!==id))throw new Error("Không thể gửi lại tin nhắn này.");
      const draft:ChatDraft = retryMessage?{body:retryMessage.body,mentions:retryMessage.mentionedUserIds,references:retryMessage.references.map(({type,id})=>({type,id})),attachments:retryMessage.attachments,replyTo:retryMessage.replyTo}:store.draft(id);
      if (
        !draft.body.trim() &&
        !draft.attachments.length &&
        !draft.references.length
      )
        return;
      const signature = JSON.stringify(draft),
        old = pending.get(id),
        requestId =
          retryMessage?.requestId || (old?.signature === signature ? old.requestId : crypto.randomUUID());
      const attempt: Pending = {
        requestId,
        signature,
        payload: {
          conversationId: id,
          requestId,
          body: draft.body,
          mentions: draft.mentions,
          references: draft.references.map(({ type, id }) => ({ type, id })),
          attachmentIds: draft.attachments.map((a) => a.id),
          replyToId: draft.replyTo?.id || null,
        },
      };
      // Retrying may clear a restored failed draft, but never edits to the next draft.
      const clearRestored=retryMessage&&old?.requestId===requestId&&old.restoredDraft===store.draft(id);
      pending.set(id, attempt);
      // The outgoing snapshot is independent of the now-editable composer.
      if(!retryMessage||clearRestored)store.updateDraft(id,emptyChatDraft());
      const self = state.bootstrap?.people.find((p) => p.id === userId) || {
        id: userId,
        name: "Bạn",
        avatarUrl: null,
        active: true,
      };
      const optimistic: ChatMessage = {
        id: "pending:" + requestId,
        sequence: "0",
        conversationId: id,
        sender: self,
        requestId,
        body: draft.body,
        createdAt: new Date().toISOString(),
        mentionedUserIds: draft.mentions,
        references: draft.references.map(
          (ref) =>
            references.get(ref.type + ":" + ref.id) || {
              ...ref,
              title:
                ref.type === "WORK"
                  ? "Công việc"
                  : ref.type === "WATCH"
                    ? "Đồng hồ"
                    : ref.type === "ORDER"
                      ? "Đơn hàng"
                      : "Phiếu dịch vụ",
              href: null,
              available: false,
            },
        ),
        replyTo: draft.replyTo,
        attachments: draft.attachments,
        pending: true,
      };
      emit({
        sending: { ...state.sending, [id]: true },
        messages: {
          ...state.messages,
          [id]: boundedMessageWindow(uniqueMessages([
            ...(state.messages[id] || []),
            optimistic,
          ]),false).items,
        },
        errors: { ...state.errors, [id]: "" },
      });
      try {
        const result = await post<{ id: string; sequence: string }>({
          action: "send",
          input: attempt.payload,
        });
        pending.delete(id);
        emit({
          benActivity: {...state.benActivity,[id]:benChatCommand(attempt.payload.body,Boolean(state.bootstrap?.conversations.find(room=>room.id===id)?.isVault))!==null?"QUEUED":state.benActivity[id]},
          messages: {
            ...state.messages,
            [id]: (state.messages[id] || []).map((m) =>
              m.requestId === requestId && m.sender?.id === userId
                ? {
                    ...m,
                    id: result.id,
                    sequence: result.sequence,
                    pending: false,
                  }
                : m,
            ),
          },
        });
        broadcast();
        // The POST is authoritative. Reconciliation must not lock the composer.
        void Promise.allSettled([loadMessages(id), refreshBootstrap()]);
      } catch (e) {
        const error = isChatConnectionError(e) ? "Chưa gửi được. Nội dung vẫn được giữ lại." : chatErrorMessage(e, "Chưa gửi được tin nhắn.");
        if(!state.expired&&state.bootstrap?.conversations.some(room=>room.id===id)&&JSON.stringify(store.draft(id))===JSON.stringify(emptyChatDraft())){
          store.updateDraft(id,draft);attempt.restoredDraft=store.draft(id);
        }
        if (!state.expired)
          emit({
            messages: {
              ...state.messages,
              [id]: (state.messages[id] || []).map((m) =>
                m.requestId === requestId && m.sender?.id === userId
                  ? { ...m, pending: false, error }
                  : m,
              ),
            },
          });
        throw e;
      } finally {
        emit({ sending: { ...state.sending, [id]: false } });
      }
    },
    async older(id: string) {
      await loadMessages(id, true);
    },
    async around(id: string, messageId: string) {
      selectionIntent++;
      if (state.sending[id])
        throw new ChatRequestError(
          "Chờ tin nhắn gửi xong trước khi mở tin cũ.",
          409,
        );
      emit({ selected: id, loading: { ...state.loading, [id]: true } });
      try {
        const page = await request<ChatMessagePage>(
          `${endpoint}?conversationId=${encodeURIComponent(id)}&around=${encodeURIComponent(messageId)}`,
        );
        cursor.set(id, page.items.at(-1)?.sequence || "0");
        emit({
          messages: { ...state.messages, [id]: page.items },
          hasOlder: { ...state.hasOlder, [id]: page.hasOlder },
          historyMode: { ...state.historyMode, [id]: page.hasNewer },
          reads: {
            ...state.reads,
            [id]: { states: page.readStates, recipients: page.recipientIds },
          },
        });
      } finally {
        emit({ loading: { ...state.loading, [id]: false } });
      }
    },
    async latest(id: string) {
      cursor.delete(id);
      emit({
        messages: { ...state.messages, [id]: [] },
        historyMode: { ...state.historyMode, [id]: false },
      });
      await loadMessages(id);
    },
    notifications() {
      return request<
        Array<{
          id: string;
          title: string;
          body: string;
          conversationId: string;
          messageId: string;
          createdAt: string | null;
        }>
      >(endpoint + "?notifications=1");
    },
    async markRead(id: string, messageId: string) {
      const key = id + ":" + messageId;
      if (reading.has(key)) return reading.get(key);
      const work = (async () => {
        try {
          const result = await post<{ sequence: string }>({
            action: "read",
            conversationId: id,
            messageId,
          });
          const bootstrap = state.bootstrap;
          if (bootstrap)
            emit({
              bootstrap: {
                ...bootstrap,
                conversations: bootstrap.conversations.map((c) =>
                  c.id === id &&
                  BigInt(result.sequence) >= BigInt(c.lastReadSequence)
                    ? {
                        ...c,
                        lastReadSequence: result.sequence,
                        unreadCount:
                          result.sequence === c.latestSequence
                            ? 0
                            : c.unreadCount,
                      }
                    : c,
                ),
              },
            });
          if(bootstrap?.conversations.some(c=>c.id===id&&result.sequence===c.latestSequence)&&typeof navigator!=="undefined"&&"serviceWorker" in navigator){
            void navigator.serviceWorker.getRegistration("/admin/ben").then(reg=>reg?.getNotifications({tag:`chat:${userId}:${id}`})).then(rows=>rows?.forEach(row=>row.close())).catch(()=>{});
          }
          broadcast();
        } finally {
          reading.delete(key);
        }
      })();
      reading.set(key, work);
      return work;
    },
    receipts(id: string, messageId: string) {
      return request<ChatReceipt[]>(
        `${endpoint}?conversationId=${encodeURIComponent(id)}&receipts=${encodeURIComponent(messageId)}`,
      );
    },
    async mute(id: string, muted: boolean) {
      await post({ action: "mute", conversationId: id, muted });
      await refreshBootstrap();
      broadcast();
    },
    async searchReferences(query: string, signal: AbortSignal, kind?: ChatReferenceInput["type"]) {
      return request<ChatReferenceSearchResult[]>(`${endpoint}?referenceSearch=${encodeURIComponent(query)}${kind ? `&referenceKind=${kind}` : ""}`, { signal });
    },
    async reference(ref: ChatReferenceInput) {
      const result = await request<ChatReference>(
        `${endpoint}?referenceType=${ref.type}&referenceId=${encodeURIComponent(ref.id)}`,
      );
      if (!result.available)
        throw new ChatRequestError(
          "Bạn không có quyền xem nghiệp vụ này.",
          403,
        );
      references.set(ref.type + ":" + ref.id, result);
      return result;
    },
    referenceLabel(ref: ChatReferenceInput) {
      return (
        references.get(ref.type + ":" + ref.id)?.title ||
        {
          WORK: "Công việc",
          WATCH: "Đồng hồ",
          ORDER: "Đơn hàng",
          SERVICE: "Phiếu dịch vụ",
        }[ref.type] +
          " · " +
          ref.id
      );
    },
    async upload(id: string, file: File, uploadId = crypto.randomUUID()) {
      if (file.size > 10 * 1024 * 1024)
        throw new ChatRequestError("Tệp đính kèm tối đa 10 MB.", 413);
      const previous = uploadCommits.get(id) || Promise.resolve();
      let release!: () => void;
      const commit = new Promise<void>(resolve => { release = resolve; });
      uploadCommits.set(id, commit);
      try {
      const form = new FormData();
      form.set("file", file);
      form.set("uploadId", uploadId);
      const attachment = await request<ChatAttachment>(
        `${endpoint}/files?conversationId=${encodeURIComponent(id)}`,
        { method: "POST", body: form },
      );
      await previous;
      const draft = store.draft(id);
      if (draft.attachments.length >= CHAT_ATTACHMENT_LIMIT) {
        await store.removeFile(id, attachment.id);
        throw new ChatRequestError(`Mỗi tin nhắn tối đa ${CHAT_ATTACHMENT_LIMIT} ảnh hoặc tệp.`, 400);
      }
      store.updateDraft(id, {
        attachments: [...draft.attachments, attachment],
      });
      return attachment;
      } finally {
        await previous;
        release();
        if (uploadCommits.get(id) === commit) uploadCommits.delete(id);
      }
    },
    async removeFile(id: string, attachmentId: string) {
      await request(`${endpoint}/files/${encodeURIComponent(attachmentId)}`, {
        method: "DELETE",
      });
      store.updateDraft(id, {
        attachments: store
          .draft(id)
          .attachments.filter((a) => a.id !== attachmentId),
      });
    },
    dispose() {
      stopTyping();
      disposed = true;
      if(typeof navigator!=="undefined"&&"serviceWorker" in navigator)navigator.serviceWorker.removeEventListener("message",pushVisibility);
      if (timer) clearTimeout(timer);
      if (draftTimer) clearTimeout(draftTimer);
      for (const c of controllers) c.abort();
      channel?.close();
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
      window.removeEventListener("online", wake);
      window.removeEventListener("offline", offline);
      window.removeEventListener("storage", storage);
      window.removeEventListener(INBOX_CHANGED,notificationChanged);
      reset();
      listeners = new Set();
    },
  };
  return store;
}
export type ChatStore = ReturnType<typeof createChatStore>;
const stores = new Map<string, ChatStore>();
let activeUser = "";
export function sharedChatStore(userId: string) {
  if (typeof window === "undefined") return createChatStore(userId);
  if (activeUser && activeUser !== userId) {
    for (const store of stores.values()) store.dispose();
    stores.clear();
  }
  activeUser = userId;
  let store = stores.get(userId);
  if (!store) {
    store = createChatStore(userId);
    stores.set(userId, store);
  }
  return store;
}
export function useInternalChat(userId: string, active: boolean) {
  const store = useMemo(() => sharedChatStore(userId), [userId]);
  const state = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );
  useEffect(() => store.connect(active), [store, active]);
  return { store, state };
}
export function currentChatConversation(
  conversations: ChatConversation[] | undefined,
  selected: string,
) {
  return conversations?.find((c) =>
    selected === "common" ? c.kind === "COMMON" : c.id === selected,
  );
}

