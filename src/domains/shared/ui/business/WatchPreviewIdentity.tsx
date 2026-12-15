"use client";
import Link from "next/link";
import { ImageIcon } from "lucide-react";
import type { BusinessEntityPreview } from "@/domains/shared/business/business-entity.types";
import { watchPreviewFacts, watchPreviewStatus } from "@/domains/shared/business/watch-preview-labels";
import s from "./WatchQuickPreview.module.css";
import { WATCH_QUICK_PREVIEW_STYLE } from "./WatchQuickPreview";
import { AdminButton, ADMIN_DOMAIN_TONE } from "@/domains/shared/ui/admin-design-contract";
export function WatchPreviewIdentity({ preview, onZoom }: { preview: BusinessEntityPreview; onZoom: () => void }) {
  const facts = watchPreviewFacts(preview.facts, preview.status).filter(fact => fact.value && fact.value !== "—");
  return <section aria-label="Thông tin đồng hồ" className={s.identity} style={WATCH_QUICK_PREVIEW_STYLE}>
    <div className={s.identityMain}>
      <AdminButton variant="contextual" type="button" aria-label="Phóng lớn ảnh" disabled={!preview.imageUrl} onClick={onZoom} className={s.photo}>
        <ImageIcon size={20} aria-hidden="true" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {preview.imageUrl && <img src={preview.imageUrl} alt={preview.title} onError={event => {event.currentTarget.hidden = true;}} className="absolute inset-0 h-full w-full object-cover" />}
      </AdminButton>
      <div className={s.identityText}><p className={s.eyebrow}>Đồng hồ</p>
        <h3 className={s.title}>{preview.title}</h3>
        <div className={s.meta}>
          {preview.status && <span className={`inline-flex min-h-6 items-center rounded-md px-2 py-1 text-xs font-semibold ${preview.status === "SOLD" ? ADMIN_DOMAIN_TONE.SALES.soft : preview.status === "HOLD" ? ADMIN_DOMAIN_TONE.ORDER.soft : "bg-slate-100 text-slate-700"}`}>{watchPreviewStatus(preview.status)}</span>}
          {preview.subtitle && <span className={s.reference}>{preview.subtitle}</span>}
        </div>
      </div>
    </div>
    {facts.length > 0 && <dl className={s.facts}>{facts.map(fact => <div key={fact.label} className="flex min-w-0 items-baseline gap-2"><dt >{fact.label}</dt><dd className="break-words text-sm text-slate-700">{fact.href ? <Link href={fact.href} className="text-blue-700 hover:underline">{fact.value ?? "—"}</Link> : fact.value ?? "—"}</dd></div>)}</dl>}
  </section>;
}
