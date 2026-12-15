"use client";
import { useState } from "react";
import { Wrench, CircleDollarSign, FileText } from "lucide-react";
import { MediaProcessingIcon } from "../icons/MediaIcons";
import { AdminButton } from "../admin-design-contract/AdminButton";
import { AdminLinkAction } from "../admin-design-contract/AdminLinkAction";
import { WatchServiceIntakeModal } from "@/domains/service/ui/quick-service";
import type { BusinessEntityPreview } from "@/domains/shared/business/business-entity.types";
import { WATCH_QUICK_PREVIEW_STYLE } from "./WatchQuickPreview";
import s from "./WatchQuickPreview.module.css";

function money(value?:number|null) { return value == null ? "Chưa có giá" : `${Math.round(value).toLocaleString("vi-VN")} ₫`; }
function reviewLabel(value?:string|null) { return ({DRAFT:"Bản nháp",SUBMITTED:"Chờ duyệt",APPROVED:"Đã duyệt",REJECTED:"Cần chỉnh sửa"} as Record<string,string>)[value||"DRAFT"] || "Chưa duyệt"; }
export function servicePreviewLabel(stage:string,ready:boolean,requestStatus?:string|null) {
  const labels:Record<string,string>={NOT_ASSESSED:"Chưa kiểm tra",NOT_REQUIRED:"Không cần kỹ thuật",DONE:"Đã hoàn tất",PENDING:"Chờ xử lý",IN_SERVICE:"Đang xử lý",IN_PROGRESS:"Đang xử lý",PROCESSING:"Đang xử lý",READY:"Chờ xử lý",INSPECT:"Chờ kiểm tra",OPEN:"Đang mở",COMPLETED:"Đã hoàn tất",CANCELED:"Đã hủy",CANCELLED:"Đã hủy"};
  return labels[requestStatus||""] || labels[stage] || (ready?"Sẵn sàng":"Cần kiểm tra");
}
export function WatchDecisionPanel({preview,reviewContext="WATCH",onDecisionChanged}:{preview:BusinessEntityPreview;reviewContext?:"WATCH"|"MEDIA"|"SERVICE"|"PRICING"|"CONTENT";onDecisionChanged?:()=>void}) {
  const snapshot=preview.watchDecision;
  const [serviceIntakeOpen,setServiceIntakeOpen]=useState(false);
  if(!snapshot)return null;
  const editHref=`/admin/watches/${snapshot.productId}`;
  const serviceActive=Boolean(snapshot.service.requestStatus)||["PENDING","IN_SERVICE"].includes(snapshot.service.stage);
  const rows=[
    {key:"service",icon:Wrench,label:"Kỹ thuật",value:servicePreviewLabel(snapshot.service.stage,snapshot.service.ready,snapshot.service.requestStatus),detail:snapshot.service.openIssueCount?`${snapshot.service.openIssueCount} hạng mục đang mở`:snapshot.service.requestRef,ready:snapshot.service.ready,neutral:snapshot.service.stage==="NOT_ASSESSED",
      action:reviewContext!=="SERVICE"?(serviceActive&&snapshot.service.requestId?<AdminLinkAction variant="quiet" density="compact" href={`/admin/services/${snapshot.service.requestId}`}>Mở kỹ thuật</AdminLinkAction>:<AdminButton variant="quiet" density="compact" onClick={()=>setServiceIntakeOpen(true)}>Tiếp nhận</AdminButton>):null},
    {key:"pricing",icon:CircleDollarSign,label:"Giá bán",value:money(snapshot.pricing.salePrice),detail:snapshot.pricing.canDiscount?`Có thể giảm tối đa ${money(snapshot.pricing.maxDiscountAmount)}`:snapshot.pricing.ready?`Biên lợi nhuận ${snapshot.pricing.marginPercent?.toFixed(1)??"—"}%`:"Chưa đủ dữ liệu giá",ready:snapshot.pricing.ready,neutral:false,
      action:reviewContext!=="PRICING"?<AdminLinkAction variant="quiet" density="compact" href={editHref}>Chỉnh giá</AdminLinkAction>:null},
    {key:"media",icon:MediaProcessingIcon,label:"Hình ảnh",value:`${snapshot.media.galleryCount} ảnh · ${snapshot.media.hasCover?"Có cover":"Thiếu cover"}`,detail:reviewLabel(snapshot.media.reviewStatus),ready:snapshot.media.ready,neutral:false,
      action:reviewContext!=="MEDIA"&&!preview.mediaReview?<AdminLinkAction variant="quiet" density="compact" href={`${editHref}/edit?mode=media&focus=image&entryPoint=WATCH_QUICK_REVIEW`}>Xử lý ảnh</AdminLinkAction>:null},
    {key:"content",icon:FileText,label:"Nội dung",value:snapshot.content.hasContent?reviewLabel(snapshot.content.reviewStatus):"Chưa có nội dung",detail:null,ready:snapshot.content.ready,neutral:false,
      action:reviewContext!=="CONTENT"?<AdminLinkAction variant="quiet" density="compact" href={`${editHref}/edit?mode=media&focus=content&entryPoint=WATCH_QUICK_REVIEW`}>Chỉnh nội dung</AdminLinkAction>:null},
  ];
  return <section className={s.section} style={WATCH_QUICK_PREVIEW_STYLE} aria-label="Tình trạng hiện tại">
    <div className={s.sectionHead}><div><h3>Tình trạng hiện tại</h3><p className={s.description}>{snapshot.decision.blockers.length?`${snapshot.decision.blockers.length} hạng mục cần chú ý`:"Các hạng mục đã sẵn sàng"}</p></div><div className={s.readiness}><span className={s.track} aria-hidden="true"><i style={{width:`${Math.max(0,Math.min(100,snapshot.progress))}%`}}/></span><span><strong>{snapshot.progress}%</strong> sẵn sàng</span></div></div>
    <div className={s.rows}>{rows.map(row=><div className={s.row} key={row.key}><span className={s.rowIcon}><row.icon size={16} aria-hidden="true"/></span><div><div className={s.rowTitle}><span>{row.label}</span><span className={s.value}><i className={s.stateDot} data-ready={row.ready} data-neutral={row.neutral} aria-hidden="true"/>{row.value}</span></div>{row.detail&&<p className={s.detail}>{row.detail}</p>}</div><div className={s.rowAction}>{row.action}</div></div>)}</div>
    {!!snapshot.decision.warnings.length&&<p className={s.warning}>{snapshot.decision.warnings[0]}</p>}
    <WatchServiceIntakeModal open={serviceIntakeOpen} productId={snapshot.productId} watchLabel={preview.title||preview.refNo||snapshot.productId} onClose={()=>setServiceIntakeOpen(false)} onCompleted={()=>onDecisionChanged?.()}/>
  </section>;
}
