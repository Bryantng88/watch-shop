/* eslint-disable @typescript-eslint/no-require-imports -- Disposable loopback DB; actual order/payment commands with recorded event delivery. */
const assert = require("node:assert/strict"),
  path = require("node:path"),
  vm = require("node:vm");
const { PrismaClient } = require("@prisma/client"),
  esbuild = require("esbuild");
(async () => {
  const url = new URL(process.env.DATABASE_URL || "http://invalid");
  assert(
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
      url.pathname === "/source_payments_test",
    "Only disposable loopback source_payments_test allowed",
  );
  const db = new PrismaClient(),
    events = [],
    root = path.resolve(__dirname, "..");
  try {
    const built = await esbuild.build({
      stdin: {
        resolveDir: root,
        loader: "ts",
        contents: `export * from './src/domains/order/server/write/order-price.service';export {completePayment,createPayment} from './src/domains/payment/server/payment.core';`,
      },
      bundle: true,
      platform: "node",
      format: "cjs",
      packages: "external",
      write: false,
      plugins: [
        {
          name: "recording-ports",
          setup(b) {
            b.onResolve({ filter: /^@\/server\/db\/client$/ }, () => ({
              path: "db",
              namespace: "fixture",
            }));
            b.onResolve(
              { filter: /^@\/domains\/event\/server\/business-event.service$/ },
              () => ({ path: "event", namespace: "fixture" }),
            );
            b.onResolve({ filter: /^@\/domains\/event\/delivery$/ }, () => ({
              path: "delivery",
              namespace: "fixture",
            }));
            b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({
              contents:
                a.path === "db"
                  ? "export const prisma=globalThis.__db;export const dbOrTx=x=>x;"
                  : a.path === "delivery"
                    ? "export const processBusinessEventOperation=async()=>{};"
                    : `export const recordBusinessEvent=async(db,event)=>{globalThis.__events.push(event);return {projectionDeliveryKey:'fixture-'+globalThis.__events.length}};`,
            }));
          },
        },
      ],
    });
    const mod = { exports: {} };
    vm.runInNewContext(built.outputFiles[0].text, {
      module: mod,
      exports: mod.exports,
      require,
      __db: db,
      __events: events,
      console,
      Date,
      Buffer,
      setTimeout,
      clearTimeout,
      process,
    });
    const api = mod.exports;
    if (process.env.SOURCE_PAYMENTS_BUNDLE_ONLY) {
      console.log("Actual command bundle loaded");
      return;
    }
    async function order(status = "POSTED", hasShipment = true) {
      return db.order.create({
        data: {
          shipPhone: "fixture",
          shipAddress: "",
          shipCity: "",
          subtotal: 1000000,
          hasShipment,
          status,
          orderItem: {
            create: {
              kind: "PRODUCT",
              productType: "WATCH",
              title: "Fixture watch",
              quantity: 1,
              listPrice: 1000000,
              unitPriceAgreed: 1000000,
              subtotal: 1000000,
            },
          },
        },
        include: { orderItem: true },
      });
    }
    async function payment(o, amount, status = "UNPAID") {
      return db.payment.create({
        data: {
          order_id: o.id,
          amount,
          currency: "VND",
          type: "ORDER",
          direction: "IN",
          purpose: "ORDER_FULL",
          method: "CASH",
          status,
        },
      });
    }
    async function change(o, price, stamp) {
      const current = await db.order.findUniqueOrThrow({ where: { id: o.id } });
      return api.changeOrderPrices(
        o.id,
        {
          updatedAt: stamp || current.updatedAt.toISOString(),
          items: [{ id: o.orderItem[0].id, price }],
        },
        "fixture-user",
      );
    }
    const o = await order();
    const paid = await payment(o, 300000, "PAID");
    const due = await payment(o, 700000);
    await change(o, 1200000);
    assert.equal(
      Number(
        (await db.order.findUniqueOrThrow({ where: { id: o.id } })).subtotal,
      ),
      1200000,
    );
    assert.equal(
      Number(
        (await db.payment.findUniqueOrThrow({ where: { id: due.id } })).amount,
      ),
      900000,
    );
    assert.equal(
      Number(
        (await db.payment.findUniqueOrThrow({ where: { id: paid.id } })).amount,
      ),
      300000,
    );
    await assert.rejects(() =>
      api.completePayment({ paymentId: due.id, expectedAmount: 700000 }),
    );
    const before = await db.order.findUniqueOrThrow({ where: { id: o.id } });
    await assert.rejects(() => change(o, 200000));
    assert.equal(
      Number(
        (await db.order.findUniqueOrThrow({ where: { id: o.id } })).subtotal,
      ),
      1200000,
    );
    await assert.rejects(() => change(o, 1300000, "2020-01-01T00:00:00.000Z"));
    await assert.rejects(() =>
      api.changeOrderPrices(
        o.id,
        {
          updatedAt: before.updatedAt.toISOString(),
          items: [{ id: "foreign-item", price: 500000 }],
        },
        "fixture-user",
      ),
    );
    await api.completePayment({
      paymentId: due.id,
      actorUserId: "fixture-user",
    });
    const settled = await db.payment.findUniqueOrThrow({
      where: { id: due.id },
    });
    assert.equal(settled.status, "PAID");
    await assert.rejects(() => api.completePayment({ paymentId: due.id }));
    const capped = await order();
    await db.order.update({
      where: { id: capped.id },
      data: { depositRequired: 900000 },
    });
    await change(capped, 500000);
    assert.equal(
      Number(
        (await db.order.findUniqueOrThrow({ where: { id: capped.id } }))
          .depositRequired,
      ),
      500000,
    );
    const cod = await order();
    await db.order.update({
      where: { id: cod.id },
      data: { paymentMethod: "COD" },
    });
    await db.shipment.create({
      data: {
        orderId: cod.id,
        status: "SHIPPED",
        trackingCode: "fixture-tracking",
      },
    });
    await assert.rejects(() => change(cod, 2000000));
    const collectedOrder = await order();
    const collected = await payment(collectedOrder, 1000000, "COLLECTED");
    await assert.rejects(() =>
      api.completePayment({ paymentId: collected.id }),
    );
    const concurrent = await order();
    const cp = await payment(concurrent, 1000000);
    const outcomes = await Promise.allSettled([
      api.completePayment({ paymentId: cp.id }),
      api.completePayment({ paymentId: cp.id }),
    ]);
    assert.equal(outcomes.filter((x) => x.status === "fulfilled").length, 1);
    const instant = await order("POSTED", false);
    const result = await api.createPayment({
      ownerType: "ORDER",
      ownerId: instant.id,
      amount: 1000000,
      method: "CASH",
      markPaidNow: true,
    });
    assert.equal(result.status, "PAID");
    assert.equal(
      (await db.order.findUniqueOrThrow({ where: { id: instant.id } })).status,
      "COMPLETED",
    );
    assert(
      events.some(
        (x) => x.eventKey === "payment.paid" && x.targetId === result.id,
      ),
    );
    for (const status of ["COMPLETED", "CANCELLED", "RETURNING", "RETURNED"]) {
      const locked = await order(status);
      await assert.rejects(() => change(locked, 2000000));
    }
    const draft = await order("DRAFT");
    await change(draft, 900000);
    assert.equal(await db.payment.count({ where: { order_id: draft.id } }), 0);
    assert.equal(
      (await db.order.findUniqueOrThrow({ where: { id: draft.id } })).status,
      "DRAFT",
    );
    const vendor = await db.vendor.create({
      data: { name: "Source-payment fixture vendor" },
    });
    const acq = await db.acquisition.create({
      data: {
        vendorId: vendor.id,
        type: "PURCHASE",
        acquiredAt: new Date(),
        totalAmount: 500000,
        currency: "VND",
        accquisitionStt: "POSTED",
      },
    });
    const expense = await db.payment.create({
      data: {
        acquisition_id: acq.id,
        type: "ACQUISITION",
        purpose: "ACQUISITION_FULL",
        direction: "OUT",
        method: "CASH",
        amount: 500000,
        currency: "VND",
        status: "UNPAID",
      },
    });
    await api.completePayment({ paymentId: expense.id });
    assert.equal(
      (await db.payment.findUniqueOrThrow({ where: { id: expense.id } }))
        .status,
      "PAID",
    );
    assert(
      events.some(
        (x) =>
          x.eventKey === "order.updated" &&
          x.payload.source === "ORDER_PRICE_CHANGE" &&
          x.actorUserId === "fixture-user",
      ),
    );
    console.log(
      "PASS real PostgreSQL: repricing partial receipts, unpaid synchronization, below-paid rollback, stale/foreign IDs, terminal locks, draft lifecycle, double-completion race, instant collection settlement and acquisition disbursement.",
    );
  } finally {
    await db.$disconnect();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
