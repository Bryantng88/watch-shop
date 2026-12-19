CREATE TABLE "InternalChatMembership" (
 "id" TEXT PRIMARY KEY, "conversationId" TEXT NOT NULL REFERENCES "InternalChatConversation"("id") ON DELETE CASCADE,
 "userId" TEXT NOT NULL,"joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"leftAt" TIMESTAMP(3),"joinedVersion" INTEGER NOT NULL,
 "visibleAfterSequence" BIGINT NOT NULL DEFAULT 0,"historyPolicy" TEXT NOT NULL DEFAULT 'FROM_JOIN',"source" TEXT NOT NULL DEFAULT 'ADMIN',"joinedByUserId" TEXT,"leftByUserId" TEXT,
 CONSTRAINT "chat_history_policy_check" CHECK ("historyPolicy" IN ('FULL','FROM_JOIN'))
);
CREATE UNIQUE INDEX "InternalChatMembership_conversationId_userId_joinedVersion_key" ON "InternalChatMembership"("conversationId","userId","joinedVersion");
CREATE UNIQUE INDEX "chat_one_active_membership" ON "InternalChatMembership"("conversationId","userId") WHERE "leftAt" IS NULL;
CREATE INDEX "InternalChatMembership_conversationId_userId_leftAt_idx" ON "InternalChatMembership"("conversationId","userId","leftAt");
CREATE INDEX "InternalChatMembership_userId_leftAt_idx" ON "InternalChatMembership"("userId","leftAt");
CREATE TABLE "InternalChatGroupAudit" (
 "id" TEXT PRIMARY KEY,"conversationId" TEXT NOT NULL REFERENCES "InternalChatConversation"("id") ON DELETE CASCADE,
 "actorId" TEXT,"actorName" TEXT NOT NULL,"subjectUserId" TEXT,"subjectName" TEXT,"action" TEXT NOT NULL,"details" JSONB,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "InternalChatGroupAudit_conversationId_createdAt_idx" ON "InternalChatGroupAudit"("conversationId","createdAt");
ALTER TABLE "InternalChatMessage" ADD COLUMN "recipientSnapshotKnown" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "InternalChatRecipient" (
 "messageId" TEXT NOT NULL REFERENCES "InternalChatMessage"("id") ON DELETE CASCADE,"userId" TEXT NOT NULL,"nameSnapshot" TEXT NOT NULL,"readAt" TIMESTAMP(3),PRIMARY KEY("messageId","userId")
);
CREATE INDEX "InternalChatRecipient_userId_readAt_idx" ON "InternalChatRecipient"("userId","readAt");
ALTER TABLE "InternalChatAttachment" ADD COLUMN "boundAt" TIMESTAMP(3), ADD COLUMN "deletionQueuedAt" TIMESTAMP(3), ADD COLUMN "uploadLeaseUntil" TIMESTAMP(3), ADD COLUMN "uploadMembershipId" TEXT;
CREATE TABLE "InternalChatStorageDeletion" (
 "id" TEXT PRIMARY KEY,"attachmentId" TEXT NOT NULL UNIQUE,"fileKey" TEXT NOT NULL UNIQUE,"attempts" INTEGER NOT NULL DEFAULT 0,"lastError" TEXT,"nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "InternalChatStorageDeletion_nextAttemptAt_idx" ON "InternalChatStorageDeletion"("nextAttemptAt");
-- Preserve access already granted by the preceding release. This is a migration
-- observation time, not an invented historical join date or recipient snapshot.
INSERT INTO "InternalChatMembership" ("id","conversationId","userId","joinedVersion","historyPolicy","source")
 SELECT 'migrated-' || md5(c."id" || ':' || member),c."id",member,c."settingsVersion",'FULL','MIGRATED'
 FROM "InternalChatConversation" c CROSS JOIN LATERAL unnest(c."memberIds") member WHERE c."kind"='COMMON' AND c."membershipConfigured"=true;

CREATE INDEX "InternalChatAttachment_uploaderId_messageId_idx" ON "InternalChatAttachment"("uploaderId","messageId");
CREATE INDEX "chat_expired_draft_scan" ON "InternalChatAttachment"("createdAt") WHERE "messageId" IS NULL AND "boundAt" IS NULL AND "deletionQueuedAt" IS NULL;

INSERT INTO "InternalChatGroupAudit" ("id","conversationId","actorName","action","details")
 SELECT 'migration-'||md5("id"),"id",'Hệ thống','MIGRATED','{"note":"Preserved existing access; historical join times are unknown."}'::jsonb
 FROM "InternalChatConversation" WHERE "kind"='COMMON' AND "membershipConfigured"=true;

UPDATE "InternalChatAttachment" a SET "boundAt"=m."createdAt" FROM "InternalChatMessage" m WHERE a."messageId"=m."id";
