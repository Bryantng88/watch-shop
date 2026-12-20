ALTER TABLE "InternalChatState"
  ADD COLUMN "typingUntil" TIMESTAMP(3),
  ADD COLUMN "typingSessionId" TEXT,
  ADD COLUMN "typingMembershipId" TEXT;
