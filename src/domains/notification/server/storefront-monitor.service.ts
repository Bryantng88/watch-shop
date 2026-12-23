import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma, type DB } from "@/server/db/client";
import { adminWorkRecipients } from "./admin-work-recipients";
import { advanceStorefrontMonitor, storefrontSamplesSchema, type StorefrontTransition } from "./storefront-monitor-state";

const key = "STOREFRONT_AVAILABILITY_MONITOR";
const stateSchema = z.object({ lastSampleAt: z.string().datetime(), failures: z.number().int().min(0).max(2), healthy: z.number().int().min(0).max(2), firstFailureAt: z.string().datetime().nullable(), incidentId: z.string().nullable() });

async function queueTransition(db: DB, event: StorefrontTransition) {
  const users = await adminWorkRecipients(db);
  const title = event.kind === "FAILED" ? "Website đang lỗi hoặc phản hồi chậm" : "Website đã phục hồi";
  const observed = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" }).format(new Date(event.sample.observedAt));
  const detail = event.sample.results.map(row => `${row.path === "/" ? "Trang chủ" : "Sản phẩm"}: ${row.applicationError ? "lỗi ứng dụng" : row.status || "timeout"} · ${(row.milliseconds / 1_000).toFixed(1)}s`).join("; ");
  const message = `${observed} · ${detail}. ${event.kind === "FAILED" ? "Hai lần kiểm tra liên tiếp không đạt. Cần kiểm tra máy chủ và kết nối DB." : "Hai lần kiểm tra liên tiếp đã ổn định."}`;
  for (const userId of users) {
    const dedupeKey = `system:storefront:${event.incidentId}:${event.kind}:${userId}`;
    await db.notification.upsert({ where: { dedupeKey }, update: {}, create: {
      id: randomUUID(), userId, dedupeKey, type: `SYSTEM_STOREFRONT_${event.kind}`, title, message,
      priority: event.kind === "FAILED" ? "HIGH" : "NORMAL",
      metadata: { route: "/admin/system/health", incidentId: event.incidentId, adminOnly: true, monitor: "storefront", observedAt: event.sample.observedAt },
    } });
    const subscriptions = await db.benPushSubscription.findMany({ where: { userId } });
    await db.workPushDelivery.createMany({ data: subscriptions.map(subscription => ({ notificationKey: dedupeKey, userId, kind: "SYSTEM_STOREFRONT", route: "/admin/system/health", endpoint: subscription.endpoint, subscriptionVersion: subscription.updatedAt })), skipDuplicates: true });
  }
}

// Existing internal-job authentication is checked by the route. State, web
// inbox and durable Ben push commit together; no network work inside tx.
export async function recordStorefrontSamples(raw: unknown, now = new Date()) {
  const samples = storefrontSamplesSchema.parse(raw).sort((a, b) => a.observedAt.localeCompare(b.observedAt));
  if (samples.some(sample => Date.parse(sample.observedAt) > now.getTime() + 120_000 || Date.parse(sample.observedAt) < now.getTime() - 86_400_000)) throw new Error("Invalid monitor observation time");
  if (!samples.length) return;
  await prisma.$transaction(async tx => {
    await tx.systemJobControl.upsert({ where: { key }, update: {}, create: { key, label: "Giám sát khả dụng website", enabled: true } });
    await tx.$queryRaw`SELECT "key" FROM "SystemJobControl" WHERE "key"=${key} FOR UPDATE`;
    const control = await tx.systemJobControl.findUniqueOrThrow({ where: { key } });
    if (!control.enabled) return;
    const parsed = stateSchema.safeParse(control.metadata);
    let state = parsed.success ? parsed.data : null;
    for (const sample of samples) {
      const next = advanceStorefrontMonitor(state, sample, randomUUID());
      state = next.state;
      if (next.event) await queueTransition(tx, next.event);
    }
    if (state) await tx.systemJobControl.update({ where: { key }, data: { metadata: state, updatedAt: now } });
  }, { maxWait: 1_000, timeout: 5_000 });
}
