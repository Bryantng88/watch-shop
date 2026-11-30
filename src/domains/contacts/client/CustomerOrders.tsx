"use client";

import { TechnicalIssueLinks } from "@/domains/order/ui/service-follow-up/OrderTechnicalIssues";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { vendorSourceSummary } from "../shared/contact-directory";
import { statusLabels as consignmentStatusLabels } from "@/domains/consignment/shared/contract";
import type { ContactKind, DirectoryView, VendorTransactionPage } from "../shared/contact-directory";
import type { CustomerOrderPage } from "@/domains/order/shared/customer-orders";
import { getOrderStatusLabel } from "@/domains/order/shared/order-status";
import { AdminButton, ADMIN_UI } from "@/domains/shared/ui/admin-design-contract";
import { AdminListFooter } from "@/domains/shared/ui/admin-design-contract/AdminListFooter";

const money = (value: number) => `${value.toLocaleString("vi-VN")} ₫`;
const date = (value: string) => new Intl.DateTimeFormat("vi-VN", {day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23",timeZone: "Asia/Ho_Chi_Minh"}).format(new Date(value));

export function CustomerOrders({id, name,kind="customers",view="all"}: {id: string; name: string; kind?:ContactKind; view?:DirectoryView}) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<CustomerOrderPage | VendorTransactionPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(""); setData(null);
    void fetch(`/api/admin/contacts/${kind}/${encodeURIComponent(id)}/orders?page=${page}&view=${view}`, {cache: "no-store", signal: controller.signal})
      .then(async response => {
        const value = await response.json();
        if (!response.ok) throw new Error(value.error || "Không tải được đơn hàng.");
        if (!controller.signal.aborted) setData(value);
      }).catch(failure => {if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Không tải được đơn hàng.");})
      .finally(() => {if (!controller.signal.aborted) setLoading(false);});
    return () => controller.abort();
  }, [id, page, reload,kind,view]);
  return <section id={`customer-orders-${id}`} aria-label={`${kind==="customers"?"Đơn hàng":"Giao dịch"} của ${name}`} aria-busy={loading} className="min-w-0">
    {loading && <p role="status" className="py-3 text-sm text-slate-500">{kind==="customers"?"Đang tải đơn hàng…":"Đang tải giao dịch…"}</p>}
    {error && <div role="alert" className="py-3 text-sm text-rose-700">{error}<AdminButton type="button" variant="quiet" onClick={() => setReload(value => value + 1)}>Thử lại</AdminButton></div>}
    {data && <>
      <p className="mt-1 text-xs text-slate-500">{data.total.toLocaleString("vi-VN")} {kind==="customers"?"đơn":"giao dịch"}{("completed" in data) && <> · {data.completed.toLocaleString("vi-VN")} hoàn tất · {data.cancelled.toLocaleString("vi-VN")} đã hủy</>}. {view==="all"?"Tổng gồm cả đơn nháp và đã hủy.":"Theo mục đang chọn."}</p>
      <p className="mt-1 text-sm text-slate-700">Tổng giá trị: <strong className="tabular-nums">{"totalsByCurrency" in data?data.totalsByCurrency.map(item=>item.currency==="MIXED"?"Nhiều loại tiền — chưa xác định tổng":item.value===null?`Chưa xác định đủ (${item.currency})`:`${item.value.toLocaleString("vi-VN")} ${item.currency}`).join(" · ")||"0 ₫":money(data.totalValue)}</strong><span className="block text-xs text-slate-500">{kind==="customers"?"Giá trị đơn hàng, không phải số tiền đã thu.":"Giá trị phiếu nhập, TI và ký gửi theo quyền được xem; gồm cả khoản thu và chi, không phải công nợ ròng hay số đã thanh toán. TI dùng chi phí thực tế; ký gửi dùng số quyết toán đã chốt."}</span></p>
      {"transactionCounts" in data && data.transactionCounts && <p className={ADMIN_UI.metadata}>{vendorSourceSummary(data.transactionCounts)}</p>}
      {!data.total ? <p className="py-4 text-sm text-slate-500">{kind==="customers"?"Khách hàng chưa có đơn hàng được liên kết.":"Nhà cung cấp chưa có giao dịch trong mục này."}</p> : <>
        <ul className="mt-3 max-h-[560px] divide-y divide-slate-100 overflow-y-auto" aria-label={kind==="customers"?"Đơn hàng của khách":"Giao dịch nhà cung cấp"}>
          {data.items.map(order => <li key={`${"kind" in order?order.kind:"ORDER"}:${order.id}`} className="min-w-0 space-y-2 py-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0"><Link href={"href" in order?order.href:`/admin/orders/${encodeURIComponent(order.id)}`} className="inline-flex max-w-full items-center gap-1.5 break-all text-sm font-semibold text-blue-700 hover:underline">{order.refNo || order.id}<ExternalLink size={14} className="shrink-0" aria-hidden="true"/><span className="sr-only"> · {kind==="customers"?"Mở chi tiết đơn":"Mở giao dịch"}</span></Link><p className={ADMIN_UI.metadata}>{date(order.createdAt)} · {"settled" in order?(order.kind==="CONSIGNMENT"?`${consignmentStatusLabels[order.status as keyof typeof consignmentStatusLabels]||order.status}${!order.cancelled&&order.status!=="SETTLED"?order.total===null?" · Chưa chốt quyết toán":order.settled?" · Đã thanh toán":" · Chưa thanh toán đủ":""}`:order.cancelled?"Đã hủy":order.settled?"Đã thanh toán":"Chưa thanh toán đủ"):getOrderStatusLabel(order.status)}</p></div>
              <p className="text-sm font-semibold tabular-nums text-slate-900">{"currency" in order?order.total===null?(order.currency==="MIXED"?"Nhiều loại tiền":"Chưa xác định"):`${order.total.toLocaleString("vi-VN")} ${order.currency}`:money(order.total)}</p>
            </div>
            {"kind" in order && <p className={ADMIN_UI.metadata}>{order.kind==="ACQUISITION"?"Phiếu nhập":order.kind==="CONSIGNMENT"?"Ký gửi":order.kind==="TECHNICAL_ISSUE"?"TI":"Dịch vụ"} · {order.title}{order.direction && <> · {order.direction==="IN"?"Thu từ đối tác":"Trả nhà cung cấp"}</>}{order.total==null?" · Chưa xác định giá trị":""}</p>}
            {"items" in order && <ul className="space-y-2" aria-label={`Sản phẩm trong đơn ${order.refNo || order.id}`}>
              {order.items.map(item => <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
                <div className="min-w-0 flex-1 break-words text-slate-700">{item.title}<p className={ADMIN_UI.metadata}>{item.sku && <>SKU: {item.sku} · </>}{item.quantity} × {money(item.unitPrice)}</p></div>
                <span className="text-slate-700 tabular-nums">{money(item.subtotal)}</span>
              </li>)}
            </ul>}
            {"technicalIssues" in order && order.technicalIssues && <TechnicalIssueLinks issues={order.technicalIssues.items} total={order.technicalIssues.total} orderId={order.id} onChanged={()=>setReload(n=>n+1)}/>}
            {"itemCount" in order && order.itemCount > order.items.length && <Link className="text-xs text-blue-700 hover:underline" href={`/admin/orders/${encodeURIComponent(order.id)}`}>Xem đủ {order.itemCount} sản phẩm / dịch vụ</Link>}
          </li>)}
        </ul>
        {!data.items.length && <p className="py-3 text-sm text-slate-500">Trang này không còn đơn hàng. Quay lại trang trước.</p>}
        <AdminListFooter total={data.total} unit={kind==="customers"?"đơn":"giao dịch"} page={page} totalPages={Math.ceil(data.total / data.pageSize)} pending={loading} previousLabel="Trang đơn trước" nextLabel="Trang đơn sau" onPrevious={() => setPage(value => value - 1)} onNext={() => setPage(value => value + 1)}/>
      </>}
    </>}
  </section>;
}
