"use client";
import styles from "./WatchQuickPreview.module.css";
import { WATCH_QUICK_PREVIEW_STYLE } from "./WatchQuickPreview";
import { useState } from "react";
import { MediaProcessingIcon, InlineImageIcon } from "@/domains/shared/ui/icons/MediaIcons";
import { AdminButton, ADMIN_UI, AdminViewTabs } from "@/domains/shared/ui/admin-design-contract";
import { AdminLinkAction } from "@/domains/shared/ui/admin-design-contract/AdminLinkAction";
import type { WatchPreviewMediaReview } from "@/domains/shared/business/business-entity.types";
import { WatchPreviewGallery } from "./WatchPreviewGallery";
import WatchMediaDailyWorkButton from "@/domains/watch/ui/edit/WatchMediaDailyWorkButton";
export function WatchMediaReview({title,media,onSelect,onProcessMedia,onSelectInline}:{watchId:string;title:string;media:WatchPreviewMediaReview;onSelect:()=>void;onProcessMedia?:()=>void;onSelectInline?:()=>void}) {
  const [tab,setTab]=useState<"POOL"|"SELECTED">(media.unselectedCount?"POOL":"SELECTED");
  const images=tab==="POOL"?media.pool:media.selected;
  const inlineAction=media.canSelect&&onSelectInline?<AdminButton variant="quiet" density="compact" type="button" onClick={onSelectInline}><InlineImageIcon className="h-4 w-4"/>{media.inlineImage?"Đổi ảnh INLINE":"Chọn ảnh INLINE"}</AdminButton>:null;
  if (!media.pool.length && !media.selected.length) return <section style={WATCH_QUICK_PREVIEW_STYLE} aria-label="Hình ảnh đồng hồ" className={styles.emptyMedia}>
    <div><p className="text-sm font-medium text-slate-700">{media.inlineImage?"Đã có ảnh INLINE":"Chưa có hình ảnh"}</p><p className={styles.description}>{media.inlineImage?"Có thể bổ sung gallery và cover khi cần.":inlineAction?"Chọn ảnh INLINE để có ảnh đại diện ngay.":"Chưa có ảnh gallery và cover."}</p></div>
    <div className="flex flex-wrap items-center gap-2">{inlineAction}{media.canSelect && (onProcessMedia ? <AdminButton variant="quiet" density="compact" onClick={onProcessMedia}><MediaProcessingIcon className="h-4 w-4"/>Xử lý ảnh</AdminButton> : <AdminLinkAction variant="quiet" density="compact" href={media.selectionHref} onNavigate={onSelect}><MediaProcessingIcon className="h-4 w-4"/>Xử lý ảnh</AdminLinkAction>)}</div>
    {media.canSchedule && media.productId && <div className="flex basis-full items-center gap-2 border-t border-slate-200 pt-2"><WatchMediaDailyWorkButton productId={media.productId} watchTitle={title} sku="" part="image"/><span className="text-xs text-slate-500">Lên lịch xử lý ảnh</span></div>}
  </section>;
  return <section aria-label="Đánh giá ảnh và công việc media" className="space-y-2.5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0 flex-1"><AdminViewTabs label="Nguồn ảnh" items={[{value:"POOL",label:"Thư viện",count:media.pool.length},{value:"SELECTED",label:"Đã chọn",count:media.selected.length}]} value={tab} onValueChange={setTab} /></div>
      <div className="flex flex-wrap items-center gap-2">{inlineAction}{media.canSelect && (onProcessMedia ? <AdminButton variant="quiet" type="button" onClick={onProcessMedia} className={`inline-flex items-center gap-1.5 ${ADMIN_UI.compactAction}`}><MediaProcessingIcon className="h-3.5 w-3.5" />Xử lý media</AdminButton> : <AdminLinkAction variant="quiet" href={media.selectionHref} onNavigate={onSelect} className={`inline-flex items-center gap-1.5 ${ADMIN_UI.compactAction}`}><MediaProcessingIcon className="h-3.5 w-3.5" />Xử lý media</AdminLinkAction>)}</div>
    </div>
    <p className="text-xs text-slate-500">{tab === "POOL" ? `${media.unselectedCount} ảnh chưa chọn · Dấu ✓ là ảnh đã vào gallery` : "Ảnh gallery và cover đang được chọn"}</p>
    <WatchPreviewGallery key={`${tab}:${images.map(image => image.id).join("|")}`} images={images} title={title} label={tab === "POOL" ? "Ảnh trong pool" : "Ảnh đã chọn"} showHeader={false} />

    {media.canSchedule && media.productId && <div className="border-t border-slate-100 pt-2"><WatchMediaDailyWorkButton productId={media.productId} watchTitle={title} sku="" part="image"/></div>}
  </section>;
}
