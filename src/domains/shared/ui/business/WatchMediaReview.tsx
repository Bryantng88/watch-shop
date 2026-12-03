"use client";
import { useState } from "react";
import { MediaProcessingIcon } from "@/domains/shared/ui/icons/MediaIcons";
import { AdminButton, ADMIN_UI, AdminViewTabs } from "@/domains/shared/ui/admin-design-contract";
import { AdminLinkAction } from "@/domains/shared/ui/admin-design-contract/AdminLinkAction";
import type { WatchPreviewMediaReview } from "@/domains/shared/business/business-entity.types";
import { WatchPreviewGallery } from "./WatchPreviewGallery";
import WatchMediaDailyWorkButton from "@/domains/watch/ui/edit/WatchMediaDailyWorkButton";
export function WatchMediaReview({title,media,onSelect,onProcessMedia}:{watchId:string;title:string;media:WatchPreviewMediaReview;onSelect:()=>void;onProcessMedia?:()=>void}) {
  const [tab,setTab]=useState<"POOL"|"SELECTED">(media.unselectedCount?"POOL":"SELECTED");
  const images=tab==="POOL"?media.pool:media.selected;
  return <section aria-label="Đánh giá ảnh và công việc media" className="space-y-2.5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0 flex-1"><AdminViewTabs label="Nguồn ảnh" items={[{value:"POOL",label:"Thư viện",count:media.pool.length},{value:"SELECTED",label:"Đã chọn",count:media.selected.length}]} value={tab} onValueChange={setTab} /></div>
      {media.canSelect && (onProcessMedia ? <AdminButton variant="quiet" type="button" onClick={onProcessMedia} className={`inline-flex items-center gap-1.5 ${ADMIN_UI.compactAction}`}><MediaProcessingIcon className="h-3.5 w-3.5" />Xử lý media</AdminButton> : <AdminLinkAction variant="quiet" href={media.selectionHref} onNavigate={onSelect} className={`inline-flex items-center gap-1.5 ${ADMIN_UI.compactAction}`}><MediaProcessingIcon className="h-3.5 w-3.5" />Xử lý media</AdminLinkAction>)}
    </div>
    <p className="text-xs text-slate-500">{tab === "POOL" ? `${media.unselectedCount} ảnh chưa chọn · Dấu ✓ là ảnh đã vào gallery` : "Ảnh gallery và cover đang được chọn"}</p>
    <WatchPreviewGallery key={`${tab}:${images.map(image => image.id).join("|")}`} images={images} title={title} label={tab === "POOL" ? "Ảnh trong pool" : "Ảnh đã chọn"} showHeader={false} />

    {media.canSchedule && media.productId && <div className="border-t border-slate-100 pt-2"><WatchMediaDailyWorkButton productId={media.productId} watchTitle={title} sku="" part="image"/></div>}
  </section>;
}
