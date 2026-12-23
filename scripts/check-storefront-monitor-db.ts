import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/server/db/client";
import { recordStorefrontSamples } from "../src/domains/notification/server/storefront-monitor.service";
import { runWorkPush } from "../src/domains/notification/server/work-push.service";
import { systemHealthOverview } from "../src/domains/system/server/system-health.service";
import { inboxDetail, inboxUnreadCount } from "../src/domains/notification/server/inbox.service";

async function main() {
  const url = new URL(process.env.DATABASE_URL || "http://invalid");
  assert.ok(["127.0.0.1", "localhost"].includes(url.hostname) && url.pathname === "/storefront_overload_test", "Requires isolated localhost storefront_overload_test database");
  const key = "STOREFRONT_AVAILABILITY_MONITOR";
  assert.equal(await prisma.systemJobControl.count({ where: { key } }), 0, "Requires a fresh monitor fixture");
  const suffix = randomUUID();
  const admin = await prisma.user.create({ data: { email: `monitor-admin-${suffix}@example.invalid`, roles: { connectOrCreate: { where: { name: "ADMIN" }, create: { name: "ADMIN" } } } } });
  const ordinary = await prisma.user.create({ data: { email: `monitor-user-${suffix}@example.invalid` } });
  const inactive = await prisma.user.create({ data: { email: `monitor-disabled-${suffix}@example.invalid`, isActive: false, roles: { connect: { name: "ADMIN" } } } });
  const ids = [admin.id, ordinary.id, inactive.id];
  const base = Date.now() - 8 * 60_000;
  const sample = (minute: number, status: number) => ({ observedAt: new Date(base + minute * 60_000).toISOString(), results: [{ path: "/", status, milliseconds: status === 200 ? 100 : 8_000 }, { path: "/products", status, milliseconds: status === 200 ? 100 : 8_000 }] });
  try {
    for (const userId of ids) await prisma.benPushSubscription.create({ data: { endpoint: `https://fcm.googleapis.com/fcm/send/monitor-${userId}`, userId, p256dh: "x".repeat(87), auth: "x".repeat(22) } });
    await recordStorefrontSamples([sample(0, 504)]);
    assert.equal(await prisma.notification.count({ where: { userId: { in: ids } } }), 0);
    await Promise.all([recordStorefrontSamples([sample(1, 504)]), recordStorefrontSamples([sample(1, 504)])]);
    const failed = await prisma.notification.findFirstOrThrow({ where: { userId: admin.id, type: "SYSTEM_STOREFRONT_FAILED" } });
    assert.equal(await prisma.notification.count({ where: { userId: { in: ids } } }), 1, "Only the active ADMIN receives the incident");
    assert.equal(await prisma.workPushDelivery.count({ where: { userId: { in: ids } } }), 1);
    await prisma.notification.update({ where: { id: failed.id }, data: { isRead: true } });
    await recordStorefrontSamples([sample(2, 504)]);
    assert.equal((await prisma.notification.findUniqueOrThrow({ where: { id: failed.id } })).isRead, true, "Retries must preserve read state");
    await recordStorefrontSamples([sample(3, 200), sample(4, 200)]);
    assert.equal(await prisma.notification.count({ where: { userId: admin.id, type: "SYSTEM_STOREFRONT_RECOVERED" } }), 1);
    const health = await systemHealthOverview({ id: admin.id, roles: ["ADMIN"], permissions: [] });
    assert.equal(health.activeCount, 0);
    assert.equal(health.resolvedCount, 1);
    assert.ok(health.incidents[0].events.some(event=>event.id===failed.id), "recovery preserves the original failure history in System");
    assert.equal(await inboxUnreadCount(admin.id), 0, "technical signals never inflate personal badges");
    await assert.rejects(inboxDetail({ id: admin.id, roles: ["ADMIN"], permissions: [] }, failed.id), /đã chuyển sang System/);
    process.env.BEN_PUSH_PUBLIC_KEY = "synthetic";
    process.env.BEN_PUSH_PRIVATE_KEY = "synthetic";
    process.env.BEN_PUSH_SUBJECT = "mailto:fixture@example.invalid";
    let pushes = 0;
    const fakeSend: Parameters<typeof runWorkPush>[1] = async (_subscription, payload) => {
      const body = JSON.parse(String(payload));
      assert.equal(body.kind, "SYSTEM_STOREFRONT");
      assert.equal(body.route, "/admin/system/health");
      assert.match(body.presentation.title, /Website/);
      assert.ok(body.presentation.body.length <= 220);
      pushes++;
      return { statusCode: 201, body: "", headers: {} };
    };
    await runWorkPush(new Date(), fakeSend);
    assert.equal(pushes, 1, "Quiet defaults push the incident; recovery remains available in System");
    await recordStorefrontSamples([sample(5, 504), sample(6, 504)]);
    await prisma.user.update({ where: { id: admin.id }, data: { roles: { set: [] } } });
    await runWorkPush(new Date(), fakeSend);
    assert.equal(pushes, 1, "Revoked ADMIN must not receive queued system push");
    await assert.rejects(systemHealthOverview({ id: admin.id, roles: [], permissions: [] }), /Forbidden/);
    console.log(JSON.stringify({ ok: true, adminOnly: true, concurrentDedupe: true, readStatePreserved: true, recovery: true, benPush: true, roleRevocation: true }));
  } finally {
    await prisma.workPushDelivery.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.systemJobControl.deleteMany({ where: { key } });
    await prisma.$disconnect();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
