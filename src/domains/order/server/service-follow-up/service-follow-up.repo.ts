import type { Prisma } from "@prisma/client";
import type { DB } from "@/server/db/client";

export const followUpOrderSelect = {
  id: true,
  refNo: true,
  customerId: true,
  customerName: true,
  shipPhone: true,
  shipAddress: true,
  shipCity: true,
  status: true,
  paymentStatus: true,
  subtotal: true,
  depositPaid: true,
  hasShipment: true,
  updatedAt: true,
  _count: { select: { Invoice: true, shipments: true } },
} satisfies Prisma.OrderSelect;
export const followUpItemSelect = {
  id: true,
  title: true,
  customerItemNote: true,
  productId: true,
  kind: true,
  serviceScope: true,
  quantity: true,
  sourceTechnicalIssueId: true,
  linkedOrderItemId: true,
  serviceCatalogId: true,
  order: { select: followUpOrderSelect },
} satisfies Prisma.OrderItemSelect;
export const followUpIssueSelect = {
  id: true,
  summary: true,
  note: true,
  executionStatus: true,
  serviceCatalogId: true,
  updatedAt: true,
  customerOrderItem: {
    select: {
      id: true,
      unitPriceAgreed: true,
      order: { select: { id: true, refNo: true, status: true } },
    },
  },
  serviceRequest: {
    select: {
      id: true,
      refNo: true,
      customerId: true,
      productId: true,
      orderItemId: true,
      status: true,
      updatedAt: true,
      orderItem: { select: followUpItemSelect },
      technicalIssue: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: 1,
        select: { id: true, summary: true, serviceCatalogId: true },
      },
    },
  },
} satisfies Prisma.TechnicalIssueSelect;
export type FollowUpIssue = Prisma.TechnicalIssueGetPayload<{
  select: typeof followUpIssueSelect;
}>;
export const readFollowUpIssue = (db: DB, id: string) =>
  db.technicalIssue.findUnique({ where: { id }, select: followUpIssueSelect });

export async function followUpCandidates(
  db: DB,
  issue: FollowUpIssue,
  query: string,
) {
  const sr = issue.serviceRequest;
  // No name/phone inference. Unidentified intake requires an explicit order reference.
  if (!sr.customerId && !sr.productId && !query) return [];
  return db.orderItem.findMany({
    where: {
      linkedOrderItemId: null,
      quantity: 1,
      OR: [
        { kind: "SERVICE", serviceScope: "CUSTOMER_OWNED" },
        {
          kind: "PRODUCT",
          ...(sr.productId
            ? { productId: sr.productId }
            : { id: "__no_product__" }),
        },
      ],
      ...(sr.customerId
        ? {
            order: {
              customerId: sr.customerId,
              ...(query
                ? { refNo: { contains: query, mode: "insensitive" as const } }
                : {}),
            },
          }
        : {
            order: {
              ...(query
                ? { refNo: { equals: query, mode: "insensitive" as const } }
                : {}),
            },
          }),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 20,
    select: followUpItemSelect,
  });
}
