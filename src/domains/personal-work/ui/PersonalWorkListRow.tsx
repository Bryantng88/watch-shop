"use client";
import { AdminListDateTime } from "@/domains/shared/ui/admin-design-contract/AdminListDateTime";
import { AdminOverdueIcon } from "@/domains/shared/ui/admin-design-contract/AdminOverdueIcon";
import { PersonalWorkShareViewed } from "./PersonalWorkShareViewed";
import { isContinuousWork } from "../shared/continuous-work";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { WorkObjectThumbnail } from "@/domains/shared/ui/work-object/WorkObjectThumbnail";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { Ban, ChevronRight, Clock3, ExternalLink, Info, Paperclip, Share2 } from "lucide-react";
import { AdminUserAvatar } from "@/domains/shared/ui/admin-design-contract/AdminUserAvatar";
import { personalCategoryStyle, type PersonalWorkItem } from "../shared/personal-work.types";
import { isPersonalEvent, personalEventTiming } from "../shared/personal-event";
import { personalWorkCode } from "../shared/personal-work-code";
import { scheduleDate, scheduleTime } from "../shared/personal-work-schedule";
import { personalWorkUpdateLabel } from "../shared/personal-work-update-label";
import { PersonalWorkUpdateHint } from "./PersonalWorkUpdateHint";
import { workRowPresentation } from "../shared/work-row-presentation";
import styles from "./PersonalWorkList.module.css";
import { SystemIdentityIcon, type SystemIdentityIconId } from "@/domains/shared/ui/icons/SystemIdentityIcon";
import { PersonalWorkFloatingPanel } from "./PersonalWorkFloatingPanel";

export function PersonalWorkListRow({ item, now, showDate, late, scheduleLabel, onOpen }: {
  item: PersonalWorkItem; now: Date; showDate: boolean; late: boolean; scheduleLabel: string; pending: boolean;
  completionPending?: boolean; justCompleted?: boolean;
  onOpen: () => void; onComplete: () => void;
}) {
  const presentation=workRowPresentation(item);
  const continuous=isContinuousWork(item.workType);
  const event = isPersonalEvent(item.workType), timed = personalEventTiming(item).timed;
  const update = personalWorkUpdateLabel(item, now);
  const code = personalWorkCode(item.id, item.personalWorkNumber, item.workType);
  const [popup, setPopup] = useState<"schedule" | "context" | null>(null);
  const root = useRef<HTMLDivElement>(null), scheduleTrigger = useRef<HTMLButtonElement>(null), contextTrigger = useRef<HTMLButtonElement>(null);
  const closePopup = useCallback(() => setPopup(null), []);
  const toggleContext = (trigger: HTMLButtonElement) => { contextTrigger.current = trigger; setPopup(popup === "context" ? null : "context"); };
  useEffect(() => {
    if (popup !== "context") return;
    const media = matchMedia("(max-width:760px)");
    media.addEventListener("change", closePopup);
    return () => media.removeEventListener("change", closePopup);
  }, [popup, closePopup]);
  const accessLabel = item.status==="CANCELLED"?"Đã hủy · Chỉ xem":item.checklistOnly ? (item.checklist.some(entry => entry.access === "EDITOR") ? "Sửa đầu việc" : "Xem đầu việc") : item.access === "EDITOR" ? "Có thể sửa" : "Chỉ xem";
  const showSharing = item.sharedWith.length > 0 || item.access !== "OWNER";
  const hasContext = item.tags.length > 0 || item.targets.length > 0 || item.sharedWith.length > 0 || item.access !== "OWNER" || Boolean(item.assignee && item.assignee.id !== item.owner.id);
  const dayStamp = item.dueAt ? scheduleDate(item.dueAt) : "";
  const compactDate = dayStamp ? `${dayStamp.slice(8,10)}/${dayStamp.slice(5,7)}` : "";
  // A media batch is a work container, never represented by its first watch.
  const groupLabel=event?"Sự kiện":item.category.label;
  const categoryName=`${item.category.key} ${item.category.label}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const categoryIcons:Record<string,SystemIdentityIconId>={WATCHSHOP:"watchshop",MEDIA:"media",TECHNICAL:"technical",SALES:"order",ORDER:"order",ACQUISITION:"acquisition",CODEX_WORK:"codex",GENERAL:"personal",WORK:"work"};
  const groupIcon:SystemIdentityIconId=event?"event":/cafe|coffee|ca phe/.test(categoryName)?"coffee":categoryIcons[item.category.parentKey||item.category.key]||categoryIcons[item.category.domain]||"work";
  const ownerLabel = item.owner.name || item.owner.email || "Người dùng";
  const categoryIdentity = <span role="img" aria-label={`Nhóm ${groupLabel}`} title={groupLabel}><SystemIdentityIcon iconId={groupIcon} variant="line" size={24}/></span>;
  const responsibleLabel = item.assignee?.name || ownerLabel;
  const fullSchedule = `${late ? "Quá hạn · " : ""}${scheduleLabel}${item.estimatedDays > 1 ? ` · ${item.estimatedDays} ngày` : ""}`;
  return <div ref={root} role="listitem" data-work-row={item.id} className={styles.row} data-completed={item.status === "DONE" || undefined} onClick={e => { if (!(e.target as HTMLElement).closest("button,a,input,select,textarea")) onOpen(); }}>
    {item.status==="CANCELLED" ? <span aria-label="Đã hủy" className="grid h-8 w-8 shrink-0 place-items-center text-slate-400"><Ban className="h-4 w-4"/></span> : null}
    {hasContext ? <AdminButton variant="quiet" density="compact" iconOnly iconLevel={2} className={styles.mobileIdentity} type="button" aria-label={`Người tạo ${ownerLabel}. Thông tin thêm ${code}`} aria-expanded={popup === "context"} onClick={e => toggleContext(e.currentTarget)}>{categoryIdentity}</AdminButton> : <span className={styles.mobileIdentity} title={`Người tạo ${ownerLabel}`}>{categoryIdentity}</span>}
    <div className={styles.body}>
      <div data-work-headline className={styles.headline}>
        {item.workKind&&<span className="sr-only">Dạng việc: {item.workKind.label}.</span>}
        <AdminButton variant="contextual" type="button" aria-label={`Mở ${code}: ${ownerLabel} - ${item.title}`} title={`${ownerLabel} - ${item.title}`} onClick={onOpen} className={`${styles.title} focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 ${item.status === "DONE" ? "text-slate-400 line-through" : "text-slate-950"}`}><span className={styles.titleText}>{presentation.title}</span>{!item.checklistOnly && <span className={styles.tag} style={{...personalCategoryStyle(item.category.color),"--work-category-color":item.category.color} as CSSProperties}><span>{event?"Sự kiện":item.category.label==="WatchShop"?<>Watch<wbr/>Shop</>:item.category.label}</span></span>}{!event&&!continuous&&item.status!=="CANCELLED"&&item.status!=="DONE"&&(late?<AdminOverdueIcon/>:<span role="img" aria-label="Đang mở" title="Đang mở" className={`${styles.statusDot} ${styles.statusOpen}`}/>)}</AdminButton>

        {hasContext && !showSharing && <AdminButton iconOnly variant="contextual" density="compact" type="button" aria-label={`Thông tin thêm ${code}`} aria-expanded={popup === "context"} onClick={e => toggleContext(e.currentTarget)} className={`${styles.desktopContextButton} grid h-8 w-8 shrink-0 place-items-center rounded text-slate-400 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-blue-300`}><Info className="h-3.5 w-3.5" /></AdminButton>}
      </div>
      <div className={styles.meta}>
        <div data-work-meta className={styles.metaDetails}>
        <span data-work-responsible className={styles.rowOwner} title={`Người phụ trách: ${responsibleLabel}`}>{responsibleLabel}</span>
        {presentation.watchCount&&<span className="text-xs text-slate-500">{presentation.watchCount} đồng hồ</span>}
        {showSharing && <AdminButton variant="contextual" density="compact" type="button" aria-label={`Chia sẻ ${code}: ${item.owner.name || item.owner.email || "Người dùng"}`} aria-expanded={popup === "context"}
          onClick={e => toggleContext(e.currentTarget)}
          title={item.sharedWith.length ? `Chia sẻ cho ${item.sharedWith.map(share => share.user.name || share.user.email).join(", ")}` : `Được ${ownerLabel} chia sẻ`}
          className={`${styles.desktopShareButton} inline-flex h-8 shrink-0 items-center rounded px-1 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-blue-300`}>
          <Share2 size={14} aria-hidden="true"/>
        </AdminButton>}
        {item.workKind&&<span className={styles.kindLabel} title={item.workKind.label} style={{color:item.workKind.color}}>{presentation.kind}</span>}

        {item.status==="CANCELLED"?<span className="text-xs text-slate-500" title={item.cancellationReason||undefined}>Đã hủy{item.cancelledAt?" · "+new Date(item.cancelledAt).toLocaleDateString("vi-VN"):""}{item.cancelledBy?" · "+(item.cancelledBy.name||item.cancelledBy.email):""}</span>:continuous?<span className="text-xs text-slate-500">Duy trì liên tục</span>:event&&!item.dueAt?<span className="text-xs text-slate-500">Thông báo nội bộ{item.access==="OWNER"&&` · Đã xem ${item.sharedWith.filter(share=>share.firstViewedAt).length}/${item.sharedWith.length}`}</span>:(<AdminButton variant="contextual" ref={scheduleTrigger} type="button" aria-label={`Lịch ${code}: ${fullSchedule}`} title={fullSchedule} aria-expanded={popup === "schedule"} onClick={() => setPopup(popup === "schedule" ? null : "schedule")} className={`${styles.schedule} focus-visible:ring-2 focus-visible:ring-blue-300`}><Clock3 className="h-3 w-3" />{timed && item.dueAt ? scheduleTime(item.dueAt) : item.dueAt ? "Cả ngày" : "Chưa có lịch"}{showDate && item.dueAt && <span> · {compactDate}</span>}</AdminButton>)}
        {update && <PersonalWorkUpdateHint labelClassName={styles.updateLabel} text={item.checklistOnly ? "Đầu việc được chia sẻ vừa cập nhật" : item.activities[0]?.body || update.detail} time={update.label.replace(/^Cập nhật /, "")} />}
        {!!item.attachmentCount && <span role="img" aria-label={`${item.attachmentCount} tệp đính kèm`} title={`${item.attachmentCount} ảnh / tài liệu đính kèm`} className="inline-flex shrink-0 items-center text-slate-500"><Paperclip size={14} aria-hidden="true"/></span>}
        <span data-work-code title={code} className={styles.code}>{code}</span>
        </div>
        {!continuous&&!event && item.progressMode === "CHECKLIST" && item.checklist.length > 0 && <span role="progressbar" aria-label={`Tiến độ ${item.title}`} aria-valuenow={item.progressPercent} aria-valuemin={0} aria-valuemax={100} className={styles.progress} title={`${item.checklist.filter(e => e.isDone).length}/${item.checklist.length} đầu việc · ${item.progressPercent}%`}><span className={styles.track}><span style={{ width: `${item.progressPercent}%` }} /></span><span>{item.checklist.filter(e => e.isDone).length}/{item.checklist.length}<span className={styles.percent}> · {item.progressPercent}%</span></span></span>}
      </div>
    <div className={styles.createdAt} data-work-created-at aria-label={`Ngày tạo ${code}`}><span className={styles.createdLabel}>Tạo</span><AdminListDateTime value={item.createdAt} tone="primary"/></div>
    </div>

    <ChevronRight className={styles.mobileChevron} aria-hidden="true"/>
    {popup === "schedule" && <PersonalWorkFloatingPanel anchor={scheduleTrigger.current} onClose={closePopup} label={`Lịch ${code}`} className={styles.popup}><p className="font-medium text-slate-800">{late ? "Quá hạn" : event ? "Lịch sự kiện" : "Lịch công việc"}</p><p>{scheduleLabel}</p>{item.scheduledEndAt && <p>Kết thúc: {new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }).format(new Date(item.scheduledEndAt))}</p>}{item.estimatedDays > 1 && <p>Thời lượng: {item.estimatedDays} ngày</p>}</PersonalWorkFloatingPanel>}
    {popup === "context" && <PersonalWorkFloatingPanel anchor={contextTrigger.current} onClose={closePopup} label={`Thông tin thêm ${code}`} className={styles.popup}>
      {item.assignee && item.assignee.id !== item.owner.id && <p>Người thực hiện: {item.assignee.name || "Người thực hiện"}</p>}
      {showSharing && <div>
        <p className="mb-2 text-xs text-slate-500">Người chia sẻ</p>
        <div className="mb-3 flex min-h-8 items-center gap-2"><AdminUserAvatar user={item.owner} size="xs" /><span className="min-w-0 flex-1 truncate" title={item.owner.name || item.owner.email || "Người dùng"}>{item.owner.name || item.owner.email || "Người dùng"}</span></div>
        <p className="mb-2 text-xs text-slate-500">Chia sẻ cho</p>
        {item.checklistOnly ? <p>Bạn · {accessLabel}</p> : item.sharedWith.map(share => <div key={share.user.id} className="flex min-h-8 items-center gap-2">
          <AdminUserAvatar user={share.user} size="xs" /><span title={share.user.name || share.user.email || "Người dùng"} className="min-w-0 flex-1 truncate">{share.user.name || share.user.email || "Người dùng"}</span>{item.access==="OWNER"&&<PersonalWorkShareViewed firstViewedAt={share.firstViewedAt}/>}<span className="shrink-0 text-xs text-slate-500">{share.accessLevel === "EDITOR" ? "Có thể sửa" : "Chỉ xem"}</span>
        </div>)}
      </div>}
      {item.tags.length > 0 && <p>Tag: {item.tags.join(", ")}</p>}
      {item.targets.map(target => <Link key={`${target.type}:${target.id}`} href={target.href} className="mt-2 flex items-center gap-2 text-blue-700 hover:underline"><WorkObjectThumbnail object={target} interactive={false}/>{target.label}{target.secondary ? ` · ${target.secondary}` : ""}<ExternalLink className="h-3 w-3 shrink-0" /></Link>)}
    </PersonalWorkFloatingPanel>}
  </div>;
}
