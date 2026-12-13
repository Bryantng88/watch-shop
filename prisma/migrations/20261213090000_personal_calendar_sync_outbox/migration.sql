CREATE TABLE "PersonalCalendarSyncDelivery" (
 "userId" TEXT NOT NULL,
 "taskItemId" TEXT NOT NULL,
 "revision" INTEGER NOT NULL DEFAULT 1,
 "attempts" INTEGER NOT NULL DEFAULT 0,
 "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "leaseToken" TEXT,
 "leaseUntil" TIMESTAMP(3),
 "lastErrorCode" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "PersonalCalendarSyncDelivery_pkey" PRIMARY KEY ("userId", "taskItemId"),
 CONSTRAINT "PersonalCalendarSyncDelivery_link_fkey" FOREIGN KEY ("userId", "taskItemId")
 REFERENCES "PersonalTaskCalendarLink"("userId", "taskItemId") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "PersonalCalendarSyncDelivery_nextAttemptAt_leaseUntil_idx"
 ON "PersonalCalendarSyncDelivery"("nextAttemptAt", "leaseUntil");
