CREATE TABLE "InternalChatBenInvocation" (
 "id" TEXT NOT NULL, "sourceMessageId" TEXT NOT NULL, "requesterId" TEXT NOT NULL, "requesterMembershipId" TEXT,
 "assistantReplyId" TEXT, "replyPermissions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[], "privateOnly" BOOLEAN NOT NULL DEFAULT true,
 "assistantConversationId" TEXT, "replyMessageId" TEXT, "status" TEXT NOT NULL DEFAULT 'PENDING',
 "attempts" INTEGER NOT NULL DEFAULT 0, "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "errorCode" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "InternalChatBenInvocation_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "InternalChatBenInvocation_status_check" CHECK ("status" IN ('PENDING','STARTED','COMPLETED','FAILED','CANCELLED')),
 CONSTRAINT "InternalChatBenInvocation_sourceMessageId_fkey" FOREIGN KEY ("sourceMessageId") REFERENCES "InternalChatMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "InternalChatBenInvocation_replyMessageId_fkey" FOREIGN KEY ("replyMessageId") REFERENCES "InternalChatMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "InternalChatBenInvocation_sourceMessageId_key" ON "InternalChatBenInvocation"("sourceMessageId");
CREATE UNIQUE INDEX "InternalChatBenInvocation_assistantConversationId_key" ON "InternalChatBenInvocation"("assistantConversationId");
CREATE UNIQUE INDEX "InternalChatBenInvocation_replyMessageId_key" ON "InternalChatBenInvocation"("replyMessageId");
CREATE INDEX "InternalChatBenInvocation_status_nextAttemptAt_idx" ON "InternalChatBenInvocation"("status","nextAttemptAt");
