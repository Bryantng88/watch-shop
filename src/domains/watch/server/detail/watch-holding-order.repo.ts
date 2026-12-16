import type { DB } from "@/server/db/client";
import { ORDER_ACTIVE_HOLD_STATUSES } from "@/domains/order/shared/order-status";

/** Read the current reservation only; never initialize or change inventory cycles. */
export async function findWatchHoldingOrder(db: DB, productId: string, inventoryCycleId: string | null | undefined) {
  const item = await db.orderItem.findFirst({
    where: {
      productId,
      inventoryCycleId: inventoryCycleId ?? null,
      order: { status: { in: [...ORDER_ACTIVE_HOLD_STATUSES] } },
    },
    orderBy: [{ order: { updatedAt: "desc" } }, { id: "asc" }],
    select: { order: { select: { id: true, refNo: true } } },
  });
  return item?.order ? { id: item.order.id, refNo: item.order.refNo || item.order.id } : null;
}
