import { Prisma } from "@prisma/client";
import { MEDIA_ACTIONABLE_EVENTS, mediaInboxRecipients } from "./media-inbox-policy";

type MediaEvent = { id: string; eventKey: string; targetType: string; targetId: string; actorUserId?: string | null; metadataJson?: Prisma.JsonValue | null };

export async function queueMediaInbox(db: Prisma.TransactionClient, event: MediaEvent) {
  const policy = MEDIA_ACTIONABLE_EVENTS[event.eventKey];
  if (!policy || event.targetType !== "WATCH") return 0;
  const watch = await db.watch.findUnique({ where: { id: event.targetId }, select: { productId: true, product: { select: { title: true } } } });
  if (!watch) return 0;
  const bindings = await db.taskExecution.findMany({
    where: { targetType: "WATCH", targetId: event.targetId, actionType: { not: "CANCELLED" }, taskItem: { status: { notIn: ["DONE", "CANCELLED"] }, note: { contains: `workTypeKey: ${policy.workType}`, mode: "insensitive" } } },
    select: { taskItem: { select: { assignedToUserId: true, task: { select: { assignedToUserId: true } } } } },
  });
  const assignedIds = bindings.flatMap(binding => [binding.taskItem?.assignedToUserId, binding.taskItem?.task?.assignedToUserId]).filter((id): id is string => Boolean(id));
  const users = await db.user.findMany({ where: { isActive: true }, select: { id: true, roles: { select: { name: true, permissions: { select: { code: true } } } } } });
  const recipients = mediaInboxRecipients(users.map(user => ({ id: user.id, roles: user.roles.map(role => role.name), permissions: user.roles.flatMap(role => role.permissions.map(permission => permission.code)) })), assignedIds, event.actorUserId, policy.actionPermission);
  const payload = event.metadataJson && typeof event.metadataJson === "object" && !Array.isArray(event.metadataJson) ? event.metadataJson : {};
  const batchId = typeof payload.batchId === "string" && /^[\w-]{1,200}$/.test(payload.batchId) ? payload.batchId : null;
  const instance = typeof payload.eventInstanceId === "string" ? payload.eventInstanceId : event.id;
  const route = batchId ? `/admin/notifications/media-batches/${encodeURIComponent(batchId)}` : `/admin/watches/${encodeURIComponent(watch.productId)}`;
  const metadata = { batchId, watchIds: [event.targetId], targetType: "WATCH", targetId: event.targetId, route, requiredPermissions: ["MEDIA_VIEW"] };
  for (const user of recipients) {
    const key = batchId ? `media:batch:${batchId}:${event.eventKey}:${user.id}` : `media:${event.eventKey}:${instance}:${user.id}`;
    // One atomic merge: concurrent consumers/retries cannot lose members or reset the user's read state.
    // Stored membership is only committed, actionable watches for this recipient, never the client's selection.
    await db.$executeRaw(Prisma.sql`
      INSERT INTO "Notification" ("id", "dedupeKey", "type", "title", "message", "priority", "isRead", "userId", "metadata", "createdAt", "updatedAt")
      VALUES (gen_random_uuid()::text, ${key}, ${event.eventKey}, ${policy.label}, ${batchId ? "Đợt Media · mở để xem các watch liên quan." : watch.product.title || "Watch cần xử lý"}, 'NORMAL', false, ${user.id}, ${JSON.stringify(metadata)}::jsonb, NOW(), NOW())
      ON CONFLICT ("dedupeKey") DO UPDATE SET
        "metadata" = jsonb_set("Notification"."metadata", '{watchIds}', (
          SELECT jsonb_agg(DISTINCT member) FROM jsonb_array_elements(("Notification"."metadata"->'watchIds') || (EXCLUDED."metadata"->'watchIds')) AS members(member)
        )),
        "updatedAt" = "Notification"."updatedAt"
    `);
  }
  return recipients.length;
}
