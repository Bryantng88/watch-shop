ALTER TABLE "User" ADD COLUMN "chatGroupManage" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN "personalStorageQuotaBytes" BIGINT NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD CONSTRAINT "User_personalStorageQuotaBytes_nonnegative" CHECK ("personalStorageQuotaBytes" >= 0);
ALTER TABLE "InternalChatConversation" ADD COLUMN "createdByUserId" TEXT;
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
