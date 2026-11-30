/* eslint-disable @typescript-eslint/no-require-imports -- Isolated PostgreSQL integration fixture with event delivery replaced by a recording port. */
const assert = require("node:assert/strict"),
  path = require("node:path"),
  vm = require("node:vm");
const esbuild = require("esbuild"),
  { PrismaClient } = require("@prisma/client");
(async () => {
  const url = new URL(process.env.DATABASE_URL || "http://invalid");
  assert.ok(
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
      url.pathname === "/order_service_follow_up_test",
    "Only the disposable loopback follow-up fixture database is allowed",
  );
  const db = new PrismaClient(),
    events = [];
  const root = path.resolve(__dirname, "..");
  try {
    const result = await esbuild.build({
      stdin: {
        contents: `export * from './src/domains/order/server/service-follow-up/service-follow-up.service';export * from './src/domains/order/server/service-follow-up/order-technical-issues.repo';export * from './src/domains/service/server/service-request-from-order.service';`,
        resolveDir: root,
        loader: "ts",
      },
      bundle: true,
      platform: "node",
      format: "cjs",
      packages: "external",
      write: false,
      plugins: [
        {
          name: "ports",
          setup(b) {
            b.onResolve({ filter: /^@\/server\/db\/client$/ }, () => ({
              path: "db",
              namespace: "fixture",
            }));
            b.onResolve(
              {
                filter:
                  /order-business-event.emitter|^@\/domains\/event\/server\/business-event.service$/,
              },
              () => ({ path: "events", namespace: "fixture" }),
            );
            b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({
              contents:
                a.path === "db"
                  ? "export const prisma=globalThis.__db;"
                  : "export const recordOrderMutation=async(db,input)=>globalThis.__events.push(input);export const recordBusinessEvent=async()=>({ok:true});",
            }));
          },
        },
      ],
    });
    const mod = { exports: {} };
    vm.runInNewContext(result.outputFiles[0].text, {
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
    });
    const api = mod.exports;
    const customer = await db.customer.create({ data: { name: "Fixture A" } }),
      other = await db.customer.create({ data: { name: "Fixture B" } });
    const order = await db.order.create({
      data: {
        refNo: "OD-FIXTURE-A",
        customerId: customer.id,
        customerName: customer.name,
        shipPhone: "fixture",
        shipAddress: "",
        shipCity: "",
        subtotal: 160000,
        hasShipment: false,
        status: "PROCESSING",
        orderItem: {
          create: {
            kind: "SERVICE",
            title: "Thay pin",
            listPrice: 160000,
            unitPriceAgreed: 160000,
            quantity: 1,
            subtotal: 160000,
            serviceScope: "CUSTOMER_OWNED",
            customerItemNote: "Đồng hồ khách A",
          },
        },
      },
      include: { orderItem: true },
    });
    const sr = await db.serviceRequest.create({
      data: {
        refNo: "SR-FIXTURE-A",
        orderItemId: order.orderItem[0].id,
        customerId: customer.id,
        status: "IN_PROGRESS",
        scope: "CUSTOMER_OWNED",
      },
    });
    const assessment = await db.technicalAssessment.create({
      data: { serviceRequestId: sr.id, status: "DRAFT" },
    });
    let tick = 0;
    const makeIssue = (summary, status = "OPEN") =>
      db.technicalIssue.create({
        data: {
          assessmentId: assessment.id,
          serviceRequestId: sr.id,
          summary,
          executionStatus: status,
          openedAt: new Date(),
          createdAt: new Date(Date.now() + tick++ * 1000),
          ...(status === "DONE"
            ? { completedAt: new Date(), actualCost: 35000 }
            : {}),
        },
      });
    const initial = await makeIssue("Thay pin", "DONE");
    const wash = await makeIssue("Vệ sinh vỏ", "DONE");
    const lock = await makeIssue("Sửa khóa");
    assert.equal(
      (await api.getServiceFollowUp(initial.id, "", db)).issue.billing,
      "INCLUDED",
    );
    const before = await api.getServiceFollowUp(wash.id, "", db);
    assert.equal(before.issue.billing, "PENDING");
    assert.equal(before.order.id, order.id);
    assert.equal(before.mode, "APPEND");
    const snapshot = await db.technicalIssue.findUnique({
      where: { id: wash.id },
    });
    await assert.rejects(
      api.executeServiceFollowUp(
        wash.id,
        {
          action: "CHARGE",
          version: before.version,
          price: 100000,
          confirmed: false,
        },
        "actor",
      ),
      /Xác nhận/,
    );
    await assert.rejects(
      api.executeServiceFollowUp(
        wash.id,
        { action: "CHARGE", version: "stale", price: 100000, confirmed: true },
        "actor",
      ),
      /thay đổi/,
    );
    await api.executeServiceFollowUp(
      wash.id,
      {
        action: "CHARGE",
        version: before.version,
        price: 100000,
        confirmed: true,
      },
      "actor",
    );
    assert.equal(
      Number((await db.order.findUnique({ where: { id: order.id } })).subtotal),
      260000,
    );
    assert.deepEqual(
      await db.technicalIssue.findUnique({ where: { id: wash.id } }),
      snapshot,
      "completed TI and internal actual cost must remain unchanged",
    );
    const retry = await api.executeServiceFollowUp(
      wash.id,
      {
        action: "CHARGE",
        version: before.version,
        price: 100000,
        confirmed: true,
      },
      "actor",
    );
    assert.equal(retry.alreadyAdded, true);
    assert.equal(
      await db.orderItem.count({ where: { sourceTechnicalIssueId: wash.id } }),
      1,
    );
    const current = await api.getServiceFollowUp(lock.id, "", db);
    assert.equal(
      current.issue.billing,
      "PENDING",
      "new TI inherits source SR order without completing or charging it",
    );
    const race = await Promise.allSettled(
      [1, 2].map(() =>
        api.executeServiceFollowUp(
          lock.id,
          {
            action: "CHARGE",
            version: current.version,
            price: 50000,
            confirmed: true,
          },
          "actor",
        ),
      ),
    );
    assert.ok(race.some((r) => r.status === "fulfilled"));
    assert.equal(
      await db.orderItem.count({ where: { sourceTechnicalIssueId: lock.id } }),
      1,
    );
    assert.equal(
      Number((await db.order.findUnique({ where: { id: order.id } })).subtotal),
      310000,
    );
    const relations = await api.getOrderTechnicalIssues(db, order.id);
    assert.equal(relations.total, 3);
    assert.equal(
      relations.items.find((i) => i.id === wash.id).billing,
      "ADDED",
    );
    assert.doesNotMatch(
      JSON.stringify(relations),
      /actualCost|35000|estimatedCost/,
    );
    await assert.rejects(
      api.executeServiceFollowUp(
        initial.id,
        {
          action: "CHARGE",
          version: (await api.getServiceFollowUp(initial.id, "", db)).version,
          price: 100,
          confirmed: true,
        },
        "actor",
      ),
      /ban đầu/,
    );
    // Paid parent uses a separate draft; original totals and status do not change.
    await db.order.update({
      where: { id: order.id },
      data: { paymentStatus: "PAID", status: "COMPLETED" },
    });
    const extra = await makeIssue("Sửa khóa phát sinh sau chốt", "DONE");
    const paid = await api.getServiceFollowUp(extra.id, "", db);
    assert.equal(paid.mode, "SUPPLEMENT");
    await assert.rejects(
      api.executeServiceFollowUp(
        extra.id,
        {
          action: "CHARGE",
          version: paid.version,
          price: 80000,
          confirmed: true,
        },
        "actor",
      ),
      /quyền tạo/,
    );
    const supplement = await api.executeServiceFollowUp(
      extra.id,
      {
        action: "CHARGE",
        version: paid.version,
        price: 80000,
        confirmed: true,
      },
      "actor",
      {},
      true,
    );
    assert.notEqual(supplement.orderId, order.id);
    const extraOrder = await db.order.findUnique({
      where: { id: supplement.orderId },
      include: { orderItem: true },
    });
    assert.equal(extraOrder.status, "DRAFT");
    assert.equal(Number(extraOrder.subtotal), 80000);
    assert.equal(extraOrder.customerId, customer.id);
    assert.equal(
      extraOrder.orderItem[0].linkedOrderItemId,
      order.orderItem[0].id,
    );
    assert.equal(extraOrder.orderItem[0].sourceTechnicalIssueId, extra.id);
    assert.equal(
      Number((await db.order.findUnique({ where: { id: order.id } })).subtotal),
      310000,
    );
    const tiCount = await db.technicalIssue.count();
    await db.$transaction((tx) =>
      api.createFromOrderTx(tx, {
        id: extraOrder.id,
        items: extraOrder.orderItem,
      }),
    );
    assert.equal(
      await db.technicalIssue.count(),
      tiCount,
      "posting/reconciling a charge must not execute the same technical work again",
    );
    // Original intake pointer must not exclude the parent from manual linkage.
    await db.orderItem.update({
      where: { id: order.orderItem[0].id },
      data: { sourceTechnicalIssueId: initial.id },
    });
    // Manual linkage of a completed standalone SR includes all its sibling TIs.
    const standalone = await db.serviceRequest.create({
        data: {
          refNo: "SR-STANDALONE",
          customerId: customer.id,
          status: "COMPLETED",
        },
      }),
      a2 = await db.technicalAssessment.create({
        data: { serviceRequestId: standalone.id },
      });
    const orphan = await db.technicalIssue.create({
      data: {
        serviceRequestId: standalone.id,
        assessmentId: a2.id,
        summary: "TI đã xong chưa liên kết",
        executionStatus: "DONE",
        completedAt: new Date(),
        openedAt: new Date(),
      },
    });
    const o = await api.getServiceFollowUp(orphan.id, "", db);
    assert.ok(o.candidates.some((i) => i.id === order.orderItem[0].id));
    const wrong = await db.order.create({
      data: {
        refNo: "OD-FIXTURE-B",
        customerId: other.id,
        shipPhone: "fixture",
        shipAddress: "",
        shipCity: "",
        subtotal: 1,
        hasShipment: false,
        orderItem: {
          create: {
            kind: "SERVICE",
            title: "Other",
            listPrice: 1,
            unitPriceAgreed: 1,
            quantity: 1,
            subtotal: 1,
            serviceScope: "CUSTOMER_OWNED",
          },
        },
      },
      include: { orderItem: true },
    });
    await assert.rejects(
      api.executeServiceFollowUp(
        orphan.id,
        {
          action: "LINK",
          orderItemId: wrong.orderItem[0].id,
          version: o.version,
        },
        "actor",
      ),
      /khớp/,
    );
    await api.executeServiceFollowUp(
      orphan.id,
      {
        action: "LINK",
        orderItemId: order.orderItem[0].id,
        version: o.version,
      },
      "actor",
    );
    assert.equal(
      (await db.technicalIssue.findUnique({ where: { id: orphan.id } }))
        .executionStatus,
      "DONE",
    );
    assert.equal(
      (await api.getServiceFollowUp(orphan.id, "", db)).order.id,
      order.id,
    );
    assert.ok(events.some((e) => e.source === "ORDER_SERVICE_FOLLOW_UP"));
    console.log(
      "PASS real PostgreSQL: completed TI linkage, inherited order context, stale and invalid confirmation, exact customer identity, single charge under retries/concurrency, paid-parent supplement, no duplicate technical intake, allowlisted TI reads and unchanged internal costs/statuses.",
    );
  } finally {
    await db.$disconnect();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
