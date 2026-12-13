import type { DB } from "@/server/db/client";
/** Same transaction as the task mutation. Coalesce to latest truth; no Google I/O. */
export async function enqueueLinkedCalendarSync(db:DB, taskItemId:string) {
  return db.$executeRaw`
    INSERT INTO "PersonalCalendarSyncDelivery" ("userId","taskItemId","updatedAt")
    SELECT "userId","taskItemId",CURRENT_TIMESTAMP FROM "PersonalTaskCalendarLink" WHERE "taskItemId"=${taskItemId}
    ON CONFLICT ("userId","taskItemId") DO UPDATE SET
      "revision"="PersonalCalendarSyncDelivery"."revision"+1,
      "attempts"=0,"nextAttemptAt"=CURRENT_TIMESTAMP,"lastErrorCode"=NULL,"updatedAt"=CURRENT_TIMESTAMP
  `;
}
