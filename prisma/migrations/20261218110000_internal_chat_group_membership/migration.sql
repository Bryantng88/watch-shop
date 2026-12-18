ALTER TABLE "InternalChatConversation"
  ADD COLUMN "name" TEXT,
  ADD COLUMN "memberIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "membershipConfigured" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "settingsVersion" INTEGER NOT NULL DEFAULT 0;
