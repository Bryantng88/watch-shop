import type { DirectoryView } from "@/domains/contacts/shared/contact-directory";
import { Prisma } from "@prisma/client";
import { prisma, type DB } from "@/server/db/client";
import type { CustomerOrderPage } from "../../shared/customer-orders";
import { getOrderTechnicalIssues } from "../service-follow-up/order-technical-issues.repo";
import { customerOrdersRepo } from "./customer-orders.repo";

/** A bounded customer relationship history, not a replacement for Order reporting. */
export async function getCustomerOrders(customerId: string, page: number, db: DB = prisma, view:DirectoryView="all", includeTechnicalIssues=false): Promise<CustomerOrderPage | null> {
  const pageSize = 10;
  const read = async (tx: DB) => {
    const result = await customerOrdersRepo(tx, customerId, page, pageSize,view);
    if (!result.customer) return null;
    const technical = includeTechnicalIssues ? new Map(await Promise.all(result.items.map(async order => [order.id, await getOrderTechnicalIssues(tx,order.id,8)] as const))) : null;
    return {
      page, pageSize,
      total: result.counts.reduce((sum, row) => sum + row._count._all, 0),
      totalValue: result.counts.reduce((sum, row) => sum + Number(row._sum.subtotal ?? 0), 0),
      completed: result.counts.find(row => row.status === "COMPLETED")?._count._all ?? 0,
      cancelled: result.counts.find(row => row.status === "CANCELLED")?._count._all ?? 0,
      items: result.items.map(order => ({id: order.id, refNo: order.refNo, createdAt: order.createdAt.toISOString(), status: order.status,
        // Order detail and list use subtotal as the canonical order total.
        ...(technical ? {technicalIssues:technical.get(order.id)} : {}),
        total: Number(order.subtotal), itemCount: order._count.orderItem,
        items: order.orderItem.map(item => ({id: item.id, title: item.title, sku: item.product?.sku ?? null, quantity: item.quantity,
          unitPrice: Number(item.unitPriceAgreed), subtotal: Number(item.subtotal)})),
      })),
    };
  };
  return db === prisma ? prisma.$transaction(read, {isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead}) : read(db);
}
