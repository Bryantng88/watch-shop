BEGIN;
-- Each turn retains its own source and frozen reply while sharing a Ben session.
CREATE INDEX "InternalChatBenInvocation_assistantConversationId_idx" ON "InternalChatBenInvocation"("assistantConversationId");
DROP INDEX "InternalChatBenInvocation_assistantConversationId_key";
COMMIT;
