-- The existing owned conversation JSON holds the durable approved delivery and audit.
-- Only pending deliveries enter this index; ordinary chat polls do not scan the archive.
CREATE INDEX "CustomerAssistantConversation_ben_access_pending_idx"
ON "CustomerAssistantConversation" ("updatedAt")
WHERE ("state"->'benAccessJob'->>'status') IN ('QUEUED', 'PROCESSING');
