"use client";
import {AdminWorkspaceHeader,AdminWorkspaceHeading} from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceHeading";
import {NotificationPreferencesDialog} from "./NotificationPreferencesDialog";
import {Settings2} from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronRight,
  Bell,
  Check,
  ChevronDown,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { AdminTooltip } from "@/domains/shared/ui/admin-design-contract/AdminTooltip";
import {
  AdminPanel,
  ADMIN_PANEL,
} from "@/domains/shared/ui/admin-design-contract/AdminPanel";
import { AdminAvatarImage } from "@/domains/shared/ui/admin-design-contract/AdminAvatarImage";
import { SystemIdentityIcon, type SystemIdentityIconId } from "@/domains/shared/ui/icons/SystemIdentityIcon";
import {
  readUiResponse,
  uiFeedbackMessage,
} from "@/domains/shared/feedback/read-ui-response";
import {
  chatClock,
  chatDate,
  chatDay,
  chatFullTime,
} from "@/domains/internal-chat/shared/chat-presentation";
import { INBOX_CHANGED, parseInboxPage, type InboxPage } from "../shared/inbox";
import { NOTIFICATION_CATEGORIES } from "../shared/conversation";
import { writeRead } from "./inbox-client";
import {NOTIFICATION_REFRESH_MS,subscribeNotificationPush} from "./push-refresh";
import styles from "./NotificationConversation.module.css";
const icons: Record<string, SystemIdentityIconId> = {
  "Công việc": "work",
  "Kỹ thuật": "technical",
  Media: "media",
  "Đơn hàng": "order",
  "Kho hàng": "acquisition",
  "Thanh toán": "payment",
  "Hệ thống": "system",
};
const button = {
  variant: "contextual" as const,
  iconOnly: true,
  type: "button" as const,
};
export function NotificationConversation({
  userId,
  active,
  onBack,
  onRefreshSummary,
  summary,
}: {
  userId: string;
  active: boolean;
  onBack?: () => void;
  onRefreshSummary: () => Promise<void>;
  summary?: InboxPage | null;
}) {
  const [preferencesOpen,setPreferencesOpen]=useState(false);
  const previewId = useId();
  const pointerFocus = useRef(false);
  const [preview, setPreview] = useState<{id:string;anchor:HTMLElement}|null>(null);
  const previewTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const keepPreview = useCallback(() => { clearTimeout(closeTimer.current); }, []);
  const closePreview = useCallback(() => {
    clearTimeout(previewTimer.current);
    clearTimeout(closeTimer.current);
    setPreview(null);
  }, []);
  const leavePreview = useCallback(() => {
    clearTimeout(previewTimer.current);
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setPreview(null), 150);
  }, []);
  const showPreview = (id:string, anchor:HTMLElement, immediate=false) => {
    clearTimeout(previewTimer.current);
    clearTimeout(closeTimer.current);
    if (immediate) setPreview({id,anchor});
    else previewTimer.current = setTimeout(() => setPreview({id,anchor}), 250);
  };
  useEffect(() => () => { clearTimeout(previewTimer.current); clearTimeout(closeTimer.current); }, []);
  useEffect(() => {
    const keyboard = (event:KeyboardEvent) => { if(event.key === "Tab") pointerFocus.current = false; };
    document.addEventListener("keydown", keyboard, true);
    return () => document.removeEventListener("keydown", keyboard, true);
  }, []);

  useEffect(() => {
    if (!preview) return;
    const dismiss = (event:KeyboardEvent) => { if(event.key === "Escape") closePreview(); };
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [preview,closePreview]);

  const [page, setPage] = useState<InboxPage | null>(null),
    [loading, setLoading] = useState(false),
    [loadingMore, setLoadingMore] = useState(false),
    [error, setError] = useState("");
  const [category, setCategory] = useState("all"),
    [view, setView] = useState("all"),
    [query, setQuery] = useState(""),
    [search, setSearch] = useState(false),
    [filters, setFilters] = useState(false);
  const historyView=useRef(false);historyView.current=view==="archived";
  const root = useRef<HTMLDivElement>(null),
    mounted = useRef(true),
    activeRef = useRef(active),
    bottom = useRef(true),
    controller = useRef<AbortController | null>(null),
    generation = useRef(0),
    initial = useRef(true);
  const ownerValid = useRef(true);
  const requestPending = useRef(false);
  const current = useRef(page);
  current.current = page;
  activeRef.current = active;
  const writing = useRef(new Set<string>()),
    failed = useRef(new Set<string>()),
    writeQueue = useRef(Promise.resolve());
  const params = useMemo(() => {
    const p = new URLSearchParams({
      channel: "system",
      order: "created",
      take: "20",
      view:view==="archived"?"all":view,
      archive:view==="archived"?"1":"0",
    });
    if (category === "system") p.set("kind", "system");
    else if (category !== "all") p.set("group", category);
    if (query.trim()) p.set("q", query.trim());
    return p.toString();
  }, [category, view, query]);
  useEffect(() => { closePreview(); }, [params,active,filters,preferencesOpen,closePreview]);
  const load = useCallback(
    async (append = false, background = false) => {
      if (!activeRef.current) return;
      if (background && requestPending.current) return;
      requestPending.current = true;
      controller.current?.abort();
      const c = new AbortController();
      controller.current = c;
      const version = ++generation.current;
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError("");
      const before = root.current,
        oldHeight = before?.scrollHeight || 0,
        oldTop = before?.scrollTop || 0,
        pin = initial.current || bottom.current;
      try {
        const cursor = append ? current.current?.nextCursor : null;
        const value = await readUiResponse(
          await fetch(
            `/api/admin/notifications?${params}${cursor ? "&cursor=" + encodeURIComponent(cursor) : ""}`,
            { cache: "no-store", credentials: "same-origin", signal: c.signal },
          ),
          "Chưa tải được thông báo.",
        );
        if (value.userId !== userId) {
          ownerValid.current = false;
          setPage(null);
          throw new Error(
            "Phiên đăng nhập đã thay đổi. Vui lòng tải lại trang.",
          );
        }
        ownerValid.current = true;
        const next = parseInboxPage(value);
        if (
          !mounted.current ||
          c.signal.aborted ||
          version !== generation.current
        )
          return;
        setPage((previous) =>
          append && previous
            ? {
                ...next,
                items: [
                  ...new Map(
                    [...previous.items, ...next.items].map((item) => [
                      item.id,
                      item,
                    ]),
                  ).values(),
                ],
              }
            : next,
        );
        initial.current = false;
        requestAnimationFrame(() => {
          const node = root.current;
          if (!node) return;
          if (append) node.scrollTop = oldTop + node.scrollHeight - oldHeight;
          else if (pin) node.scrollTop = node.scrollHeight;
        });
        void onRefreshSummary();
      } catch (cause) {
        if (!c.signal.aborted && mounted.current)
          setError(uiFeedbackMessage(cause, "Chưa tải được thông báo."));
      } finally {
        if (version === generation.current) requestPending.current = false;
        if (mounted.current && version === generation.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [params, userId, onRefreshSummary],
  );
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
  }, []);
  useEffect(() => {
    setPage(null);
    initial.current = true;
    bottom.current = true;
    const timer = setTimeout(() => void load(), query ? 250 : 0);
    return () => {
      clearTimeout(timer);
      controller.current?.abort();
    };
  }, [load, query]);
  useEffect(() => {
    if (!active) return;
    const refresh = () => {
      if (document.visibilityState === "visible" && bottom.current) void load(false, true);
    };
    const applyChange = (
      d:
        | { userId?: string; id?: string; isRead?: boolean; all?: boolean }
        | undefined,
    ) => {
      if (d?.userId !== userId) return;
      if (d.all === true)
        setPage((previous) =>
          previous
            ? {
                ...previous,
                items: previous.items.map((item) => ({
                  ...item,
                  isRead: true,
                })),
              }
            : previous,
        );
      else if (typeof d.id === "string" && typeof d.isRead === "boolean")
        setPage((previous) =>
          previous
            ? {
                ...previous,
                items: previous.items.map((item) =>
                  item.id === d.id ? { ...item, isRead: d.isRead! } : item,
                ),
              }
            : previous,
        );
      else refresh();
    };
    const changed = (event: Event) =>
      applyChange((event as CustomEvent).detail);
    const storage = (event: StorageEvent) => {
      if (event.key === INBOX_CHANGED && event.newValue) {
        try {
          applyChange(JSON.parse(event.newValue));
        } catch {
          /* Ignore malformed cross-tab events. */
        }
      }
    };
    const timer = setInterval(refresh, NOTIFICATION_REFRESH_MS);
    const unsubscribePush = subscribeNotificationPush(refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener(INBOX_CHANGED, changed);
    window.addEventListener("storage", storage);
    return () => {
      clearInterval(timer);
      unsubscribePush();
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener(INBOX_CHANGED, changed);
      window.removeEventListener("storage", storage);
    };
  }, [active, load, userId]);
  const readable = useCallback((id: string) => {
    if (
      historyView.current ||
      !ownerValid.current ||
      !activeRef.current ||
      document.visibilityState !== "visible" ||
      !document.hasFocus() ||
      document.querySelector("dialog[open]")
    )
      return false;
    const node = Array.from(
      root.current?.querySelectorAll<HTMLElement>("[data-notification-id]") ||
        [],
    ).find((n) => n.dataset.notificationId === id);
    if (!node || !node.getClientRects().length || !root.current) return false;
    const box = node.getBoundingClientRect(),
      clip = root.current.getBoundingClientRect(),
      visible = Math.max(
        0,
        Math.min(box.bottom, clip.bottom, window.innerHeight) -
          Math.max(box.top, clip.top, 0),
      );
    return box.height > 0 && visible > 0;
  }, []);
  const markRead = useCallback(
    (id: string, manual = false) => {
      const item = current.current?.items.find((row) => row.id === id);
      if (
        !item ||
        item.isRead ||
        writing.current.has(id) ||
        (!manual && failed.current.has(id))
      )
        return;
      writing.current.add(id);
      if (manual) failed.current.delete(id);
      writeQueue.current = writeQueue.current
        .catch(() => {})
        .then(async () => {
          if (
            !mounted.current ||
            !ownerValid.current ||
            !activeRef.current ||
            (!manual && !readable(id))
          )
            return;
          try {
            await writeRead(id, true);
            if (mounted.current) {
              setPage((previous) =>
                previous
                  ? {
                      ...previous,
                      items: previous.items.map((row) =>
                        row.id === id ? { ...row, isRead: true } : row,
                      ),
                    }
                  : previous,
              );
              void onRefreshSummary();
            }
          } catch (cause) {
            failed.current.add(id);
            if (mounted.current)
              setError(
                uiFeedbackMessage(cause, "Chưa lưu được trạng thái đọc."),
              );
          }
        })
        .finally(() => writing.current.delete(id));
    },
    [onRefreshSummary, readable],
  );
  const items = useMemo(
    () =>
      [...(page?.items || [])]
        .filter((item) =>
          view === "unread"
            ? !item.isRead || preview?.id === item.id
            : view === "read"
              ? item.isRead
              : true,
        )
        .sort(
          (a, b) =>
            Date.parse(a.createdAt) - Date.parse(b.createdAt) ||
            a.id.localeCompare(b.id),
        ),
    [page?.items, view, preview?.id],
  );
  const previewItem = preview ? page?.items.find(item=>item.id===preview.id) : null;
  const label =
      NOTIFICATION_CATEGORIES.find((item) => item.value === category)?.label ||
      "Tất cả",
    unread = summary?.unreadCount ?? page?.unreadCount;
  return (
    <section className={styles.root} aria-label="Hội thoại Thông báo">
      {preferencesOpen&&<NotificationPreferencesDialog userId={userId} onClose={()=>setPreferencesOpen(false)} onChanged={()=>{void onRefreshSummary();}}/>}
      <AdminWorkspaceHeader className={styles.header}>
        {onBack && (
          <AdminButton
            {...button}
            aria-label="Về danh sách hội thoại"
            onClick={onBack}
          >
            <ArrowLeft />
          </AdminButton>
        )}
        <div className={styles.identity}>
          <AdminWorkspaceHeading iconId="notification" description={view==="archived"?"Lịch sử đã lưu trữ · không tính badge":unread===undefined?"Từ hệ thống":unread?`${unread} chưa đọc`:"Đã đọc tất cả"}>Thông báo</AdminWorkspaceHeading>
        </div>
        <AdminButton {...button} aria-label="Tùy chọn nhận thông báo" onClick={()=>setPreferencesOpen(true)}><Settings2/></AdminButton>
        <AdminButton
          {...button}
          aria-label="Tìm thông báo"
          aria-expanded={search}
          onClick={() => setSearch((value) => !value)}
        >
          <Search />
        </AdminButton>
        <AdminButton
          {...button}
          aria-label="Lọc thông báo"
          aria-expanded={filters}
          onClick={() => setFilters(true)}
        >
          <SlidersHorizontal />
        </AdminButton>
      </AdminWorkspaceHeader>
      <div className={styles.tools}>
        <AdminButton
          variant="contextual"
          type="button"
          onClick={() => setFilters(true)}
        >
          {label}
          {view === "unread"
            ? " · Chưa đọc"
            : view === "read"
              ? " · Đã đọc"
              : ""}
          <ChevronDown size={14} />
        </AdminButton>
        <AdminButton
          {...button}
          aria-label="Tải lại thông báo"
          disabled={loading}
          onClick={() => void load()}
        >
          <RefreshCw size={16} />
        </AdminButton>
      </div>
      {search && (
        <label className={styles.search}>
          <Search size={16} />
          <input
            autoFocus
            value={query}
            maxLength={200}
            placeholder="Tìm trong thông báo…"
            aria-label="Tìm trong thông báo"
            onChange={(event) => setQuery(event.target.value)}
          />
          <AdminButton
            {...button}
            aria-label="Đóng tìm kiếm"
            onClick={() => {
              setQuery("");
              setSearch(false);
            }}
          >
            <X size={16} />
          </AdminButton>
        </label>
      )}
      {error && (
        <div role="alert" className={styles.error}>
          {error}
          <AdminButton
            variant="quiet"
            density="compact"
            onClick={() => {
              setError("");
              if (failed.current.size) {
                for (const id of [...failed.current]) markRead(id, true);
              } else void load();
            }}
          >
            Thử lại
          </AdminButton>
        </div>
      )}
      <div
        ref={root}
        className={styles.messages}
        aria-label="Danh sách thông báo"
        aria-busy={loading}
        onScroll={(event) => {
          const n = event.currentTarget;
          bottom.current = n.scrollHeight - n.scrollTop - n.clientHeight < 40;
        }}
      >
        {loading && !page && (
          <p role="status" className={styles.empty}>
            Đang tải thông báo…
          </p>
        )}
        {page?.nextCursor && (
          <AdminButton
            variant="contextual"
            className={styles.older}
            disabled={loadingMore}
            onClick={() => void load(true)}
          >
            {loadingMore ? "Đang tải…" : "Thông báo trước đó"}
          </AdminButton>
        )}
        {!loading && page && !items.length && (
          <div className={styles.empty}>
            <Bell size={28} />
            <b>Chưa có thông báo</b>
            <span>
              {category !== "all" || view !== "all" || query
                ? "Thử đổi bộ lọc hoặc từ khóa."
                : "Các cập nhật nghiệp vụ sẽ xuất hiện ở đây."}
            </span>
          </div>
        )}
        {items.map((item, index) => {
          const iconId = item.kindLabel === "Hệ thống" ? "system" : icons[item.group] || "notification";
          return (
            <div key={item.id} className={styles.entry}>
              {(index === 0 ||
                chatDay(items[index - 1].createdAt) !==
                  chatDay(item.createdAt)) && (
                <div className={styles.day}>{chatDate(item.createdAt)}</div>
              )}
              <article
                data-notification-id={item.id}
                data-unread={!item.isRead || undefined}
                className={styles.card}
                onPointerEnter={event=>{if(event.pointerType === "mouse") showPreview(item.id,event.currentTarget);}}
                onPointerLeave={leavePreview}
                onPointerDown={()=>{pointerFocus.current=true;}}
                onFocus={event=>{if(!pointerFocus.current && (event.target as HTMLElement).matches("a:focus-visible")) showPreview(item.id,event.currentTarget,true);}}
                onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget)) leavePreview();}}
              >
                <div className={styles.cardTop}>
                  {item.imageUrl ? (
                    <span className={styles.photo}>
                      <AdminAvatarImage
                        src={item.imageUrl}
                        alt={`Ảnh ${item.title}`}
                        fallback={<SystemIdentityIcon iconId={iconId} variant="line" size={20} />}
                      />
                    </span>
                  ) : (
                    <span className={styles.kindIcon}>
                      <SystemIdentityIcon iconId={iconId} variant="line" size={20} />
                    </span>
                  )}
                  <div className={styles.line}>
                    <h3>{item.destination ? <Link className={styles.open} aria-describedby={preview?.id===item.id?previewId:undefined} href={item.destination} onClick={()=>{if(!item.isRead)void writeRead(item.id,true).catch(()=>{});}}>{item.message.trim() || item.title}</Link> : item.message.trim() || item.title}</h3>
                    <p>{item.message.trim() ? item.title : ""}{!item.destination && <span className={styles.unavailable}> · {item.unavailableReason || "Không có liên kết chi tiết."}</span>}</p>
                  </div>
                  {!item.isRead&&<AdminButton {...button} className={styles.readAction} aria-label={`Đánh dấu đã đọc: ${item.title}`} title="Đánh dấu đã đọc" onClick={()=>markRead(item.id,true)}>
                    <i className={styles.dot} aria-hidden="true"/>
                    <Check size={16} className={styles.readCheck} aria-hidden="true"/>
                  </AdminButton>}
                </div>
                <footer title={`${item.group} · ${item.actor || "Hệ thống"} · ${chatFullTime(item.createdAt)}`}>
                  <time dateTime={item.createdAt}>{chatClock(item.createdAt)}</time>
                  {!item.unavailableReason && ["HIGH", "URGENT"].includes(item.priority) && <span className={styles.attention} role="img" aria-label="Cần xử lý" title="Cần xử lý"/>}
                  {item.destination && <span className={styles.openHint} aria-hidden="true"><ChevronRight size={16}/></span>}
                </footer>
              </article>
            </div>
          );
        })}
      </div>
      {preview && previewItem && active && !filters && !preferencesOpen && <AdminTooltip key={preview.id} id={previewId} anchor={preview.anchor} scrollable onPointerEnter={keepPreview} onPointerLeave={leavePreview} onShown={()=>markRead(previewItem.id)}>
        <div className={styles.fullPreview}>
          <strong>{previewItem.title}</strong>
          <p>{previewItem.message}</p>
          {previewItem.unavailableReason && <p>{previewItem.unavailableReason}</p>}
          <small>{previewItem.group} · {previewItem.actor || "Hệ thống"} · {chatFullTime(previewItem.createdAt)}</small>
        </div>
      </AdminTooltip>}
      <div className={styles.systemNote}>
        <Bell size={13} />
        Thông báo tự động · Nội dung theo quyền của bạn
      </div>
      {filters && (
        <AdminPanel
          title="Lọc thông báo"
          closeLabel="Đóng bộ lọc"
          onClose={() => setFilters(false)}
          dismissOnBackdrop
        >
          <div className={ADMIN_PANEL.form}>
            <label className={ADMIN_PANEL.field}>
              Nghiệp vụ
              <select
                aria-label="Nghiệp vụ"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              >
                {NOTIFICATION_CATEGORIES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className={ADMIN_PANEL.field}>
              Trạng thái
              <select
                aria-label="Trạng thái"
                value={view}
                onChange={(event) => setView(event.target.value)}
              >
                <option value="all">Tất cả</option>
                <option value="unread">Chưa đọc</option>
                <option value="read">Đã đọc</option>
                <option value="archived">Đã lưu trữ</option>
              </select>
            </label>
            <div className={ADMIN_PANEL.actions}>
              <AdminButton
                variant="secondary"
                onClick={() => {
                  setCategory("all");
                  setView("all");
                  setQuery("");
                }}
              >
                Xóa bộ lọc
              </AdminButton>
              <AdminButton variant="primary" onClick={() => setFilters(false)}>
                Xong
              </AdminButton>
            </div>
          </div>
        </AdminPanel>
      )}
    </section>
  );
}
