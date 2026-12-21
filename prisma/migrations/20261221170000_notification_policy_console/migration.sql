-- Additive policy controls. Preserve notification rows and their actual read state.
CREATE TABLE "NotificationEventPolicy" (
 "eventKey" TEXT PRIMARY KEY, "inboxEnabled" BOOLEAN NOT NULL DEFAULT false,
 "pushEnabled" BOOLEAN NOT NULL DEFAULT false, "zaloEnabled" BOOLEAN NOT NULL DEFAULT true,
 "recipientMode" TEXT NOT NULL DEFAULT 'ELIGIBLE', "roleNames" JSONB NOT NULL DEFAULT '[]', "userIds" JSONB NOT NULL DEFAULT '[]',
 "version" INTEGER NOT NULL DEFAULT 1, "updatedByUserId" TEXT NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE TABLE "NotificationPreference" (
 "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "eventKey" TEXT NOT NULL, "inboxMuted" BOOLEAN NOT NULL DEFAULT false, "pushMuted" BOOLEAN NOT NULL DEFAULT false,
 "version" INTEGER NOT NULL DEFAULT 1, "updatedAt" TIMESTAMP(3) NOT NULL,
 PRIMARY KEY ("userId", "eventKey")
);
CREATE TABLE "NotificationInboxState" (
 "id" TEXT PRIMARY KEY, "archivedBefore" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "version" INTEGER NOT NULL DEFAULT 1, "updatedByUserId" TEXT, "updatedAt" TIMESTAMP(3) NOT NULL
);
-- One fixed rollout boundary, never a moving age filter. Old data stays queryable as history.
INSERT INTO "NotificationInboxState" ("id","archivedBefore","updatedAt") VALUES ('default',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
CREATE TABLE "NotificationPolicyAudit" (
 "id" TEXT PRIMARY KEY DEFAULT (gen_random_uuid())::text, "actorUserId" TEXT NOT NULL,
 "eventKey" TEXT NOT NULL, "action" TEXT NOT NULL, "beforeJson" JSONB NOT NULL,
 "afterJson" JSONB NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "NotificationPolicyAudit_createdAt_idx" ON "NotificationPolicyAudit"("createdAt");
CREATE INDEX "Notification_user_updated_read_policy_idx" ON "Notification" ("userId","updatedAt","isRead");
CREATE INDEX "Notification_updated_policy_idx" ON "Notification" ("updatedAt");
