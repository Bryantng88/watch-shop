"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight, Pencil } from "lucide-react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { AdminDetailPage, AdminDetailSection, ADMIN_DETAIL as s } from "@/domains/shared/ui/admin-design-contract/AdminDetail";
import type { CustomerDetailContact } from "../shared/contact-directory";
import { ContactEditorForm, useContactEditor } from "./ContactEditor";
import { CustomerOrders } from "./CustomerOrders";

const date = (value: string) => new Intl.DateTimeFormat("vi-VN", {day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23",timeZone: "Asia/Ho_Chi_Minh"}).format(new Date(value));
export default function CustomerDetail({customer, canUpdate, canReadOrders}: {customer: CustomerDetailContact; canUpdate: boolean; canReadOrders: boolean}) {
  const editor = useContactEditor("customers");
  const [current, setCurrent] = useState(customer);
  useEffect(() => {setCurrent(customer);}, [customer]);
  useEffect(() => {if (editor.savedContact) setCurrent(value => ({...value, ...editor.savedContact}));}, [editor.savedContact]);
  const fields = [["Họ tên", current.name], ["Điện thoại", current.phone], ["Email", current.email], ["Địa chỉ", current.address], ["Phường / xã", current.ward], ["Quận / huyện", current.district], ["Tỉnh / thành phố", current.city], ["Ngày tạo", date(current.createdAt)], ["Cập nhật gần nhất", date(current.updatedAt)]];
  return <AdminDetailPage surface="record" emphasis grouped>
    <nav className={s.breadcrumb} aria-label="Breadcrumb"><Link href="/admin/customers">Khách hàng</Link><ChevronRight size={14} aria-hidden="true"/><span>{current.name}</span></nav>
    <header className={s.recordHeader}><div className={s.identityText}><p className={s.metadata}>Danh bạ · Khách hàng</p><h1 className={s.recordTitle}>{current.name}</h1><p className={s.metadata}>{current.phone || "Chưa có điện thoại"}{current.email ? ` · ${current.email}` : ""}</p></div><div className={s.headerActions}>{canUpdate && <AdminButton variant="quiet" iconOnly density="compact" aria-label="Sửa khách hàng" title="Sửa khách hàng" onClick={() => void editor.open(current)}><Pencil size={16}/></AdminButton>}</div></header>
    {editor.draft && <AdminDetailSection title="Sửa thông tin khách hàng"><ContactEditorForm state={editor}/></AdminDetailSection>}
    <AdminDetailSection title="Thông tin khách hàng"><dl className={s.facts}>{fields.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>)}</dl></AdminDetailSection>
    {canReadOrders && <AdminDetailSection title="Đơn hàng"><CustomerOrders key={`${current.id}:${editor.reload}`} id={current.id} name={current.name}/></AdminDetailSection>}
  </AdminDetailPage>;
}
