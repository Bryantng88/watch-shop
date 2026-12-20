ALTER TABLE "User" ADD COLUMN "chatGroupManage" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN "personalStorageQuotaBytes" BIGINT NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD CONSTRAINT "User_personalStorageQuotaBytes_nonnegative" CHECK ("personalStorageQuotaBytes" >= 0);
ALTER TABLE "InternalChatConversation" ADD COLUMN "createdByUserId" TEXT;
-- Preserve canonical DMs and the legacy room; new groups have an immutable creator/request key.
ALTER TABLE "InternalChatConversation" DROP CONSTRAINT "InternalChatConversation_identity_check";
ALTER TABLE "InternalChatConversation" ADD CONSTRAINT "InternalChatConversation_identity_check" CHECK (
 ("kind" = 'COMMON' AND "firstUserId" IS NULL AND "secondUserId" IS NULL AND (
   ("key" = 'COMMON' AND "createdByUserId" IS NULL)
   OR ("createdByUserId" IS NOT NULL
     AND split_part("key", ':', 3) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     AND "key" = 'GROUP:' || "createdByUserId" || ':' || split_part("key", ':', 3))
 )) OR (
   "kind" = 'DIRECT' AND "createdByUserId" IS NULL
   AND "firstUserId" IS NOT NULL AND "secondUserId" IS NOT NULL
   AND "firstUserId" < "secondUserId"
   AND "key" = 'DIRECT:' || "firstUserId" || ':' || "secondUserId"
 )
);
ALTER TABLE "InternalChatBenInvocation" ADD COLUMN "vaultTransfer" JSONB;
CREATE TABLE "PersonalVaultFile" (
 "id" TEXT NOT NULL PRIMARY KEY,
 "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "mediaObjectId" TEXT NOT NULL UNIQUE REFERENCES "MediaObject"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "name" TEXT NOT NULL,
 "mimeType" TEXT NOT NULL,
 "sizeBytes" INTEGER NOT NULL CHECK ("sizeBytes" > 0),
 "checksum" TEXT NOT NULL,
 "ready" BOOLEAN NOT NULL DEFAULT false,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "PersonalVaultFile_userId_createdAt_id_idx" ON "PersonalVaultFile"("userId", "createdAt", "id");

CREATE INDEX "InternalChatConversation_createdByUserId_createdAt_idx" ON "InternalChatConversation"("createdByUserId", "createdAt");
