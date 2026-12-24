-- Run with psql against a disposable PostgreSQL DB. All application tables below
-- are TEMP shadows: the fixture never modifies real application rows.
\set ON_ERROR_STOP on
CREATE TEMP TABLE "TaskItemActivity" ("id" text PRIMARY KEY, "sourceType" text, "metadataJson" jsonb);
CREATE TEMP TABLE "TaskItemActivityReply" ("id" text PRIMARY KEY, "activityId" text REFERENCES "TaskItemActivity" ON DELETE CASCADE, "metadataJson" jsonb);
CREATE TEMP TABLE "BusinessEventLog" ("id" text PRIMARY KEY, "eventKey" text, "targetId" text, "metadataJson" jsonb);
CREATE TEMP TABLE "Notification" ("id" text PRIMARY KEY, "type" text, "metadata" jsonb);
CREATE TEMP TABLE "NotificationDispatch" ("id" text PRIMARY KEY, "eventKey" text, "businessEventLogId" text, "payloadJson" jsonb);
CREATE TEMP TABLE "NotificationChannelDelivery" ("id" text PRIMARY KEY, "dispatchId" text);
CREATE TEMP TABLE "ProjectionEventDelivery" ("id" text PRIMARY KEY, "eventKey" text, "businessEventLogId" text, "payloadJson" jsonb);
CREATE TEMP TABLE "ProjectionRecord" ("id" text PRIMARY KEY, "projectionKey" text, "dataJson" jsonb);
INSERT INTO "TaskItemActivity" VALUES
 ('ti-comment','DISCUSSION','{"targetType":"TECHNICAL_ISSUE","targetId":"ti"}'),
 ('ti-history','BUSINESS_EVENT','{"targetType":"TECHNICAL_ISSUE","targetId":"ti","eventKey":"technical_issue.started","mentionedUserIds":["user"]}'),
 ('watch-comment','DISCUSSION','{"targetType":"WATCH","targetId":"watch"}');
INSERT INTO "TaskItemActivityReply" VALUES
 ('ti-reply','ti-comment','{}'),('history-reply','ti-history','{}'),('watch-reply','watch-comment','{}');
INSERT INTO "BusinessEventLog" VALUES
 ('ti-event','task.item.activity.commented','ti-reply','{"targetType":"TECHNICAL_ISSUE","targetId":"ti","replyBody":"old text"}'),
 ('watch-event','task.item.activity.commented','watch-reply','{"targetType":"WATCH","replyBody":"keep"}'),
 ('processing-event','technical_issue.started','ti','{"targetType":"TECHNICAL_ISSUE","processingDetails":"keep"}');
INSERT INTO "Notification" VALUES
 ('mention','DISCUSSION_MENTION','{"activityId":"ti-history","replyId":"history-reply"}'),
 ('comment-event','BUSINESS_EVENT','{"businessEventLogId":"ti-event"}'),
 ('watch-mention','DISCUSSION_MENTION','{"activityId":"watch-comment"}'),
 ('technical-work','TASK_ASSIGNED','{"targetType":"TECHNICAL_ISSUE"}');
INSERT INTO "NotificationDispatch" VALUES
 ('ti-dispatch','task.item.activity.commented','ti-event','{}'),
 ('watch-dispatch','task.item.activity.commented','watch-event','{}');
INSERT INTO "NotificationChannelDelivery" VALUES ('ti-channel','ti-dispatch'),('watch-channel','watch-dispatch');
INSERT INTO "ProjectionEventDelivery" VALUES
 ('ti-delivery','task.item.activity.commented','ti-event','{}'),
 ('watch-delivery','task.item.activity.commented','watch-event','{}');
INSERT INTO "ProjectionRecord" VALUES
 ('ti-projection','technical-issue-board','{"stage":"PROCESSING","commentCount":3,"mentionedMeCount":1,"unreadMentionCount":1}'),
 ('media-projection','media-board','{"commentCount":5}');
\ir ../prisma/migrations/20261224090000_retire_technical_issue_discussion/migration.sql
-- Re-running the cleanup must also be safe.
\ir ../prisma/migrations/20261224090000_retire_technical_issue_discussion/migration.sql
DO $$ BEGIN
 IF EXISTS(SELECT FROM "TaskItemActivity" WHERE "id"='ti-comment') THEN RAISE EXCEPTION 'technical comment survives'; END IF;
 IF (SELECT count(*) FROM "TaskItemActivityReply")<>1 THEN RAISE EXCEPTION 'wrong reply scope'; END IF;
 IF NOT EXISTS(SELECT FROM "TaskItemActivityReply" WHERE "id"='watch-reply') THEN RAISE EXCEPTION 'watch reply lost'; END IF;
 IF NOT EXISTS(SELECT FROM "TaskItemActivity" WHERE "id"='ti-history' AND "metadataJson"->>'eventKey'='technical_issue.started' AND NOT "metadataJson" ? 'mentionedUserIds') THEN RAISE EXCEPTION 'business history changed'; END IF;
 IF (SELECT count(*) FROM "Notification")<>2 OR NOT EXISTS(SELECT FROM "Notification" WHERE "id"='technical-work') THEN RAISE EXCEPTION 'business notification scope changed'; END IF;
 IF EXISTS(SELECT FROM "BusinessEventLog" WHERE "id"='ti-event' AND "metadataJson" ? 'replyBody') THEN RAISE EXCEPTION 'comment payload survives'; END IF;
 IF NOT EXISTS(SELECT FROM "BusinessEventLog" WHERE "id"='processing-event' AND "metadataJson"->>'processingDetails'='keep') THEN RAISE EXCEPTION 'processing audit lost'; END IF;
 IF (SELECT count(*) FROM "NotificationDispatch")<>1 OR (SELECT count(*) FROM "NotificationChannelDelivery")<>1 OR (SELECT count(*) FROM "ProjectionEventDelivery")<>1 THEN RAISE EXCEPTION 'delivery cleanup scope changed'; END IF;
 IF EXISTS(SELECT FROM "ProjectionRecord" WHERE "id"='ti-projection' AND "dataJson" ? 'commentCount') THEN RAISE EXCEPTION 'counter survives'; END IF;
 IF NOT EXISTS(SELECT FROM "ProjectionRecord" WHERE "id"='media-projection' AND "dataJson"->>'commentCount'='5') THEN RAISE EXCEPTION 'media projection changed'; END IF;
END $$;
