-- Extend the identity check only for an owner-bound private vault.
-- Canonical DMs and existing group identities remain unchanged.
BEGIN;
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
 OR (
  "kind" = 'DIRECT' AND "createdByUserId" IS NOT NULL
  AND "firstUserId" IS NOT NULL AND "secondUserId" IS NOT NULL
  AND "firstUserId" = "secondUserId" AND "createdByUserId" = "firstUserId"
  AND "key" = 'VAULT:' || "firstUserId"
 )
);
COMMIT;
