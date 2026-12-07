CREATE TABLE "PersonalWorkUpdateView" (
 "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
 "activityId" TEXT NOT NULL,
 "contentHash" TEXT NOT NULL,
 "userId" TEXT NOT NULL,
 "firstViewedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "PersonalWorkUpdateView_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PersonalWorkUpdateView_activityId_userId_key" ON "PersonalWorkUpdateView"("activityId","userId");
CREATE INDEX "PersonalWorkUpdateView_userId_firstViewedAt_idx" ON "PersonalWorkUpdateView"("userId","firstViewedAt");
ALTER TABLE "PersonalWorkUpdateView" ADD CONSTRAINT "PersonalWorkUpdateView_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "TaskItemActivity"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PersonalWorkUpdateView" ADD CONSTRAINT "PersonalWorkUpdateView_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
