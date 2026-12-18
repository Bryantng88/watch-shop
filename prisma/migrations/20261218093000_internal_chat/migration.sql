-- CreateEnum
CREATE TYPE "InternalChatKind" AS ENUM ('COMMON', 'DIRECT');

-- CreateTable
CREATE TABLE "InternalChatConversation" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "kind" "InternalChatKind" NOT NULL,
    "firstUserId" TEXT,
    "secondUserId" TEXT,
    "latestSequence" BIGINT NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InternalChatConversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InternalChatMessage" (
    "id" TEXT NOT NULL,
    "sequence" BIGSERIAL NOT NULL,
    "conversationId" TEXT NOT NULL,
    "senderId" TEXT,
    "requestId" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "mentionedUserIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "references" JSONB,
    "replyToId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InternalChatMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InternalChatState" (
    "conversationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "lastReadSequence" BIGINT NOT NULL DEFAULT 0,
    "lastReadAt" TIMESTAMP(3),
    "muted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "InternalChatState_pkey" PRIMARY KEY ("conversationId","userId")
);

-- CreateTable
CREATE TABLE "InternalChatAttachment" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "uploaderId" TEXT NOT NULL,
    "messageId" TEXT,
    "fileKey" TEXT NOT NULL,
    "checksum" TEXT NOT NULL,
    "ready" BOOLEAN NOT NULL DEFAULT false,
    "name" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InternalChatAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InternalChatConversation_key_key" ON "InternalChatConversation"("key");

-- CreateIndex
CREATE INDEX "InternalChatConversation_firstUserId_updatedAt_idx" ON "InternalChatConversation"("firstUserId", "updatedAt");

-- CreateIndex
CREATE INDEX "InternalChatConversation_secondUserId_updatedAt_idx" ON "InternalChatConversation"("secondUserId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "InternalChatMessage_sequence_key" ON "InternalChatMessage"("sequence");

-- CreateIndex
CREATE INDEX "InternalChatMessage_conversationId_sequence_idx" ON "InternalChatMessage"("conversationId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "InternalChatMessage_senderId_requestId_key" ON "InternalChatMessage"("senderId", "requestId");

-- CreateIndex
CREATE INDEX "InternalChatState_userId_idx" ON "InternalChatState"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "InternalChatAttachment_fileKey_key" ON "InternalChatAttachment"("fileKey");

-- CreateIndex
CREATE INDEX "InternalChatAttachment_conversationId_messageId_idx" ON "InternalChatAttachment"("conversationId", "messageId");

-- AddForeignKey
ALTER TABLE "InternalChatMessage" ADD CONSTRAINT "InternalChatMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "InternalChatConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InternalChatMessage" ADD CONSTRAINT "InternalChatMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InternalChatMessage" ADD CONSTRAINT "InternalChatMessage_replyToId_fkey" FOREIGN KEY ("replyToId") REFERENCES "InternalChatMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InternalChatState" ADD CONSTRAINT "InternalChatState_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "InternalChatConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InternalChatState" ADD CONSTRAINT "InternalChatState_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InternalChatAttachment" ADD CONSTRAINT "InternalChatAttachment_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "InternalChatConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InternalChatAttachment" ADD CONSTRAINT "InternalChatAttachment_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "InternalChatMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Exactly one shared room and one canonical pair per direct conversation.
ALTER TABLE "InternalChatConversation" ADD CONSTRAINT "InternalChatConversation_identity_check" CHECK (
  ("kind" = 'COMMON' AND "key" = 'COMMON' AND "firstUserId" IS NULL AND "secondUserId" IS NULL)
  OR
  ("kind" = 'DIRECT' AND "firstUserId" IS NOT NULL AND "secondUserId" IS NOT NULL
    AND "firstUserId" < "secondUserId"
    AND "key" = 'DIRECT:' || "firstUserId" || ':' || "secondUserId")
);
