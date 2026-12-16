"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { AdminUserAvatar } from "@/domains/shared/ui/admin-design-contract/AdminUserAvatar";
import {
  listWorkCommentsAction,
  postWorkCommentAction,
} from "../actions/personal-work.actions";
type Page = Awaited<ReturnType<typeof listWorkCommentsAction>>;
export function WorkComments({
  taskItemId,
  readOnly,
}: {
  taskItemId: string;
  readOnly: boolean;
}) {
  const [page, setPage] = useState<Page | null>(null),
    [body, setBody] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const lock = useRef(false),
    request = useRef<string | null>(null),
    generation = useRef(0),
    expanded = useRef(false);
  const reload = useCallback(async () => {
    const version = ++generation.current;
    try {
      const result = await listWorkCommentsAction(taskItemId);
      if (version === generation.current) {
        setPage(result);
        setError("");
      }
    } catch (e) {
      if (version === generation.current)
        setError(e instanceof Error ? e.message : "Chưa tải được bình luận.");
    }
  }, [taskItemId]);
  useEffect(() => {
    void reload();
    const timer = setInterval(() => {
      if (
        document.visibilityState === "visible" &&
        document.hasFocus() &&
        !expanded.current
      )
        void reload();
    }, 20000);
    return () => {
      clearInterval(timer);
    };
  }, [reload]);
  async function send() {
    if (lock.current || !body.trim()) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      request.current ??= crypto.randomUUID();
      await postWorkCommentAction({
        taskItemId,
        body,
        requestId: request.current,
      });
      request.current = null;
      setBody("");
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa gửi được bình luận.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <section aria-label="Bình luận" className="space-y-3 pt-2">
      <h3 className="text-sm font-semibold text-slate-900">Bình luận</h3>
      {!readOnly && (
        <div className="space-y-2">
          <textarea
            aria-label="Viết bình luận"
            rows={2}
            maxLength={10000}
            value={body}
            disabled={busy}
            onChange={(e) => {
              setBody(e.target.value);
              request.current = null;
            }}
            placeholder="Trao đổi cùng những người tham gia công việc…"
            className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
          />
          <div className="flex justify-end">
            <AdminButton
              type="button"
              variant="secondary"
              density="compact"
              disabled={busy || !body.trim()}
              onClick={() => void send()}
            >
              {busy ? "Đang gửi…" : "Gửi bình luận"}
            </AdminButton>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-rose-700">
          {error}{" "}
          <AdminButton
            type="button"
            variant="quiet"
            density="compact"
            onClick={() => void reload()}
          >
            Thử lại
          </AdminButton>
        </p>
      )}
      {!page && !error && (
        <p role="status" className="text-xs text-slate-500">
          Đang tải bình luận…
        </p>
      )}
      {page?.items.length === 0 && (
        <p className="text-xs text-slate-500">Chưa có bình luận.</p>
      )}
      <div className="space-y-4">
        {page?.items.map((item) => (
          <article key={item.id} className="flex items-start gap-2">
            <AdminUserAvatar
              user={item.actor || { name: "Người dùng" }}
              size="xs"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs text-slate-500">
                <span className="font-medium text-slate-700">
                  {item.actor?.name || "Người dùng"}
                </span>{" "}
                ·{" "}
                {new Date(item.createdAt).toLocaleString("vi-VN", {
                  timeZone: "Asia/Ho_Chi_Minh",
                })}
              </p>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700">
                {item.body}
              </p>
            </div>
          </article>
        ))}
      </div>
      {page?.nextCursor && (
        <AdminButton
          type="button"
          variant="quiet"
          density="compact"
          disabled={busy}
          onClick={async () => {
            if (lock.current) return;
            lock.current = true;
            setBusy(true);
            try {
              expanded.current = true;
              const next = await listWorkCommentsAction(
                taskItemId,
                page.nextCursor!,
              );
              setPage((current) =>
                current
                  ? {
                      items: [
                        ...current.items,
                        ...next.items.filter(
                          (item) =>
                            !current.items.some((row) => row.id === item.id),
                        ),
                      ],
                      nextCursor: next.nextCursor,
                    }
                  : next,
              );
            } catch (e) {
              setError(
                e instanceof Error ? e.message : "Chưa tải được bình luận cũ.",
              );
            } finally {
              lock.current = false;
              setBusy(false);
            }
          }}
        >
          Bình luận cũ hơn
        </AdminButton>
      )}
    </section>
  );
}
