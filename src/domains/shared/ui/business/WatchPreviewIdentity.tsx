"use client";
import Link from "next/link";
import { ImageIcon } from "lucide-react";
import type { BusinessEntityPreview } from "@/domains/shared/business/business-entity.types";
import { watchPreviewFacts, watchPreviewStatus } from "@/domains/shared/business/watch-preview-labels";
import { AdminButton, ADMIN_DOMAIN_TONE, ADMIN_UI } from "@/domains/shared/ui/admin-design-contract";
export function WatchPreviewIdentity({ preview, onZoom }: { preview: BusinessEntityPreview; onZoom: () => void }) {
  const facts = watchPreviewFacts(preview.facts, preview.status);
  return <section aria-label="Thông tin đồng hồ" className="space-y-3 border-b border-slate-100 pb-4">
    <div className="flex items-start gap-3">
      <AdminButton variant="contextual" type="button" aria-label="Phóng lớn ảnh" disabled={!preview.imageUrl} onClick={onZoom} className="relative grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-50 text-slate-400">
        <ImageIcon size={20} aria-hidden="true" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {preview.imageUrl && <img src={preview.imageUrl} alt={preview.title} onError={event => {event.currentTarget.hidden = true;}} className="absolute inset-0 h-full w-full object-cover" />}
      </AdminButton>
      <div className="min-w-0 flex-1">
        <h3 className="break-words text-base font-semibold leading-6 text-slate-950">{preview.title}</h3>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          {preview.status && <span className={`inline-flex min-h-6 items-center rounded-md px-2 py-1 text-xs font-semibold ${preview.status === "SOLD" ? ADMIN_DOMAIN_TONE.SALES.soft : preview.status === "HOLD" ? ADMIN_DOMAIN_TONE.ORDER.soft : "bg-slate-100 text-slate-700"}`}>{watchPreviewStatus(preview.status)}</span>}
          {preview.subtitle && <span className="break-all text-xs text-slate-500">{preview.subtitle}</span>}
        </div>
      </div>
    </div>
    {facts.length > 0 && <dl className="flex flex-wrap gap-x-6 gap-y-2">{facts.map(fact => <div key={fact.label} className="flex min-w-0 items-baseline gap-2"><dt className={ADMIN_UI.metadata}>{fact.label}</dt><dd className="break-words text-sm text-slate-700">{fact.href ? <Link href={fact.href} className="text-blue-700 hover:underline">{fact.value ?? "—"}</Link> : fact.value ?? "—"}</dd></div>)}</dl>}
  </section>;
}
