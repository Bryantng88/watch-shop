"use client";
import {MobileBusinessPage,MobileBusinessHeader,MobileBusinessToolbar,MobileBusinessShortcut} from "@/domains/shared/ui/navigation/MobileBusinessWorkspace";
import {MobileChatReturn} from "@/domains/shared/ui/navigation/MobileBusinessNavigation";
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, X, ChevronRight } from "lucide-react";
import { AdminButton, AdminListFooter } from "@/domains/shared/ui/admin-design-contract";
import { AdminListThumbnail } from "@/domains/shared/ui/admin-design-contract/AdminListThumbnail";
import { WatchQuickPreviewTrigger } from "@/domains/shared/ui/work-object/WatchQuickPreviewTrigger";
import WatchSaleStatusBadge from "../signals/WatchSaleStatusBadge";
import styles from "./BenWatchLookup.module.css";
import { benWatchHref, type BenWatchList, type BenWatchSearch } from "../../shared/ben-watch-lookup";

export default function BenWatchLookup({ data }: { data: BenWatchList }) {
  const router = useRouter();
  const [q, setQ] = useState(data.q);
  const [pending, startTransition] = useTransition();
  const href = benWatchHref(data);
  useEffect(() => setQ(data.q), [data.q]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try { window.scrollTo(0, Number(sessionStorage.getItem("ben-watch-scroll:" + href)) || 0); } catch { /* Storage is optional. */ }
    });
    return () => cancelAnimationFrame(frame);
  }, [href]);
  function remember() {
    try { sessionStorage.setItem("ben-watch-scroll:" + href, String(window.scrollY)); } catch { /* Storage is optional. */ }
  }
  function navigate(patch: Partial<BenWatchSearch>) {
    remember();
    startTransition(() => router.push(benWatchHref({ ...data, q: q.trim().slice(0, 120), page: 1, ...patch })));
  }
  return <MobileBusinessPage activeFilters={!!data.q || data.segment!=="ALL" || data.status!=="ALL"} className="mx-auto max-w-3xl space-y-3 p-4 pb-24 sm:p-6">
    <MobileChatReturn/>
    <MobileBusinessHeader title="Đồng hồ" summary={<><MobileBusinessShortcut active={data.status==="UNSOLD"} disabled={pending} onClick={()=>navigate({status:"UNSOLD"})}>Chưa bán</MobileBusinessShortcut><MobileBusinessShortcut active={data.status==="SOLD"} disabled={pending} onClick={()=>navigate({status:"SOLD"})}>Đã bán</MobileBusinessShortcut><span>{data.total.toLocaleString("vi-VN")} đồng hồ</span></>} description="Tra cứu tên, SKU hoặc mã phiếu nhập." />
    <MobileBusinessToolbar>
      <form role="search" aria-label="Tra cứu đồng hồ" onSubmit={event => { event.preventDefault(); event.currentTarget.querySelector<HTMLInputElement>('input')?.blur(); navigate({}); }} className="flex min-w-0 items-center gap-1">
        <input type="search" enterKeyHint="search" value={q} maxLength={120} aria-label="Tìm tên, SKU hoặc mã phiếu nhập" placeholder="Tên, SKU, mã phiếu nhập…" onChange={event => setQ(event.target.value)} className="min-h-11 min-w-0 flex-1 bg-transparent px-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-200" />
        {q && <AdminButton iconOnly variant="quiet" type="button" aria-label="Xóa tìm kiếm" disabled={pending} onClick={() => { setQ(""); navigate({ q: "" }); }}><X size={18} /></AdminButton>}
        <AdminButton iconOnly variant="quiet" type="submit" aria-label="Tìm đồng hồ" disabled={pending}><Search size={18} /></AdminButton>
      </form>
      <div className="flex flex-wrap gap-2">
        <select aria-label="Nhóm đồng hồ" value={data.segment} disabled={pending} onChange={event => navigate({ segment: event.target.value as BenWatchSearch["segment"] })} className="min-h-11 min-w-0 rounded-md border border-slate-200 bg-white px-2 text-sm">
          <option value="ALL">Nam / Nữ / Unisex</option><option value="MEN">Nam</option><option value="WOMEN">Nữ</option><option value="UNISEX">Unisex</option>
        </select>
        <select aria-label="Tình trạng bán" value={data.status} disabled={pending} onChange={event => navigate({ status: event.target.value as BenWatchSearch["status"] })} className="min-h-11 min-w-0 rounded-md border border-slate-200 bg-white px-2 text-sm">
          <option value="ALL">Mọi tình trạng</option><option value="UNSOLD">Chưa bán</option><option value="READY">Sẵn sàng bán</option><option value="HOLD">Giữ hàng</option><option value="SOLD">Đã bán</option>
        </select>
      </div>
    </MobileBusinessToolbar>
    {pending && <p role="status" className="text-xs text-slate-500">Đang tải đồng hồ…</p>}
    <div aria-busy={pending} className={pending ? "opacity-60" : undefined}>
      {!data.items.length && <p className="py-8 text-sm text-slate-500">{data.q ? "Không tìm thấy đồng hồ phù hợp. Thử tên, SKU hoặc mã nhập khác." : "Chưa có đồng hồ ở bộ lọc này."}</p>}
      <ul data-admin-rows className="divide-y divide-slate-100">
        {data.items.map(watch => {
          const detailHref = `/admin/watches/${encodeURIComponent(watch.productId)}?returnTo=${encodeURIComponent(href)}`;
          const label = <><AdminListThumbnail src={watch.imageUrl} label={watch.title} /><span className="min-w-0 flex-1"><span title={watch.title} className={`line-clamp-2 block text-sm font-semibold leading-5 text-slate-900 ${styles.watchTitle}`}>{watch.title}</span><span className="mt-1 block break-all text-xs text-slate-500">{watch.sku}</span><span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600"><span className={styles.statusBadge}><WatchSaleStatusBadge status={watch.statusCode} label={watch.status} preserveLabel/></span><span className={styles.statusText}>{watch.status}</span><span className="font-medium tabular-nums">{watch.salePrice == null ? "Chưa có giá" : `${watch.salePrice.toLocaleString("vi-VN")} ₫`}</span></span></span><ChevronRight size={16} className="shrink-0 text-slate-400" aria-hidden="true" /></>;
          return <li key={watch.productId} onClickCapture={remember}>
            {data.canQuickPreview ? <WatchQuickPreviewTrigger watch={{ productId: watch.productId, label: watch.title, imageUrl: watch.imageUrl }} className="flex w-full items-center gap-3 py-3 text-left">{label}</WatchQuickPreviewTrigger>
              : <Link href={detailHref} className="flex min-h-11 items-center gap-3 py-3">{label}</Link>}
          </li>;
        })}
      </ul>
    </div>
    <AdminListFooter total={data.total} unit="đồng hồ" page={data.page} totalPages={data.totalPages} pending={pending}
      onPrevious={() => navigate({ page: data.page - 1 })} onNext={() => navigate({ page: data.page + 1 })} />
  </MobileBusinessPage>;
}
