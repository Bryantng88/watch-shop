-- Shared activity tables remain intact for other business domains.
-- Retire only TECHNICAL_ISSUE discussions, replies, mentions and cached counters.
BEGIN;

CREATE TEMP TABLE retired_ti_activity ON COMMIT DROP AS
SELECT "id", "sourceType" FROM "TaskItemActivity"
WHERE "metadataJson"->>'targetType' = 'TECHNICAL_ISSUE';
CREATE TEMP TABLE retired_ti_reply ON COMMIT DROP AS
SELECT r."id" FROM "TaskItemActivityReply" r
WHERE r."activityId" IN (SELECT "id" FROM retired_ti_activity)
   OR r."metadataJson"->>'targetType' = 'TECHNICAL_ISSUE';
CREATE TEMP TABLE retired_ti_comment_event ON COMMIT DROP AS
SELECT "id" FROM "BusinessEventLog"
WHERE "eventKey" = 'task.item.activity.commented'
  AND ("metadataJson"->>'targetType' = 'TECHNICAL_ISSUE'
    OR "targetId" IN (SELECT "id" FROM retired_ti_reply)
    OR "targetId" IN (SELECT "id" FROM retired_ti_activity WHERE "sourceType" = 'DISCUSSION'));

-- Remove obsolete notification content and pending deliveries before deleting sources.
DELETE FROM "Notification"
WHERE ("type" = 'DISCUSSION_MENTION' AND (
       "metadata"->>'targetType' = 'TECHNICAL_ISSUE'
    OR "metadata"->>'activityId' IN (SELECT "id" FROM retired_ti_activity)
    OR "metadata"->>'replyId' IN (SELECT "id" FROM retired_ti_reply)))
   OR "metadata"->>'businessEventLogId' IN (SELECT "id" FROM retired_ti_comment_event);

CREATE TEMP TABLE retired_ti_dispatch ON COMMIT DROP AS
SELECT "id" FROM "NotificationDispatch"
WHERE "eventKey" = 'task.item.activity.commented'
  AND ("businessEventLogId" IN (SELECT "id" FROM retired_ti_comment_event)
    OR "payloadJson"->>'targetType' = 'TECHNICAL_ISSUE');
DELETE FROM "NotificationChannelDelivery"
WHERE "dispatchId" IN (SELECT "id" FROM retired_ti_dispatch);
DELETE FROM "NotificationDispatch"
WHERE "id" IN (SELECT "id" FROM retired_ti_dispatch);
DELETE FROM "ProjectionEventDelivery"
WHERE "eventKey" = 'task.item.activity.commented'
  AND ("businessEventLogId" IN (SELECT "id" FROM retired_ti_comment_event)
    OR "payloadJson"->>'targetType' = 'TECHNICAL_ISSUE');

DELETE FROM "TaskItemActivityReply"
WHERE "id" IN (SELECT "id" FROM retired_ti_reply);
DELETE FROM "TaskItemActivity"
WHERE "id" IN (SELECT "id" FROM retired_ti_activity WHERE "sourceType" = 'DISCUSSION');

-- Preserve audit identity/time and business processing history, without old comment bodies.
UPDATE "BusinessEventLog"
SET "metadataJson" = jsonb_build_object(
  'targetType', "metadataJson"->>'targetType',
  'targetId', "metadataJson"->>'targetId',
  'discussionRetired', true)
WHERE "id" IN (SELECT "id" FROM retired_ti_comment_event);
UPDATE "TaskItemActivity"
SET "metadataJson" = "metadataJson" - 'mentionedUserIds' - 'mentions' - 'mentionReadByUserIds'
WHERE "id" IN (SELECT "id" FROM retired_ti_activity);
UPDATE "ProjectionRecord"
SET "dataJson" = "dataJson" - 'commentCount' - 'mentionedMeCount' - 'unreadMentionCount'
WHERE "projectionKey" = 'technical-issue-board';

COMMIT;
