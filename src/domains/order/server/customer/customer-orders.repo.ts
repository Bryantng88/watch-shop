import type { DirectoryView } from "@/domains/contacts/shared/contact-directory";
import type { DB } from "@/server/db/client";

/** Canonical customer IDs only: shared phones and names are not identity links. */
export async function customerOrderCounts(db: DB, customerIds: string[]) {
  if (!customerIds.length) return new Map<string, number>();
  const rows = await db.order.groupBy({by: ["customerId"], where: {customerId: {in: customerIds}}, _count: {_all: true}});
  return new Map(rows.flatMap(row => row.customerId ? [[row.customerId, row._count._all] as const] : []));
}

/** Same scope for count and value, including drafts/cancellations; never paid revenue. */
export async function customerOrderSummaries(db: DB, customerIds: string[]) {
  if (!customerIds.length) return new Map<string, {orderCount: number; totalOrderValue: number}>();
  const rows = await db.order.groupBy({by: ["customerId"], where: {customerId: {in: customerIds}}, _count: {_all: true}, _sum: {subtotal: true}});
  return new Map(rows.flatMap(row => row.customerId ? [[row.customerId, {orderCount: row._count._all, totalOrderValue: Number(row._sum.subtotal ?? 0)}] as const] : []));
}

export async function customerOrdersRepo(db: DB, customerId: string, page: number, pageSize: number, view:DirectoryView="all") {
  const where = {customerId,...(view==="completed"?{status:"COMPLETED" as const}:view==="open"?{status:{notIn:["COMPLETED" as const,"CANCELLED" as const]}}:{})};
  const [customer, counts, items] = await Promise.all([
    db.customer.findUnique({where: {id: customerId}, select: {id: true}}),
    db.order.groupBy({by: ["status"], where, _count: {_all: true}, _sum: {subtotal: true}}),
    db.order.findMany({where, orderBy: [{createdAt: "desc"}, {id: "desc"}], skip: (page - 1) * pageSize, take: pageSize,
      select: {id: true, refNo: true, createdAt: true, status: true, subtotal: true,
        _count: {select: {orderItem: true}},
        orderItem: {orderBy: [{createdAt: "asc"}, {id: "asc"}], take: 5,
          select: {id: true, title: true, quantity: true, unitPriceAgreed: true, subtotal: true, product: {select: {sku: true}}}},
      },
    }),
  ]);
  return {customer, counts, items};
}
