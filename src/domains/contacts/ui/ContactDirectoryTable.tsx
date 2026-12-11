"use client";
import { vendorBusinessRoleLabel } from "@/domains/vendor/shared/vendor-business-roles";
import { MoreHorizontal } from "lucide-react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { AdminTextAction } from "@/domains/shared/ui/admin-design-contract/AdminTextAction";
import { AdminRowActionMenu } from "@/domains/shared/ui/admin-design-contract/AdminRowActionMenu";
import { ADMIN_OPERATION_LIST as tableUi, ADMIN_OPERATION_LIST_STYLE } from "@/domains/shared/ui/admin-design-contract/AdminOperationList";
import { VisualStatusSignal } from "@/domains/shared/ui/signals/VisualStatusSignal";
import type { ContactKind, DirectoryContact } from "../shared/contact-directory";
import { vendorSourceSummary } from "../shared/contact-directory";
import { contactStatus } from "../shared/contact-status";
import styles from "./ContactDirectoryTable.module.css";

export function ContactDirectoryTable({kind,items,canReadTransactions,canUpdate,pending,onPreview,onEdit,onDetail}:{
  kind:ContactKind;items:DirectoryContact[];canReadTransactions:boolean;canUpdate:boolean;pending:boolean;
  onPreview:(item:DirectoryContact)=>void;onEdit:(item:DirectoryContact)=>void;onDetail:(item:DirectoryContact)=>void;
}) {
  const customer=kind==="customers";
  return <div className={`${tableUi.mediaScroll} ${styles.scroll}`} style={ADMIN_OPERATION_LIST_STYLE} role="region" aria-label={`Bảng ${customer?"khách hàng":"nhà cung cấp"}`} tabIndex={0}>
    <table aria-label={`Danh sách ${customer?"khách hàng":"nhà cung cấp"}`} className={`${tableUi.mediaTable} ${styles.table} ${!customer?styles.vendorTable:""} ${!canReadTransactions?styles.restricted:""}`}>
      <caption className="sr-only">Thông tin liên hệ; thống kê và tình trạng giao dịch theo bộ lọc và quyền đang có.</caption>
      <colgroup><col className={styles.nameColumn}/>{!customer&&<col className={styles.roleColumn}/>}{canReadTransactions&&<><col className={styles.countColumn}/><col className={styles.valueColumn}/><col className={styles.statusColumn}/></>}<col className={styles.contactColumn}/><col/><col className={styles.actionColumn}/></colgroup>
      <thead><tr><th scope="col">{customer?"Khách hàng":"Nhà cung cấp"}</th>{!customer&&<th scope="col">Vai trò</th>}{canReadTransactions&&<><th scope="col" className={styles.numeric}>{customer?"Số đơn":"Giao dịch"}</th><th scope="col" className={styles.numeric}>{customer?"Tổng giá trị":"Giá trị giao dịch"}</th><th scope="col">{customer?"Tình trạng đơn":"Thanh toán"}</th></>}<th scope="col">Điện thoại / Email</th><th scope="col">Địa chỉ</th><th scope="col" className={styles.action}><span className="sr-only">Thao tác</span></th></tr></thead>
      <tbody>{items.map(item=>{const state=contactStatus(kind,item);return <tr key={item.id}>
        <td><AdminButton variant="contextual" className={styles.name} onClick={()=>onDetail(item)}><span className={tableUi.title}>{item.name}</span></AdminButton>{item.isActive===false&&<VisualStatusSignal variant="dot" label="Ngừng hoạt động" tone="slate" indicator={false}/>}</td>
        {!customer&&<td className={styles.roles}>{vendorBusinessRoleLabel(item)}</td>}
        {canReadTransactions&&<><td className={styles.numeric}>{item.orderCount!==undefined?<AdminTextAction aria-haspopup="dialog" aria-label={`Xem ${item.orderCount} ${customer?"đơn hàng":"giao dịch"} của ${item.name}`} title={!customer&&item.transactionCounts?vendorSourceSummary(item.transactionCounts):undefined} onClick={()=>onPreview(item)}>{item.orderCount.toLocaleString("vi-VN")} {customer?"đơn":"giao dịch"}</AdminTextAction>:"—"}</td>
        <td className={styles.numeric} title={customer?"Giá trị đơn trong bộ lọc; không phải số tiền đã thu.":"Giá trị giao dịch trong bộ lọc; không phải công nợ ròng."}>{item.totalOrderValue===undefined?"—":item.totalOrderValue===null?(item.orderCurrency?"Chưa xác định đủ":"Nhiều loại tiền"):`${item.totalOrderValue.toLocaleString("vi-VN")} ${item.orderCurrency||"₫"}`}</td>
        <td><VisualStatusSignal variant="dot" {...state}/></td></>}
        <td className={styles.contact}>{item.phone?<a href={`tel:${item.phone}`}>{item.phone}</a>:<span className={styles.secondary}>Chưa có điện thoại</span>}{item.email&&<p className={styles.secondary}><a href={`mailto:${item.email}`}>{item.email}</a></p>}</td>
        <td><span className={styles.address} title={item.address||undefined}>{item.address||"—"}</span></td>
        <td className={styles.action}><AdminRowActionMenu label={`Thao tác với ${item.name}`} status={null} iconOnly triggerIcon={<MoreHorizontal size={16}/>} disabled={pending} actions={[...(canUpdate?[{key:"edit",label:"Sửa",onSelect:()=>onEdit(item)}]:[]),{key:"detail",label:"Xem chi tiết",onSelect:()=>onDetail(item)}]}/></td>
      </tr>;})}</tbody>
    </table>
  </div>;
}

