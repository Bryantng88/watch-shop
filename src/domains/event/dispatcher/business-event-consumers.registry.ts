import { consumePurchaseRequestWork } from "@/domains/personal-work/server/purchase-request-work.service";
import { consumeBusinessEventForWorkflow } from "@/domains/workflow/server/workflow-event-consumer";
import { consumeBusinessEventForNotification } from "@/domains/notification/server/notification-event-consumer";
import { consumeBusinessEventForTimeline } from "@/domains/shared/timeline/server/timeline-event-consumer";
import { consumeBusinessEventForCoordination } from "@/domains/coordination/server";
import { consumeBusinessEventForProjection } from "@/domains/projection/server/projection-event-consumer";
import type { BusinessEventConsumer } from "@/domains/event/dispatcher/business-event-consumer.types";

function clean(value: unknown) {
  return String(value ?? "").trim();
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function businessEventLogForCoordination(eventLog: unknown) {
  const row = asRecord(eventLog);

  return {
    id: clean(row.id) || null,
    metadataJson: row.metadataJson ?? null,
    createdAt:
      row.createdAt instanceof Date || typeof row.createdAt === "string"
        ? row.createdAt
        : null,
  };
}

export function listBusinessEventConsumers(): BusinessEventConsumer[] {
  return [
    { key: "personal-work", timeoutMs: null, consume: (client, context) => consumePurchaseRequestWork(client, context) },
    {
      key: "workflow",
      timeoutMs: 15000,
      consume: (client, context) =>
        consumeBusinessEventForWorkflow(client, context),
    },
    {
      key: "notification",
      timeoutMs: 10000,
      consume: (client, context) =>
        consumeBusinessEventForNotification(client, context.eventLog, context.abortSignal),
    },
    {
      key: "timeline",
      timeoutMs: 15000,
      consume: (client, context) =>
        consumeBusinessEventForTimeline(client, context.eventLog, context.abortSignal),
    },
    {
      key: "coordination",
      // Coordination writes the binding/workflow state consumed by projections.
      // It is a completion barrier: a soft Promise timeout cannot cancel Prisma
      // work and previously allowed stale projections to publish first.
      timeoutMs: null,
      consume: (client, context) =>
        consumeBusinessEventForCoordination(client, {
          ...businessEventLogForCoordination(context.eventLog),
          eventKey: context.eventKey,
          targetType: context.targetType,
          targetId: context.targetId,
          actorUserId: context.actorUserId ?? null,
          targetAliasIds: context.targetAliasIds ?? [],
        }),
    },
    {
      key: "projection",
      timeoutMs: 15000,
      consume: (client, context) =>
        consumeBusinessEventForProjection(client, context),
    },
  ];
}
