"use client";
import { vendorBusinessRoleLabel } from "@/domains/vendor/shared/vendor-business-roles";
import type { ReactNode } from "react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight, Pencil } from "lucide-react";
import { AdminButton, AdminAnchorAction } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { AdminDetailPage, AdminDetailSection, ADMIN_DETAIL as s } from "@/domains/shared/ui/admin-design-contract/AdminDetail";
import type { ContactKind, CustomerDetailContact, VendorDetailContact } from "../shared/contact-directory";
import { ContactEditorForm, useContactEditor } from "./ContactEditor";
import { VendorTransactions } from "../ui/VendorTransactions";
import { CustomerOrders } from "./CustomerOrders";

const date = (value: string) => new Intl.DateTimeFormat("vi-VN", {day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23",timeZone: "Asia/Ho_Chi_Minh"}).format(new Date(value));
export default function CustomerDetail({customer, canUpdate, canReadOrders,kind="customers",technicalAccount}: {customer: CustomerDetailContact|VendorDetailContact; canUpdate: boolean; canReadOrders: boolean;kind?:ContactKind;technicalAccount?:ReactNode}) {
  const editor = useContactEditor(kind);
  const label=kind==="customers"?"khách hàng":"nhà cung cấp";
  const [current, setCurrent] = useState(customer);
  useEffect(() => {setCurrent(customer);}, [customer]);
  useEffect(() => {if (editor.savedContact) setCurrent(value => ({...value, ...editor.savedContact}));}, [editor.savedContact]);
  const fields = [["Tên liên hệ", current.name], ["Điện thoại", current.phone], ["Email", current.email], ["Địa chỉ", current.address], ...("ward" in current?[["Phường / xã",current.ward],["Quận / huyện",current.district],["Tỉnh / thành phố",current.city]]:[["Vai trò nhà cung cấp",vendorBusinessRoleLabel(current)],["Hoạt động",current.isActive?"Đang hoạt động":"Ngừng hoạt động"],["Ủy quyền",current.isAuthorized?"Có":"Không"],...(current.bankName!==undefined?[["Ngân hàng",current.bankName],["Số tài khoản",current.bankAcc]]:[]),...(current.note!==undefined?[["Ghi chú",current.note]]:[])]), ["Ngày tạo", date(current.createdAt)], ["Cập nhật gần nhất", date(current.updatedAt)]];
  return <AdminDetailPage surface="record" emphasis grouped>
    <nav className={s.breadcrumb} aria-label="Breadcrumb"><Link href={`/admin/${kind}`}>{kind==="customers"?"Khách hàng":"Nhà cung cấp"}</Link><ChevronRight size={14} aria-hidden="true"/><span>{current.name}</span></nav>
    <header className={s.recordHeader}><div className={s.identityText}><p className={s.metadata}>Danh bạ · {label}</p><h1 className={s.recordTitle}>{current.name}</h1><p className={s.metadata}>{current.phone || "Chưa có điện thoại"}{current.email ? ` · ${current.email}` : ""}</p></div><div className={s.headerActions}>{technicalAccount && <AdminAnchorAction href="#vendor-technical-account" variant="secondary" density="compact">Tài khoản kỹ thuật</AdminAnchorAction>}{canUpdate && <AdminButton variant="quiet" iconOnly density="compact" aria-label={`Sửa ${label}`} title={`Sửa ${label}`} onClick={() => void editor.open(current)}><Pencil size={16}/></AdminButton>}</div></header>
    {editor.draft && <AdminDetailSection title={`Sửa thông tin ${label}`}><ContactEditorForm state={editor}/></AdminDetailSection>}
    <AdminDetailSection title={`Thông tin ${label}`}><dl className={s.facts}>{fields.map(([name,value]) => <div key={name}><dt>{name}</dt><dd>{value || "—"}</dd></div>)}</dl></AdminDetailSection>
    {technicalAccount && <div id="vendor-technical-account" className="scroll-mt-6">{technicalAccount}</div>}
    {canReadOrders && <AdminDetailSection title={kind==="customers"?"Đơn hàng":"Giao dịch & thanh toán"}>{kind==="vendors"?<VendorTransactions key={`${current.id}:${editor.reload}`} id={current.id} name={current.name} mode="detail"/>:<CustomerOrders key={`${kind}:${current.id}:${editor.reload}`} id={current.id} name={current.name} kind={kind}/>}</AdminDetailSection>}
  </AdminDetailPage>;
}

