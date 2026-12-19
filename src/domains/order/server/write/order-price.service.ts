import { Prisma } from "@prisma/client";
import { prisma } from "@/server/db/client";
import { recordOrderMutation } from "../events/order-business-event.emitter";
import { processBusinessEventOperation } from "@/domains/event/delivery";
import {
  syncOrderPricePaymentsTx,
  recordPaymentMutations,
  getPaymentSummaryTx,
} from "@/domains/payment/server";
import { reconcileOrderSettlementTx } from "../order-completion.service";
import {
  orderPriceChangeInput,
  canChangeOrderPrices,
} from "../../shared/order-price-change";
import { orderPriceSnapshot } from "./order-price.repo";

export async function changeOrderPrices(
  orderId: string,
  raw: unknown,
  actorUserId: string,
) {
  const input = orderPriceChangeInput.parse(raw);
  const result = await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Order" WHERE id=${orderId} FOR UPDATE`;
      const order = await orderPriceSnapshot(tx, orderId);
      if (!order || !canChangeOrderPrices(order.status))
        throw new Error("Chỉ sửa giá khi đơn chưa hoàn tất hoặc hủy/trả hàng.");
      if (order.updatedAt.toISOString() !== input.updatedAt)
        throw new Error("Đơn đã thay đổi. Vui lòng tải lại trước khi sửa giá.");
      if (
        order.paymentMethod === "COD" &&
        order.shipments.some(
          (shipment) => shipment.externalOrderCode || shipment.trackingCode,
        )
      )
        throw new Error(
          "Đơn COD đã gửi hãng vận chuyển. Cần xử lý vận đơn trước khi đổi số tiền hãng thu hộ.",
        );
      const proposed = new Map(
        input.items.map((item) => [item.id, item.price]),
      );
      if (
        input.items.some(
          (item) =>
            !order.orderItem.some(
              (row) => row.id === item.id && row.kind === "PRODUCT",
            ),
        )
      )
        throw new Error(
          "Chỉ sửa giá dòng sản phẩm thuộc đơn này. Giá dịch vụ xử lý tại nghiệp vụ dịch vụ.",
        );
      const changed = order.orderItem.filter(
        (item) =>
          proposed.has(item.id) &&
          !item.unitPriceAgreed.equals(proposed.get(item.id)!),
      );
      if (!changed.length) return { events: [] as string[], orderId };
      const subtotal = order.orderItem.reduce(
        (sum, item) =>
          sum.plus(
            proposed.has(item.id)
              ? new Prisma.Decimal(proposed.get(item.id)!).mul(item.quantity)
              : item.subtotal,
          ),
        new Prisma.Decimal(0),
      );
      if (subtotal.greaterThan(9999999999.99))
        throw new Error("Tổng đơn vượt giới hạn cho phép.");
      for (const item of changed)
        await tx.orderItem.update({
          where: { id: item.id },
          data: {
            unitPriceAgreed: proposed.get(item.id)!,
            subtotal: new Prisma.Decimal(proposed.get(item.id)!).mul(
              item.quantity,
            ),
          },
        });
      await tx.order.update({
        where: { id: orderId },
        data: {
          subtotal,
          depositRequired:
            order.depositRequired && order.depositRequired.greaterThan(subtotal)
              ? subtotal
              : undefined,
          updatedAt: new Date(),
        },
      });
      const mutations = await syncOrderPricePaymentsTx(tx, {
        orderId,
        total: subtotal.toNumber(),
        createRemainder: order.status !== "DRAFT",
      });
      const summary = await getPaymentSummaryTx(tx, "ORDER", orderId);
      // Drafts retain their ordinary approval flow; other states use the existing settlement gate.
      if (order.status !== "DRAFT")
        await reconcileOrderSettlementTx(tx, orderId, {
          totalDue: summary.totalDue,
          paidTotal: summary.paidTotal,
          collectedTotal: summary.collectedTotal,
          depositPaid: summary.paidTotal + summary.collectedTotal,
        });
      const audit = changed
        .map(
          (item) =>
            `${item.title}: ${item.unitPriceAgreed.toString()} → ${proposed.get(item.id)}`,
        )
        .join("; ");
      const event = await recordOrderMutation(tx, {
        eventKey: "order.updated",
        orderId,
        refNo: order.refNo,
        actorUserId,
        source: "ORDER_PRICE_CHANGE",
        note: audit,
      });
      const paymentEvents = await recordPaymentMutations(tx, mutations, {
        actorUserId,
      });
      return {
        orderId,
        events: [event, ...paymentEvents].map(
          (event) => event.projectionDeliveryKey,
        ),
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      timeout: 20000,
    },
  );
  for (const key of result.events) await processBusinessEventOperation(key);
  return { ok: true, orderId };
}
