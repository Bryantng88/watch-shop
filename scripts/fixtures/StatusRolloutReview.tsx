import OrderStatusBadge from "../../src/domains/order/ui/OrderStatusBadge";
import WatchSaleStatusBadge from "../../src/domains/watch/ui/signals/WatchSaleStatusBadge";
import ReviewStatusBadge from "../../src/domains/watch/ui/review/ReviewStatusBadge";
import ShipmentLiveRouteSignal from "../../src/domains/shipment/ui/progress/ShipmentLiveRouteSignal";
import { DoneSignalIcon } from "../../src/domains/shared/ui/icons/DomainSignalIcon";
import { VisualStatusSignal } from "../../src/domains/shared/ui/signals/VisualStatusSignal";
import { useState } from "react";
import { AdminButton } from "../../src/domains/shared/ui/admin-design-contract/AdminButton";
import { ADMIN_OPERATION_LIST as S, ADMIN_OPERATION_LIST_STYLE } from "../../src/domains/shared/ui/admin-design-contract/AdminOperationList";
import PaymentStatusSignal from "../../src/domains/payment/ui/signals/PaymentStatusSignal";
import AcquisitionStatusSignal from "../../src/domains/acquisition/ui/signals/AcquisitionStatusSignal";
import { ShipmentStatusSignalIcon } from "../../src/domains/shared/ui/icons/DomainSignalIcon";
import { WorkflowStatusSignal } from "../../src/domains/shared/ui/signals/WorkflowStatusSignal";
import { TechnicalIssueStageSignal } from "../../src/domains/coordination/ui/TechnicalIssueStageSignal";
import { ConsignmentStatusSignal } from "../../src/domains/consignment/ui/ConsignmentStatusSignal";
import { statusLabels } from "../../src/domains/consignment/shared/contract";
import type { PaymentDisplayState } from "../../src/domains/payment/shared/payment.types";

import { ServiceStatusSignal } from "../../src/domains/service/ui/list/ServiceStatusSignal";

const groups = ["Thanh toán", "Phiếu nhập", "Ký gửi", "Giao hàng", "TI", "Vận hành", "Service"];
export default function StatusRolloutReview() {
  const [active, setActive] = useState("Tất cả");
  const sections = [
    { title: groups[6], values: ["DRAFT", "DIAGNOSING", "IN_PROGRESS", "WAIT_APPROVAL", "COMPLETED", "DELIVERED", "CANCELLED"], render: (value: string) => <ServiceStatusSignal status={value} /> },
    { title: groups[0], values: ["unpaid", "partial", "paid", "settled", "unpriced", "review", "none", "draft", "cancelled", "returned"], render: (value: string) => <PaymentStatusSignal variant="dot" displayState={value as PaymentDisplayState} totalAmount={1000000} paidAmount={value === "partial" ? 350000 : 0} remainingAmount={value === "partial" ? 650000 : 1000000} /> },
    { title: groups[1], values: ["DRAFT", "POSTED", "CANCELLED"], render: (value: string) => <AcquisitionStatusSignal variant="badge" status={value} /> },
    { title: groups[2], values: Object.keys(statusLabels), render: (value: string) => <ConsignmentStatusSignal status={value as keyof typeof statusLabels} /> },
    { title: groups[3], values: ["READY", "SHIPPED", "DELIVERED", "RETURNING", "RETURNED", "CANCELLED"], render: (value: string) => <ShipmentStatusSignalIcon variant="dot" status={value} /> },
    { title: groups[4], values: ["INSPECT", "READY", "PROCESSING", "DONE"], render: (value: string) => <TechnicalIssueStageSignal stage={value as "INSPECT" | "READY" | "PROCESSING" | "DONE"} /> },
    { title: groups[5], values: ["NEW", "PROCESSING", "PENDING_REVIEW", "DONE", "CANCELLED", "NEEDS_REWORK"], render: (value: string) => <WorkflowStatusSignal compact marker status={value} /> },
  ];
  return <main className="mx-auto max-w-6xl p-4 sm:p-6" style={ADMIN_OPERATION_LIST_STYLE}>
    <section className="mb-4 flex flex-wrap gap-2" aria-label="Badge bán hàng">{["READY", "HOLD", "SOLD", "CONSIGNED_TO"].map(status => <span key={status} data-sale-badge-case={status}><WatchSaleStatusBadge status={status}/></span>)}</section>
    <h1 className="text-2xl font-semibold text-slate-950">Trạng thái · Mua bán & vận hành</h1>
    <p className="mt-2 text-sm text-slate-500">Mẫu local dùng đúng component đang áp dụng trong danh sách. Không tạo hoặc cập nhật giao dịch.</p>
    <section aria-label="Completion variants" className="my-4 flex flex-wrap gap-4">
      <span data-payment-badge-case="payment"><PaymentStatusSignal displayState="paid" /></span>
      <span data-payment-badge-case="settled"><PaymentStatusSignal displayState="settled" /></span>
      <span data-success-badge-case="acquisition"><AcquisitionStatusSignal status="POSTED" /></span>
      <span data-completion-case="workflow"><WorkflowStatusSignal status="DONE" /></span>
      <span data-completion-case="shipment"><ShipmentLiveRouteSignal variant="progress" status="DELIVERED" /></span>
      <span data-success-badge-case="order"><OrderStatusBadge status="COMPLETED" /></span>
      <span data-completion-case="review"><ReviewStatusBadge status="APPROVED" /></span>
      <span data-completion-case="legacy"><DoneSignalIcon /></span>
      <span data-attention-case="warning"><VisualStatusSignal variant="badge" tone="amber" label="Warning" /></span>
      <span data-attention-case="sold"><VisualStatusSignal variant="emphasized" tone="emerald" label="Sold" icon="sale" /></span>
    </section>
    <nav className="my-6 flex flex-wrap gap-2" aria-label="Nhóm trạng thái">{["Tất cả", ...groups].map(group => <AdminButton key={group} variant={active === group ? "secondary" : "quiet"} aria-pressed={active === group} onClick={() => setActive(group)}>{group}</AdminButton>)}</nav>
    <div className="space-y-8">{sections.filter(section => active === "Tất cả" || section.title === active).map(section => <section key={section.title} aria-label={section.title}>
      <h2 className="mb-3 text-sm font-semibold text-slate-950">{section.title}</h2>
      <div className={S.mediaScroll}><table className={S.mediaTable} style={{ minWidth: 0, tableLayout: "fixed" }} aria-label={`Mẫu ${section.title}`}><thead><tr><th scope="col">Bản ghi mẫu</th><th scope="col">Trạng thái</th></tr></thead><tbody>{section.values.map((value, index) => <tr key={value} data-status={value}><td><span className={S.title}>{section.title} · {String(index + 1).padStart(2, "0")}</span></td><td>{section.render(value)}</td></tr>)}</tbody></table></div>
    </section>)}</div>
  </main>;
}
