"use client";
import {AdminWorkspaceCreate,AdminWorkspaceControls} from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceChrome";

import { AdminContentSkeleton } from "@/domains/shared/ui/admin-design-contract/AdminContentSkeleton";
import { AdminListFooter } from "@/domains/shared/ui/admin-design-contract/AdminListFooter";

import { useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminRefreshAction } from "@/domains/shared/ui/admin-design-contract/AdminToolbarControls";
import { ArrowDownWideNarrow, Plus, Search } from "lucide-react";
import { AdminIconSelect } from "@/domains/shared/ui/admin-design-contract/AdminToolbarControls";
import { DirectoryViewContext } from "./DirectoryViewContext";
import { AdminManagementSection, AdminManagementButton as Button, ADMIN_MANAGEMENT as s } from "@/domains/shared/ui/admin-design-contract/AdminManagement";
import { ContactDirectoryTable } from "../ui/ContactDirectoryTable";
import type { ContactKind, ContactPage, DirectoryContact, DirectoryView, DirectorySort } from "../shared/contact-directory";

import { PageNotice } from "@/domains/shared/feedback/PageFeedback";
import { uiFeedbackMessage } from "@/domains/shared/feedback/read-ui-response";

import { CustomerOrders } from "./CustomerOrders";
import { ContactEditorForm, useContactEditor } from "./ContactEditor";
import { AdminContentDialog } from "@/domains/shared/ui/admin-design-contract/AdminContentDialog";
import { AdminLinkAction } from "@/domains/shared/ui/admin-design-contract/AdminLinkAction";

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
  return <AdminManagementSection title={title} actions={canCreate && <AdminWorkspaceCreate><Button primary disabled={saving} onClick={() => void open()}><Plus aria-hidden="true" />Thêm {kind === "customers" ? "khách hàng" : "nhà cung cấp"}</Button></AdminWorkspaceCreate>}>
    <AdminWorkspaceControls><form data-admin-form className={`${s.toolbar} ${s.plainToolbar}`} role="search" onSubmit={event => { event.preventDefault(); setData(null); setPage(1); setQuery(search.trim()); setReload(v => v + 1); }}>
      <label className={s.searchField}><span className="sr-only">Tìm tên, điện thoại hoặc email</span><input className={s.input} type="search" value={search} maxLength={200} placeholder="Tìm tên, điện thoại hoặc email…" onChange={event => setSearch(event.target.value)} /></label>
      <Button type="submit"><Search aria-hidden="true" />Tìm</Button>
      {canReadTransactions&&<AdminIconSelect label={kind==="customers"?"Sắp xếp theo số đơn":"Sắp xếp theo số giao dịch"} value={sort} options={[{value:"nameAsc",label:"Tên A–Z"},{value:"ordersAsc",label:kind==="customers"?"Ít đơn trước":"Ít giao dịch trước"},{value:"ordersDesc",label:kind==="customers"?"Nhiều đơn trước":"Nhiều giao dịch trước"}]} icon={<ArrowDownWideNarrow size={16}/>} onChange={value=>{setData(null);setPage(1);setSort(value as DirectorySort);}}/>}
      {(search || query) && <Button onClick={() => { setData(null); setSearch(""); setQuery(""); setPage(1); setReload(v => v + 1); }}>Xóa tìm</Button>}
      <span className={`${s.metadata} ${s.resultCount}`} >{data ? `${data.total.toLocaleString("vi-VN")} liên hệ` : "—"}</span>
      {(!loading || data) && <AdminRefreshAction loading={loading} label="Làm mới danh bạ" onRefresh={() => setReload(v => v + 1)} />}
    </form></AdminWorkspaceControls>
    {message && <p role="status" className={s.metadata}>{message}</p>}
    <ContactEditorForm state={contactEditor}/>
    {!canCreate && !canUpdate && <p className={s.metadata}>Chỉ xem · Bạn có thể tra cứu thông tin liên hệ.</p>}
    {error && <PageNotice title="Không tải được danh bạ" action={<Button onClick={() => setReload(v => v + 1)}>Thử lại</Button>}>{error}</PageNotice>}
    {loading && !data && <AdminContentSkeleton variant="list" label="Đang tải danh bạ…"/>}
    {!error && data && <>
      {!data.items.length?<p className={s.metadata}>{query?"Không có liên hệ phù hợp.":"Chưa có liên hệ trong danh bạ."}</p>:<ContactDirectoryTable kind={kind} items={data.items} canReadTransactions={canReadTransactions} canUpdate={canUpdate} pending={saving} onPreview={setPreviewCustomer} onEdit={item=>void open(item)} onDetail={item=>void (async()=>{if(await canLeave())router.push(`/admin/${kind}/${encodeURIComponent(item.id)}`);})()}/>}
      {previewCustomer && <AdminContentDialog title={`${kind==="customers"?"Đơn hàng":"Giao dịch"} · ${previewCustomer.name}`} onClose={() => setPreviewCustomer(null)} footer={<AdminLinkAction variant="secondary" density="compact" href={`/admin/${kind}/${encodeURIComponent(previewCustomer.id)}`}>Xem chi tiết {kind==="customers"?"khách hàng":"nhà cung cấp"}</AdminLinkAction>}><CustomerOrders key={`${kind}:${previewCustomer.id}:${view}`} id={previewCustomer.id} name={previewCustomer.name} kind={kind} view={view}/></AdminContentDialog>}
      <AdminListFooter total={data.total} unit="liên hệ" page={page} totalPages={Math.max(1,Math.ceil(data.total/data.pageSize))} pending={loading} onPrevious={() => { setData(null); setPage(p => p - 1); }} onNext={() => { setData(null); setPage(p => p + 1); }} />
    </>}
  </AdminManagementSection>;
}
