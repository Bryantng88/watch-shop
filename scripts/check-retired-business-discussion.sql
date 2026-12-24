-- psql test against a disposable PostgreSQL DB. All tables below are TEMP shadows.
\set ON_ERROR_STOP on
CREATE TEMP TABLE "Task" ("id" text PRIMARY KEY, "kind" text);
CREATE TEMP TABLE "TaskItem" ("id" text PRIMARY KEY, "taskId" text, "personalOwnerUserId" text);
CREATE TEMP TABLE "TaskItemActivity" ("id" text PRIMARY KEY, "taskItemId" text, "sourceType" text, "sourceId" text, "title" text, "body" text, "metadataJson" jsonb);
CREATE TEMP TABLE "TaskItemActivityReply" ("id" text PRIMARY KEY, "activityId" text REFERENCES "TaskItemActivity" ON DELETE CASCADE, "metadataJson" jsonb);
CREATE TEMP TABLE "UserComment" ("id" text PRIMARY KEY, "targetType" text, "body" text);
CREATE TEMP TABLE "TimelineEntry" ("id" text PRIMARY KEY, "sourceType" text, "sourceId" text, "metadataJson" jsonb);
CREATE TEMP TABLE "BusinessEventLog" ("id" text PRIMARY KEY, "eventKey" text, "metadataJson" jsonb);
CREATE TEMP TABLE "Notification" ("id" text PRIMARY KEY, "type" text, "dedupeKey" text, "metadata" jsonb);
CREATE TEMP TABLE "WorkPushDelivery" ("notificationKey" text);
CREATE TEMP TABLE "NotificationDispatch" ("id" text PRIMARY KEY, "eventKey" text, "businessEventLogId" text);
CREATE TEMP TABLE "NotificationChannelDelivery" ("id" text PRIMARY KEY, "dispatchId" text);
CREATE TEMP TABLE "ProjectionEventDelivery" ("id" text PRIMARY KEY, "eventKey" text, "businessEventLogId" text);
CREATE TEMP TABLE "NotificationRule" ("eventKey" text);
CREATE TEMP TABLE "NotificationPreference" ("eventKey" text);
CREATE TEMP TABLE "NotificationEventPolicy" ("eventKey" text);
CREATE TEMP TABLE "ProjectionRecord" ("id" text PRIMARY KEY, "projectionKey" text, "dataJson" jsonb);
CREATE TEMP TABLE "ChatMessage" ("id" text PRIMARY KEY, "body" text);
INSERT INTO "Task" VALUES ('business','BUSINESS'),('personal','PERSONAL');
INSERT INTO "TaskItem" VALUES ('business-item','business',NULL),('personal-item',NULL,'user'),('legacy-personal-item','personal',NULL);
INSERT INTO "TaskItemActivity" VALUES
 ('technical-comment','business-item','DISCUSSION',NULL,'Trao đổi nghiệp vụ','remove','{"targetType":"TECHNICAL_ISSUE"}'),
 ('watch-comment','business-item','DISCUSSION',NULL,'Trao đổi nghiệp vụ','remove','{"targetType":"WATCH"}'),
 ('personal-comment','personal-item','DISCUSSION',NULL,'Bình luận mới','remove','{"kind":"WORK_COMMENT"}'),
 ('progress','personal-item','DISCUSSION',NULL,'Cập nhật tiến độ','25%','{"progressPercent":25}'),
 ('attachment','personal-item','DISCUSSION',NULL,'Đính kèm ảnh công việc','photo.png','{"attachmentId":"file"}'),
 ('assignment','personal-item','DISCUSSION',NULL,'Giao công việc','Giao cho An',NULL),
 ('legacy-progress','legacy-personal-item','DISCUSSION',NULL,'Cập nhật tiến độ','50%','{"progressPercent":50}'),
 ('technical-history','business-item','BUSINESS_EVENT','processing','Bắt đầu xử lý','keep','{"eventKey":"technical_issue.started","mentionedUserIds":["user"]}'),
 ('watch-history','business-item','BUSINESS_EVENT','watch-update','Duyệt media','keep','{"eventKey":"watch.media.ready_for_publish"}'),
 ('comment-event-copy','business-item','BUSINESS_EVENT','comment-event','Commented','remove','{"eventKey":"task.item.activity.commented"}');
INSERT INTO "TaskItemActivityReply" VALUES ('technical-reply','technical-comment','{}'),('watch-reply','watch-comment','{}'),('history-reply','technical-history','{}');
INSERT INTO "UserComment" VALUES ('work-comment','PERSONAL_WORK','remove'),('timeline-comment','TASK_ITEM','remove');
INSERT INTO "BusinessEventLog" VALUES ('comment-event','task.item.activity.commented','{"replyBody":"remove"}'),('processing','technical_issue.started','{"processingDetails":"keep"}');
INSERT INTO "TimelineEntry" VALUES ('comment-timeline','USER_COMMENT','timeline-comment','{}'),('comment-event-timeline','BUSINESS_EVENT','comment-event','{}'),('history-timeline','BUSINESS_EVENT','processing','{}');
INSERT INTO "Notification" VALUES
 ('mention','DISCUSSION_MENTION',NULL,'{}'),('comment-notification','BUSINESS_EVENT',NULL,'{"businessEventLogId":"comment-event"}'),
 ('personal-comment-notification','WORK_UPDATED','work:UPDATED:personal-comment:user','{}'),('progress-notification','WORK_UPDATED','work:UPDATED:progress:user','{}'),
 ('work-assigned','TASK_ASSIGNED',NULL,'{"targetType":"TECHNICAL_ISSUE"}');
INSERT INTO "WorkPushDelivery" VALUES ('work:UPDATED:personal-comment:user'),('work:UPDATED:progress:user');
INSERT INTO "NotificationDispatch" VALUES ('comment-dispatch','task.item.activity.commented','comment-event'),('work-dispatch','technical_issue.started','processing');
INSERT INTO "NotificationChannelDelivery" VALUES ('comment-channel','comment-dispatch'),('work-channel','work-dispatch');
INSERT INTO "ProjectionEventDelivery" VALUES ('comment-delivery','task.item.activity.commented','comment-event'),('processing-delivery','technical_issue.started','processing');
INSERT INTO "NotificationRule" VALUES ('task.item.activity.commented'),('technical_issue.started');
INSERT INTO "NotificationPreference" VALUES ('task.item.activity.commented'),('technical_issue.started');
INSERT INTO "NotificationEventPolicy" VALUES ('task.item.activity.commented'),('technical_issue.started');
INSERT INTO "ProjectionRecord" VALUES ('technical','technical-issue-board','{"stage":"PROCESSING","commentCount":3}'),('media','media-operation-board','{"stage":"PUBLISH","commentCount":5,"unreadMentionCount":2}');
INSERT INTO "ChatMessage" VALUES ('chat','keep conversation');
\ir ../prisma/migrations/20261224090000_retire_business_discussion/migration.sql
\ir ../prisma/migrations/20261224090000_retire_business_discussion/migration.sql
DO $$ BEGIN
 IF EXISTS(SELECT FROM "TaskItemActivity" WHERE "sourceType"='DISCUSSION') OR EXISTS(SELECT FROM "TaskItemActivityReply") OR EXISTS(SELECT FROM "UserComment") THEN RAISE EXCEPTION 'comment data survives'; END IF;
 IF NOT EXISTS(SELECT FROM "TaskItemActivity" WHERE "id"='progress' AND "sourceType"='SYSTEM' AND "body"='25%') OR NOT EXISTS(SELECT FROM "TaskItemActivity" WHERE "id"='attachment' AND "body"='photo.png') OR NOT EXISTS(SELECT FROM "TaskItemActivity" WHERE "id"='assignment' AND "body"='Giao cho An') THEN RAISE EXCEPTION 'personal business history lost'; END IF;
 IF NOT EXISTS(SELECT FROM "TaskItemActivity" WHERE "id"='legacy-progress' AND "sourceType"='SYSTEM' AND "body"='50%') THEN RAISE EXCEPTION 'legacy personal history lost'; END IF;
 IF (SELECT count(*) FROM "TaskItemActivity")<>6 THEN RAISE EXCEPTION 'wrong activity cleanup scope'; END IF;
 IF EXISTS(SELECT FROM "TaskItemActivity" WHERE "metadataJson" ? 'mentionedUserIds') THEN RAISE EXCEPTION 'mention data survives'; END IF;
 IF (SELECT count(*) FROM "TimelineEntry")<>1 OR NOT EXISTS(SELECT FROM "TimelineEntry" WHERE "id"='history-timeline') THEN RAISE EXCEPTION 'wrong timeline cleanup scope'; END IF;
 IF (SELECT count(*) FROM "Notification")<>2 OR NOT EXISTS(SELECT FROM "Notification" WHERE "id"='work-assigned') OR NOT EXISTS(SELECT FROM "Notification" WHERE "id"='progress-notification') THEN RAISE EXCEPTION 'business notifications lost'; END IF;
 IF (SELECT count(*) FROM "WorkPushDelivery")<>1 OR NOT EXISTS(SELECT FROM "WorkPushDelivery" WHERE "notificationKey"='work:UPDATED:progress:user') THEN RAISE EXCEPTION 'push cleanup wrong'; END IF;
 IF (SELECT count(*) FROM "NotificationDispatch")<>1 OR (SELECT count(*) FROM "NotificationChannelDelivery")<>1 OR (SELECT count(*) FROM "ProjectionEventDelivery")<>1 THEN RAISE EXCEPTION 'delivery cleanup wrong'; END IF;
 IF EXISTS(SELECT FROM "BusinessEventLog" WHERE "id"='comment-event' AND "metadataJson" ? 'replyBody') OR NOT EXISTS(SELECT FROM "BusinessEventLog" WHERE "id"='processing' AND "metadataJson"->>'processingDetails'='keep') THEN RAISE EXCEPTION 'audit cleanup wrong'; END IF;
 IF EXISTS(SELECT FROM "ProjectionRecord" WHERE "dataJson" ? 'commentCount') OR NOT EXISTS(SELECT FROM "ProjectionRecord" WHERE "id"='media' AND "dataJson"->>'stage'='PUBLISH') THEN RAISE EXCEPTION 'projection cleanup wrong'; END IF;
 IF (SELECT count(*) FROM "NotificationRule")<>1 OR (SELECT count(*) FROM "NotificationPreference")<>1 OR (SELECT count(*) FROM "NotificationEventPolicy")<>1 THEN RAISE EXCEPTION 'policy cleanup wrong'; END IF;
 IF NOT EXISTS(SELECT FROM "ChatMessage" WHERE "body"='keep conversation') THEN RAISE EXCEPTION 'chat changed'; END IF;
END $$;
