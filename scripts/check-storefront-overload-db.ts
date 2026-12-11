import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { NextRequest } from "next/server";
import { ingestStorefrontAnalytics } from "../src/domains/analytics/storefront/storefront-analytics.server";
import { prisma } from "../src/server/db/client";

// This script writes synthetic telemetry ONLY to the disposable CI database.
async function main() {
const url = new URL(process.env.DATABASE_URL || "http://invalid");
assert.ok(["127.0.0.1", "localhost"].includes(url.hostname) && url.pathname === "/storefront_overload_test", "Requires isolated localhost storefront_overload_test database");
process.env.STOREFRONT_ANALYTICS_SALT = "overload-ci-only";
const blocker = new PrismaClient();
const agent = `overload-fixture-${randomUUID()}`;
const fingerprint = createHash("sha256").update(`overload-ci-only:192.0.2.10|${agent}`).digest("hex");
const request = new NextRequest("https://fixture.test/api/analytics/events", { headers: { "user-agent": agent, "x-real-ip": "192.0.2.10" } });
const payload = { events: [{ eventId: randomUUID(), eventName: "session_started", occurredAt: new Date().toISOString(), path: "/", context: { anonymousId: randomUUID(), sessionId: randomUUID() } }] };
let release!: () => void;
let held!: () => void;
const ready = new Promise<void>(resolve => { held = resolve; });
const unlocked = new Promise<void>(resolve => { release = resolve; });
const lock = blocker.$transaction(async tx => {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`analytics-rate:${fingerprint}`}, 0))::text`;
  held();
  await unlocked;
}, { timeout: 15_000 });

try {
  await Promise.race([ready, lock]);
  const start = Date.now();
  await assert.rejects(ingestStorefrontAnalytics(payload, request), /STOREFRONT_ANALYTICS_RATE_LIMITED/);
  assert.ok(Date.now() - start < 2_000, "A competing instance must not wait for the advisory lock");
  release();
  await lock;
  await ingestStorefrontAnalytics(payload, request);
  await ingestStorefrontAnalytics(payload, request);
  assert.equal(await prisma.storefrontAnalyticsEvent.count({ where: { requestFingerprintHash: fingerprint } }), 1, "Duplicate event IDs must remain deduplicated");
  await prisma.storefrontAnalyticsEvent.createMany({ data: Array.from({ length: 119 }, () => ({ eventId: randomUUID(), eventName: "session_started", occurredAt: new Date(), anonymousIdHash: "fixture", sessionIdHash: "fixture", path: "/", requestFingerprintHash: fingerprint, deviceType: "human" })) });
  await assert.rejects(ingestStorefrontAnalytics({ events: [{ ...payload.events[0], eventId: randomUUID() }] }, request), /STOREFRONT_ANALYTICS_RATE_LIMITED/);
  console.log(JSON.stringify({ ok: true, competingLockRejected: true, deduplicated: true, quotaPreserved: true }));
} finally {
  release();
  await lock.catch(() => undefined);
  await prisma.storefrontAnalyticsEvent.deleteMany({ where: { requestFingerprintHash: fingerprint } });
  await Promise.all([blocker.$disconnect(), prisma.$disconnect()]);
}
}

main().catch(error => { console.error(error); process.exitCode = 1; });
