-- Retire business comments/replies. Keep shared schema compatible with the prior
-- release; chat messages and business processing history are not comment storage.
BEGIN;

-- Personal work historically used DISCUSSION for progress, assignment and files.
-- Convert those audited operations before deleting actual free-form comments.
UPDATE "TaskItemActivity" a SET "sourceType" = 'SYSTEM'
FROM "TaskItem" i LEFT JOIN "Task" t ON t."id" = i."taskId"
WHERE a."taskItemId" = i."id" AND a."sourceType" = 'DISCUSSION'
  AND (i."personalOwnerUserId" IS NOT NULL OR t."kind" = 'PERSONAL')
  AND COALESCE(a."metadataJson"->>'kind','') <> 'WORK_COMMENT'
  AND COALESCE(a."metadataJson"->>'targetType','') = ''
  AND a."title" NOT IN ('Bình luận mới','Trao đổi nghiệp vụ');

CREATE TEMP TABLE retired_comment_event ON COMMIT DROP AS
SELECT "id" FROM "BusinessEventLog" WHERE "eventKey" = 'task.item.activity.commented';
CREATE TEMP TABLE retired_comment_activity ON COMMIT DROP AS
SELECT "id" FROM "TaskItemActivity"
WHERE "sourceType" = 'DISCUSSION'
   OR "metadataJson"->>'kind' = 'WORK_COMMENT'
   OR "metadataJson"->>'eventKey' = 'task.item.activity.commented'
   OR "sourceId" IN (SELECT "id" FROM retired_comment_event)
   OR "metadataJson"->>'businessEventLogId' IN (SELECT "id" FROM retired_comment_event);
CREATE TEMP TABLE retired_comment_reply ON COMMIT DROP AS
SELECT "id" FROM "TaskItemActivityReply";
CREATE TEMP TABLE retired_comment_notification ON COMMIT DROP AS
SELECT "id", "dedupeKey" FROM "Notification" n
WHERE n."type" = 'DISCUSSION_MENTION'
   OR n."metadata"->>'activityId' IN (SELECT "id" FROM retired_comment_activity)
   OR n."metadata"->>'replyId' IN (SELECT "id" FROM retired_comment_reply)
   OR n."metadata"->>'businessEventLogId' IN (SELECT "id" FROM retired_comment_event)
   OR EXISTS (SELECT FROM retired_comment_activity a
              WHERE strpos(n."dedupeKey", 'work:UPDATED:' || a."id" || ':') = 1);
DELETE FROM "WorkPushDelivery" p
WHERE p."notificationKey" IN (SELECT "dedupeKey" FROM retired_comment_notification)
   OR EXISTS (SELECT FROM retired_comment_activity a
              WHERE strpos(p."notificationKey", 'work:UPDATED:' || a."id" || ':') = 1);
DELETE FROM "Notification" WHERE "id" IN (SELECT "id" FROM retired_comment_notification);

CREATE TEMP TABLE retired_comment_dispatch ON COMMIT DROP AS
SELECT "id" FROM "NotificationDispatch"
WHERE "eventKey" = 'task.item.activity.commented'
   OR "businessEventLogId" IN (SELECT "id" FROM retired_comment_event);
DELETE FROM "NotificationChannelDelivery"
WHERE "dispatchId" IN (SELECT "id" FROM retired_comment_dispatch);
DELETE FROM "NotificationDispatch" WHERE "id" IN (SELECT "id" FROM retired_comment_dispatch);
DELETE FROM "ProjectionEventDelivery"
WHERE "eventKey" = 'task.item.activity.commented'
   OR "businessEventLogId" IN (SELECT "id" FROM retired_comment_event);
DELETE FROM "NotificationRule" WHERE "eventKey" = 'task.item.activity.commented';
DELETE FROM "NotificationPreference" WHERE "eventKey" = 'task.item.activity.commented';
DELETE FROM "NotificationEventPolicy" WHERE "eventKey" = 'task.item.activity.commented';

DELETE FROM "TimelineEntry"
WHERE "sourceType" = 'USER_COMMENT'
   OR "metadataJson"->>'eventKey' = 'task.item.activity.commented'
   OR "metadataJson"->>'activityId' IN (SELECT "id" FROM retired_comment_activity)
   OR "metadataJson"->>'businessEventLogId' IN (SELECT "id" FROM retired_comment_event)
   OR ("sourceType" = 'BUSINESS_EVENT' AND "sourceId" IN (SELECT "id" FROM retired_comment_event));
DELETE FROM "TaskItemActivityReply";
DELETE FROM "TaskItemActivity" WHERE "id" IN (SELECT "id" FROM retired_comment_activity);
DELETE FROM "UserComment";

-- Preserve minimal event audit identity without keeping old comment contents.
UPDATE "BusinessEventLog"
SET "metadataJson" = jsonb_build_object('discussionRetired', true)
WHERE "id" IN (SELECT "id" FROM retired_comment_event);
UPDATE "TaskItemActivity"
SET "metadataJson" = "metadataJson" - 'mentionedUserIds' - 'mentions' - 'mentionReadByUserIds'
WHERE "metadataJson" ?| ARRAY['mentionedUserIds','mentions','mentionReadByUserIds'];
UPDATE "ProjectionRecord"
SET "dataJson" = "dataJson" - 'commentCount' - 'discussionCount' - 'mentionedMeCount' - 'unreadMentionCount'
WHERE "projectionKey" IN ('technical-issue-board','media-operation-board','coordination-workspace-summary');
COMMIT;
