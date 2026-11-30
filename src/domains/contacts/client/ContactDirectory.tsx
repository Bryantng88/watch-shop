"use client";
import { AdminContentSkeleton } from "@/domains/shared/ui/admin-design-contract/AdminContentSkeleton";
import { AdminListFooter } from "@/domains/shared/ui/admin-design-contract/AdminListFooter";

import { useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminRefreshAction } from "@/domains/shared/ui/admin-design-contract/AdminToolbarControls";
import { ArrowDownWideNarrow, MoreHorizontal, Plus, Search } from "lucide-react";
import { AdminIconSelect } from "@/domains/shared/ui/admin-design-contract/AdminToolbarControls";
import { DirectoryViewContext } from "./DirectoryViewContext";
import { AdminManagementSection, AdminManagementButton as Button, ADMIN_MANAGEMENT as s } from "@/domains/shared/ui/admin-design-contract/AdminManagement";
import { vendorSourceSummary } from "../shared/contact-directory";
import type { ContactKind, ContactPage, DirectoryContact, DirectoryView, DirectorySort } from "../shared/contact-directory";

import { PageNotice } from "@/domains/shared/feedback/PageFeedback";
import { uiFeedbackMessage } from "@/domains/shared/feedback/read-ui-response";

import { CustomerOrders } from "./CustomerOrders";
import { ContactEditorForm, useContactEditor } from "./ContactEditor";
import { AdminContentDialog } from "@/domains/shared/ui/admin-design-contract/AdminContentDialog";
import { AdminRowActionMenu } from "@/domains/shared/ui/admin-design-contract/AdminRowActionMenu";
import { AdminLinkAction } from "@/domains/shared/ui/admin-design-contract/AdminLinkAction";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract";

const roleNames: Record<string,string> = { SUPPLIER: "Nhà cung cấp", SERVICE: "Dịch vụ", BOTH: "Cung cấp & dịch vụ", PRIVATE_SELLER: "Người bán cá nhân" };
export default function ContactDirectory({ kind, canCreate, canUpdate, canReadTransactions=false }: { kind: ContactKind; canCreate: boolean; canUpdate: boolean; canReadTransactions?:boolean }) {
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
  const [view,setView]=useState<DirectoryView>("all");
  const [sort,setSort]=useState<DirectorySort>("nameAsc");
  const registerNavigation=useContext(DirectoryViewContext);
  const changeView=useCallback((next:DirectoryView)=>{setData(null);setPage(1);setView(next);},[]);
  useEffect(()=>{
    registerNavigation?.({label:kind==="customers"?"Đơn hàng khách hàng":"Thanh toán nhà cung cấp",value:view,onChange:changeView,items:[{value:"all",label:"Tất cả",count:data?.viewCounts?.all??(view==="all"?data?.total:undefined)},...(canReadTransactions?kind==="customers"?[{value:"open" as const,label:"Chưa hoàn tất",count:data?.viewCounts?.open},{value:"completed" as const,label:"Đã hoàn tất",count:data?.viewCounts?.completed}]:[{value:"unpaid" as const,label:"Chưa thanh toán",count:data?.viewCounts?.unpaid},{value:"paid" as const,label:"Đã thanh toán",count:data?.viewCounts?.paid}]:[])]});
  },[registerNavigation,kind,view,data,canReadTransactions,changeView]);
  useEffect(()=>()=>registerNavigation?.(null),[registerNavigation]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(""); setPreviewCustomer(null);
    void fetch(`/api/admin/contacts?${new URLSearchParams({ kind, q: query, page: String(page),view,sort })}`, { cache: "no-store", signal: controller.signal }).then(async response => {
      const value = await response.json().catch(() => { throw new Error("Không tải được danh bạ. Vui lòng thử lại."); });
      if (!response.ok) throw new Error(value.error || "Không tải được danh bạ.");
      if (!controller.signal.aborted) setData(value);
    }).catch(reason => { if (!controller.signal.aborted) setError(uiFeedbackMessage(reason, "Không tải được danh bạ. Vui lòng thử lại.")); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [kind, query, page, view, sort, reload, contactEditor.reload]);
  return <AdminManagementSection title={title} actions={canCreate && <Button primary disabled={saving} onClick={() => void open()}><Plus aria-hidden="true" />Thêm {kind === "customers" ? "khách hàng" : "nhà cung cấp"}</Button>}>
    <form data-admin-form className={`${s.toolbar} ${s.plainToolbar}`} role="search" onSubmit={event => { event.preventDefault(); setData(null); setPage(1); setQuery(search.trim()); setReload(v => v + 1); }}>
      <label className={s.searchField}><span className="sr-only">Tìm tên, điện thoại hoặc email</span><input className={s.input} type="search" value={search} maxLength={200} placeholder="Tìm tên, điện thoại hoặc email…" onChange={event => setSearch(event.target.value)} /></label>
      <Button type="submit"><Search aria-hidden="true" />Tìm</Button>
      {canReadTransactions&&<AdminIconSelect label={kind==="customers"?"Sắp xếp theo số đơn":"Sắp xếp theo số giao dịch"} value={sort} options={[{value:"nameAsc",label:"Tên A–Z"},{value:"ordersAsc",label:kind==="customers"?"Ít đơn trước":"Ít giao dịch trước"},{value:"ordersDesc",label:kind==="customers"?"Nhiều đơn trước":"Nhiều giao dịch trước"}]} icon={<ArrowDownWideNarrow size={16}/>} onChange={value=>{setData(null);setPage(1);setSort(value as DirectorySort);}}/>}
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
      <div className={s.customerScroll}>
      <div className={`${s.columnHeader} ${s.customerColumns}`} aria-hidden="true"><span>Liên hệ</span><span className={s.numeric}>{kind==="customers"?"Số đơn":"Giao dịch"}</span><span className={s.numeric}>{kind==="customers"?"Tổng giá trị":"Giá trị giao dịch"}</span><span>Điện thoại / Email</span><span>Địa chỉ</span><span>Thao tác</span></div>
      {!data.items.length ? <p className={s.metadata}>{query ? "Không có liên hệ phù hợp." : "Chưa có liên hệ trong danh bạ."}</p> : <ul className={s.list} aria-label="Danh sách liên hệ" aria-busy={loading}>
        {data.items.map(item => <li key={item.id}><div className={`${s.row} ${s.customerColumns}`}>
          <div><h3 className={s.rowTitle}><a href={`/admin/${kind}/${encodeURIComponent(item.id)}`}>{item.name}</a></h3>{kind==="vendors" && item.transactionCounts && vendorSourceSummary(item.transactionCounts) && <p className={s.metadata}>{vendorSourceSummary(item.transactionCounts)}</p>}{item.role && <p className={s.metadata}>{roleNames[item.role] || item.role}{item.isActive === false ? " · Ngừng hoạt động" : ""}</p>}</div>
          {<><div className={s.numeric}>{item.orderCount !== undefined ? <AdminButton variant="quiet" density="compact" aria-haspopup="dialog" aria-label={`Xem ${item.orderCount} ${kind==="customers"?"đơn hàng":"giao dịch"} của ${item.name}`} onClick={() => setPreviewCustomer(item)}>{item.orderCount.toLocaleString("vi-VN")}</AdminButton> : <span aria-label="Không có quyền xem đơn hàng">—</span>}</div><div className={s.numeric}>{item.totalOrderValue === undefined ? "—" : item.totalOrderValue===null?(item.orderCurrency?"Chưa xác định đủ":"Nhiều loại tiền"):`${item.totalOrderValue.toLocaleString("vi-VN")} ${item.orderCurrency||"₫"}`}</div></>}
          <div>{item.phone ? <a href={`tel:${item.phone}`} className="text-sm">{item.phone}</a> : <p className={s.metadata}>Chưa có điện thoại</p>}<p className={s.metadata}>{item.email || "—"}</p></div>
          <div className={s.metadata}>{item.address || "—"}</div>
          {<div className={s.rowAction}><AdminRowActionMenu label={`Thao tác với ${item.name}`} status={null} iconOnly triggerIcon={<MoreHorizontal size={16}/>} disabled={saving} actions={[
            ...(canUpdate ? [{key:"edit",label:"Sửa",onSelect:()=>void open(item)}] : []),
            {key:"detail",label:"Xem chi tiết",onSelect:()=>void (async()=>{if(await canLeave()) router.push(`/admin/${kind}/${encodeURIComponent(item.id)}`);})()},
          ]}/></div>}
        </div></li>)}
      </ul>}
      </div>
      {previewCustomer && <AdminContentDialog title={`${kind==="customers"?"Đơn hàng":"Giao dịch"} · ${previewCustomer.name}`} onClose={() => setPreviewCustomer(null)} footer={<AdminLinkAction variant="secondary" density="compact" href={`/admin/${kind}/${encodeURIComponent(previewCustomer.id)}`}>Xem chi tiết {kind==="customers"?"khách hàng":"nhà cung cấp"}</AdminLinkAction>}><CustomerOrders key={`${kind}:${previewCustomer.id}:${view}`} id={previewCustomer.id} name={previewCustomer.name} kind={kind} view={view}/></AdminContentDialog>}
      <AdminListFooter total={data.total} unit="liên hệ" page={page} totalPages={Math.max(1,Math.ceil(data.total/data.pageSize))} pending={loading} onPrevious={() => { setData(null); setPage(p => p - 1); }} onNext={() => { setData(null); setPage(p => p + 1); }} />
    </>}
  </AdminManagementSection>;
}
