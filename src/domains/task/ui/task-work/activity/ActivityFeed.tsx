"use client";

import { useState } from "react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { AdminUserAvatar } from "@/domains/shared/ui/admin-design-contract/AdminUserAvatar";
import type { TaskItemActivityViewModel } from "@/domains/task/server/activity";

function HistoryBody({ body }: { body: string | null }) {
  const [expanded, setExpanded] = useState(false);
  if (!body) return null;
  const long = body.length > 220 || body.includes("\n");
  return <div className="mt-3 text-sm leading-6 text-slate-700">
    <div className={`whitespace-pre-wrap ${long && !expanded ? "max-h-16 overflow-hidden" : ""}`}>{body}</div>
    {long && <AdminButton variant="quiet" density="compact" onClick={() => setExpanded(value => !value)}>{expanded ? "Thu gọn" : "Xem thêm"}</AdminButton>}
  </div>;
}

function historyTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(date);
}

/** Business history is read-only. Conversation lives in Trao đổi. */
export function ActivityViewModelFeed({ items }: { items: TaskItemActivityViewModel[] }) {
  const history = items.filter(item => item.sourceType !== "DISCUSSION");
  if (!history.length) return <p className="py-3 text-xs text-slate-500">Chưa có lịch sử thao tác.</p>;
  return <div className="space-y-3">{history.map(item => <article key={item.id} className="min-w-0 rounded-2xl border border-slate-200 bg-white px-4 py-3">
    <div className="flex min-w-0 gap-3">
      <AdminUserAvatar user={{ name: item.actorLabel, avatarUrl: item.actorAvatarUrl }} />
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-semibold text-slate-950">{item.title}</h3>
        <p className="mt-1 text-xs text-slate-500">{item.actorLabel || "Hệ thống"} · {historyTime(item.occurredAt)}</p>
      </div>
    </div>
    <HistoryBody body={item.body} />
    {item.feedback && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{item.feedback.message}</p>}
  </article>)}</div>;
}
