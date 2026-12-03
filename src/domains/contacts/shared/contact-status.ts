import type { ContactKind, DirectoryContact } from "./contact-directory";

type ContactStatus = {label:string;detail?:string;tone:"slate"|"blue"|"emerald"|"amber";indicator?:boolean};
/** Presentation only; counts come from the existing authorized, filtered source query. */
export function contactStatus(kind:ContactKind, item:DirectoryContact):ContactStatus {
  const count=item.orderCount, summary=item.transactionSummary;
  if(count===undefined||!summary)return {label:"Chưa xác định",tone:"slate",indicator:false};
  if(!count)return {label:"Chưa phát sinh",tone:"slate",indicator:false};
  if(kind==="customers") {
    if(summary.open)return {label:`${summary.open} đơn chưa hoàn tất`,tone:"blue",detail:"Đơn chưa hoàn tất trong bộ lọc đang xem."};
    if(summary.completed)return {label:"Đã hoàn tất",tone:"emerald",detail:`${summary.completed} đơn hoàn tất; ${summary.cancelled} đơn đã hủy trong bộ lọc.`};
    return {label:"Đơn đã hủy",tone:"slate",indicator:false};
  }
  const detail=[summary.pending?`${summary.pending} khoản chưa thanh toán đủ`:null,summary.partial?`${summary.partial} khoản thanh toán một phần`:null,summary.unpriced?`${summary.unpriced} khoản chưa chốt giá trị`:null,summary.review?`${summary.review} khoản cần đối chiếu`:null,summary.draft?`${summary.draft} bản nháp`:null].filter(Boolean).join(" · ");
  if(summary.pending)return {label:summary.pending===1&&summary.partial===1?"Thanh toán một phần":`${summary.pending} khoản chưa thanh toán`,tone:"amber",detail};
  if(summary.review)return {label:"Cần đối chiếu",tone:"amber",detail};
  if(summary.unpriced)return {label:"Chưa chốt giá trị",tone:"amber",detail};
  if(summary.draft)return {label:`${summary.draft} bản nháp`,tone:"slate",detail,indicator:false};
  if(summary.completed)return {label:"Đã tất toán",tone:"emerald",detail:"Đã thanh toán hoặc quyết toán các giao dịch trong bộ lọc."};
  if(summary.cancelled===count)return {label:"Giao dịch đã hủy",tone:"slate",indicator:false};
  return {label:"Chưa phát sinh thanh toán",tone:"slate",indicator:false};
}
