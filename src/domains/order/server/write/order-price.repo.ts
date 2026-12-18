import type { DB } from "@/server/db/client";

export async function orderPriceSnapshot(db: DB, orderId: string) {
  return db.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      refNo: true,
      status: true,
      updatedAt: true,
      paymentMethod: true,
      depositRequired: true,
      orderItem: {
        select: {
          id: true,
          kind: true,
          title: true,
          quantity: true,
          unitPriceAgreed: true,
          subtotal: true,
        },
      },
      shipments: {
        where: { status: { notIn: ["CANCELLED", "RETURNED"] } },
        select: { externalOrderCode: true, trackingCode: true },
      },
    },
  });
}
