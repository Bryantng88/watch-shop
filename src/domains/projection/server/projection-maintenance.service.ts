import { processPersonalCalendarSync } from "@/domains/personal-work/server/calendar-sync-outbox.service";
import { prisma, type DB } from "@/server/db/client";
import { processPendingProjectionDeliveries } from "./projection-delivery.service";
import { getProjectionDeliveryHealth } from "./projection-delivery.repo";
import { repairDriftedProjections } from "./projection-observability.service";
import { processBusinessEventConsumerDeliveries } from "@/domains/event/delivery";

/** Small recurring recovery cycle: no drift-repair scan on every notification tick. */
export async function recoverDurableDeliveries() {
  const consumerDelivery=await processBusinessEventConsumerDeliveries({db:prisma,limit:20,concurrency:2,processProjection:false});
  const delivery=await processPendingProjectionDeliveries({db:prisma,limit:20,concurrency:2});
  const calendarSync=await processPersonalCalendarSync(2);
  return {consumerDelivery,delivery,calendarSync};
}

export async function runProjectionMaintenance(input: {
  db?: DB;
  deliveryLimit?: number;
  deliveryConcurrency?: number;
  repairLimit?: number;
} = {}) {
  const db = input.db ?? prisma;
  const deliveryHealthBefore = await getProjectionDeliveryHealth(db);
  const consumerDelivery = await processBusinessEventConsumerDeliveries({
    db,
    limit: input.deliveryLimit ?? 40,
    concurrency: input.deliveryConcurrency ?? 4,
    processProjection: false,
  });
  const delivery = await processPendingProjectionDeliveries({
    db,
    limit: input.deliveryLimit ?? 40,
    concurrency: input.deliveryConcurrency ?? 4,
  });
  const consistency = await repairDriftedProjections(db, {
    limit: input.repairLimit ?? 2,
  });
  const calendarSync = db === prisma ? await processPersonalCalendarSync() : null;
  const deliveryHealthAfter = await getProjectionDeliveryHealth(db);

  return {
    calendarSync,
    consumerDelivery,
    delivery,
    deliveryHealthBefore,
    deliveryHealthAfter,
    consistency,
  };
}
