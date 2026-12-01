import type { DB } from "@/server/db/client";
import type { OrderTechnicalIssue } from "../../shared/service-follow-up";

/** Explicit order relationships only, never a product/name-history guess; no vendor cost exposed. */
export async function getOrderTechnicalIssues(
  db: DB,
  orderId: string,
  limit = 50,
) {
  const where = {
    OR: [
      { serviceRequest: { orderItem: { orderId } } },
      { customerOrderItem: { orderId } },
    ],
  };
  const [total, issues] = await Promise.all([
    db.technicalIssue.count({ where }),
    db.technicalIssue.findMany({
      where,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: limit,
      select: {
        id: true,
        summary: true,
        note: true,
        executionStatus: true,
        serviceCatalogId: true,
        customerOrderItem: {
          select: { order: { select: { id: true, refNo: true } } },
        },
        serviceRequest: {
          select: {
            id: true,
            refNo: true,
            orderItemId: true,
            orderItem: {
              select: {
                title: true,
                serviceCatalogId: true,
                sourceTechnicalIssueId: true,
              },
            },
            technicalIssue: {
              orderBy: [{ createdAt: "asc" }, { id: "asc" }],
              take: 1,
              select: { id: true },
            },
          },
        },
      },
    }),
  ]);
  return {
    total,
    items: issues.map(
      (i) =>
        ({
          id: i.id,
          title: i.summary || i.note || "Công việc kỹ thuật",
          status: i.executionStatus,
          serviceRequestId: i.serviceRequest.id,
          serviceRefNo: i.serviceRequest.refNo,
          billing:
            i.serviceRequest.orderItem?.sourceTechnicalIssueId === i.id ||
            (!i.customerOrderItem &&
              i.serviceRequest.orderItem?.title === i.summary &&
              i.serviceRequest.orderItem?.serviceCatalogId ===
                i.serviceCatalogId &&
              i.serviceRequest.technicalIssue[0]?.id === i.id)
              ? "INCLUDED"
              : i.customerOrderItem
                ? "ADDED"
                : "PENDING",
          chargeOrderId: i.customerOrderItem?.order.id ?? null,
          chargeOrderRef: i.customerOrderItem?.order.refNo ?? null,
        }) satisfies OrderTechnicalIssue,
    ),
  };
}
