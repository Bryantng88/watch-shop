"use client";

import s from "./WatchQuickPreview.module.css";
import { WATCH_QUICK_PREVIEW_STYLE } from "./WatchQuickPreview";
import Link from "next/link";
import { useState } from "react";
import { ClipboardList, Plus } from "lucide-react";
import { createPersonalWorkAction } from "@/domains/personal-work/actions/personal-work.actions";
import type { BusinessEntityPreview } from "@/domains/shared/business/business-entity.types";
import { AdminButton, ADMIN_UI } from "@/domains/shared/ui/admin-design-contract";

function workTitle(value: string) {
  if (/^Service Operation\s*-\s*Processing$/i.test(value)) return "Xử lý kỹ thuật";
  return value.replace(/^Service Operation\s*-\s*/i, "Kỹ thuật · ");
}

/** Watch context is retained through the existing personal-work command boundary. */
export function WatchPreviewWork({ preview, onCreated }: {preview: BusinessEntityPreview; onCreated: () => void}) {
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [domain, setDomain] = useState<"TECHNICAL" | "SALES">("TECHNICAL");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const work = preview.watchWork;
  return <section aria-label="Công việc hiện tại" className={s.section} style={WATCH_QUICK_PREVIEW_STYLE}>
    <div className={s.sectionHead}>
      <h3 className={ADMIN_UI.sectionTitle}>Công việc hiện tại{work ? <span className="ml-2 text-xs font-normal text-slate-500">{work.items.length}</span> : null}</h3>
      {work?.canCreate && <AdminButton variant="quiet" density="compact" type="button" aria-expanded={creating} aria-controls="watch-preview-create-work" disabled={saving} onClick={() => {setCreating(value => !value); setSaved(false);}}><Plus size={16} aria-hidden="true"/>Tạo công việc</AdminButton>}
    </div>
    {work ? work.items.length ? <ul className={`${s.workList} max-h-64 overflow-y-auto`}>{work.items.map(item => <li key={item.id} className="flex items-start gap-2 py-2">
      <ClipboardList size={16} className="mt-0.5 shrink-0 text-slate-400" aria-hidden="true"/>
      <div className="min-w-0 flex-1"><p className={s.workTitle} title={item.title}>{item.href ? <Link href={item.href} className="hover:text-blue-700 hover:underline">{workTitle(item.title)}</Link> : workTitle(item.title)}</p><p className={s.workMeta}>{item.assignee || "Chưa có người nhận"} · {({TODO:"Chưa bắt đầu",IN_PROGRESS:"Đang xử lý"} as Record<string,string>)[item.status] || item.status}</p></div>
    </li>)}</ul> : <p className="text-xs text-slate-500">Không có công việc đang mở cho đồng hồ này.</p> : <p className="text-xs text-slate-500">Đang tải công việc…</p>}
    {creating && <form id="watch-preview-create-work" className="space-y-3" onSubmit={async event => {
      event.preventDefault(); if(saving || !title.trim()) return;
      setSaving(true); setError("");
      try {
        await createPersonalWorkAction({title:title.trim(), note:note.trim() || null, domain, targets:[{type:"WATCH",id:preview.id,label:preview.title,secondary:preview.subtitle || null,href:preview.href || "#"}]});
        setCreating(false); setTitle(""); setNote(""); setSaved(true); onCreated();
      } catch (failure) {setError(failure instanceof Error ? failure.message : "Không thể tạo công việc.");}
      finally {setSaving(false);}
    }}>
      <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
        <label className="min-w-0 text-xs text-slate-600">Việc cần làm<input autoFocus required maxLength={500} value={title} disabled={saving} onChange={event=>setTitle(event.target.value)} className={`${ADMIN_UI.input} mt-1 w-full px-3 py-2 text-sm`} placeholder="Nhập tên công việc"/></label>
        <label className="text-xs text-slate-600">Nhóm công việc<select aria-label="Nhóm công việc" value={domain} disabled={saving} onChange={event=>setDomain(event.target.value as typeof domain)} className={`${ADMIN_UI.input} mt-1 w-full px-3 py-2 text-sm`}><option value="TECHNICAL">Kỹ thuật</option><option value="SALES">Bán hàng</option></select></label>
      </div>
      <label className="block text-xs text-slate-600">Mô tả<textarea rows={2} maxLength={2000} value={note} disabled={saving} onChange={event=>setNote(event.target.value)} className={`${ADMIN_UI.input} mt-1 w-full p-3 text-sm`} placeholder="Yêu cầu hoặc kết quả cần đạt (tùy chọn)"/></label>
      <p className={ADMIN_UI.metadata}>Tự liên kết đồng hồ này. Bạn là người xử lý mặc định; có thể bổ sung lịch và chia sẻ trong Công việc.</p>
      {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
      <div className="flex justify-end gap-2"><AdminButton variant="quiet" type="button" disabled={saving} onClick={()=>setCreating(false)}>Đóng</AdminButton><AdminButton variant="primary" type="submit" disabled={saving || !title.trim()}>{saving ? "Đang tạo…" : "Tạo việc"}</AdminButton></div>
    </form>}
    {saved && <p role="status" className="text-xs text-emerald-700">Đã tạo công việc và liên kết đồng hồ.</p>}
  </section>;
}
