"use client";
import { AdminContentSkeleton } from "@/domains/shared/ui/admin-design-contract/AdminContentSkeleton";
import { AdminListFooter } from "@/domains/shared/ui/admin-design-contract/AdminListFooter";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminRefreshAction } from "@/domains/shared/ui/admin-design-contract/AdminToolbarControls";
import { MoreHorizontal, Plus, Search } from "lucide-react";
import { AdminManagementSection, AdminManagementButton as Button, ADMIN_MANAGEMENT as s } from "@/domains/shared/ui/admin-design-contract/AdminManagement";
import type { ContactKind, ContactPage, DirectoryContact } from "../shared/contact-directory";

import { PageNotice } from "@/domains/shared/feedback/PageFeedback";
import { uiFeedbackMessage } from "@/domains/shared/feedback/read-ui-response";

import { CustomerOrders } from "./CustomerOrders";
import { ContactEditorForm, useContactEditor } from "./ContactEditor";
import { AdminContentDialog } from "@/domains/shared/ui/admin-design-contract/AdminContentDialog";
import { AdminRowActionMenu } from "@/domains/shared/ui/admin-design-contract/AdminRowActionMenu";
import { AdminLinkAction } from "@/domains/shared/ui/admin-design-contract/AdminLinkAction";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract";

const roleNames: Record<string,string> = { SUPPLIER: "Nhà cung cấp", SERVICE: "Dịch vụ", BOTH: "Cung cấp & dịch vụ", PRIVATE_SELLER: "Người bán cá nhân" };
export default function ContactDirectory({ kind, canCreate, canUpdate }: { kind: ContactKind; canCreate: boolean; canUpdate: boolean }) {
  const title = kind === "customers" ? "Khách hàng" : "Nhà cung cấp";
  const router = useRouter();
  const contactEditor = useContactEditor(kind);
  const {saving, message, canLeave, open} = contactEditor;
  const [previewCustomer, setPreviewCustomer] = useState<DirectoryContact | null>(null);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ContactPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(""); setPreviewCustomer(null);
    void fetch(`/api/admin/contacts?${new URLSearchParams({ kind, q: query, page: String(page) })}`, { cache: "no-store", signal: controller.signal }).then(async response => {
      const value = await response.json().catch(() => { throw new Error("Không tải được danh bạ. Vui lòng thử lại."); });
      if (!response.ok) throw new Error(value.error || "Không tải được danh bạ.");
      if (!controller.signal.aborted) setData(value);
    }).catch(reason => { if (!controller.signal.aborted) setError(uiFeedbackMessage(reason, "Không tải được danh bạ. Vui lòng thử lại.")); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [kind, query, page, reload, contactEditor.reload]);
  const customerColumns = kind === "customers";
  return <AdminManagementSection title={title} actions={canCreate && <Button primary disabled={saving} onClick={() => void open()}><Plus aria-hidden="true" />Thêm {kind === "customers" ? "khách hàng" : "nhà cung cấp"}</Button>}>
    <form data-admin-form className={`${s.toolbar} ${s.plainToolbar}`} role="search" onSubmit={event => { event.preventDefault(); setData(null); setPage(1); setQuery(search.trim()); setReload(v => v + 1); }}>
      <label className={s.searchField}><span className="sr-only">Tìm tên, điện thoại hoặc email</span><input className={s.input} type="search" value={search} maxLength={200} placeholder="Tìm tên, điện thoại hoặc email…" onChange={event => setSearch(event.target.value)} /></label>
      <Button type="submit"><Search aria-hidden="true" />Tìm</Button>
      {(search || query) && <Button onClick={() => { setData(null); setSearch(""); setQuery(""); setPage(1); setReload(v => v + 1); }}>Xóa tìm</Button>}
      <span className={`${s.metadata} ${s.resultCount}`} >{data ? `${data.total.toLocaleString("vi-VN")} liên hệ` : "—"}</span>
      {(!loading || data) && <AdminRefreshAction loading={loading} label="Làm mới danh bạ" onRefresh={() => setReload(v => v + 1)} />}
    </form>
    {message && <p role="status" className={s.metadata}>{message}</p>}
    <ContactEditorForm state={contactEditor}/>
    {!canCreate && !canUpdate && <p className={s.metadata}>Chỉ xem · Bạn có thể tra cứu thông tin liên hệ.</p>}
    {error && <PageNotice title="Không tải được danh bạ" action={<Button onClick={() => setReload(v => v + 1)}>Thử lại</Button>}>{error}</PageNotice>}
    {loading && !data && <AdminContentSkeleton variant="list" label="Đang tải danh bạ…"/>}
    {!error && data && <>
      <div className={customerColumns ? s.customerScroll : undefined}>
      <div className={`${s.columnHeader} ${customerColumns ? s.customerColumns : ""}`} aria-hidden="true"><span>Liên hệ</span><span>Điện thoại / Email</span><span>Địa chỉ</span>{customerColumns && <><span className={s.numeric}>Số đơn</span><span className={s.numeric}>Tổng giá trị</span></>}<span>Thao tác</span></div>
      {!data.items.length ? <p className={s.metadata}>{query ? "Không có liên hệ phù hợp." : "Chưa có liên hệ trong danh bạ."}</p> : <ul className={s.list} aria-label="Danh sách liên hệ" aria-busy={loading}>
        {data.items.map(item => <li key={item.id}><div className={`${s.row} ${customerColumns ? s.customerColumns : ""}`}>
          <div><h3 className={s.rowTitle}>{customerColumns ? <a href={`/admin/customers/${encodeURIComponent(item.id)}`}>{item.name}</a> : item.name}</h3>{item.role && <p className={s.metadata}>{roleNames[item.role] || item.role}{item.isActive === false ? " · Ngừng hoạt động" : ""}</p>}</div>
          <div>{item.phone ? <a href={`tel:${item.phone}`} className="text-sm">{item.phone}</a> : <p className={s.metadata}>Chưa có điện thoại</p>}<p className={s.metadata}>{item.email || "—"}</p></div>
          <div className={s.metadata}>{item.address || "—"}</div>
          {customerColumns && <><div className={s.numeric}>{item.orderCount !== undefined ? <AdminButton variant="quiet" density="compact" aria-haspopup="dialog" aria-label={`Xem ${item.orderCount} đơn hàng của ${item.name}`} onClick={() => setPreviewCustomer(item)}>{item.orderCount.toLocaleString("vi-VN")}</AdminButton> : <span aria-label="Không có quyền xem đơn hàng">—</span>}</div><div className={s.numeric}>{item.totalOrderValue === undefined ? "—" : `${item.totalOrderValue.toLocaleString("vi-VN")} ₫`}</div></>}
          {customerColumns ? <div className={s.rowAction}><AdminRowActionMenu label={`Thao tác với ${item.name}`} status={null} iconOnly triggerIcon={<MoreHorizontal size={16}/>} disabled={saving} actions={[
            ...(canUpdate ? [{key:"edit",label:"Sửa",onSelect:()=>void open(item)}] : []),
            {key:"detail",label:"Xem chi tiết",onSelect:()=>void (async()=>{if(await canLeave()) router.push(`/admin/customers/${encodeURIComponent(item.id)}`);})()},
          ]}/></div> : canUpdate && <Button className={s.rowAction} disabled={saving} aria-label={`Sửa ${item.name}`} onClick={() => void open(item)}>Sửa</Button>}
        </div></li>)}
      </ul>}
      </div>
      {previewCustomer && <AdminContentDialog title={`Đơn hàng · ${previewCustomer.name}`} onClose={() => setPreviewCustomer(null)} footer={<AdminLinkAction variant="secondary" density="compact" href={`/admin/customers/${encodeURIComponent(previewCustomer.id)}`}>Xem chi tiết khách hàng</AdminLinkAction>}><CustomerOrders key={previewCustomer.id} id={previewCustomer.id} name={previewCustomer.name}/></AdminContentDialog>}
      <AdminListFooter total={data.total} unit="liên hệ" page={page} totalPages={Math.max(1,Math.ceil(data.total/data.pageSize))} pending={loading} onPrevious={() => { setData(null); setPage(p => p - 1); }} onNext={() => { setData(null); setPage(p => p + 1); }} />
    </>}
  </AdminManagementSection>;
}
