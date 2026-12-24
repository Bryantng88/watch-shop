# Retired business comments and replies

Conversation belongs in Trao đổi. Business previews, operation/media boards,
personal work and legacy task timelines no longer offer comment/reply composers,
mention filters or unread/comment counters. Read-only processing history, progress
updates, case notes, attachments, assignment, vendor reports and approvals remain.

Shared history repositories exclude discussion rows and do not join replies.
Preview requests no longer load discussion bindings, threads or mentionable users,
and do not send a second deferred discussion request. The existing SR workspace
navigation link retains its bounded binding lookup. Read-only history remains
gated by ACTIVITY_READ in both preview presentation and its API. Media and technical
projections no longer subscribe to comments or read per-user mentions. Legacy
snapshots cannot re-enable the discussion capability. Comment writers are removed;
tiny server-action tombstones reject stale bundles without reading/writing the DB.
The old preview POST and deferred discussion endpoint return HTTP 410.

Personal work previously recorded real operations as `DISCUSSION`. Those producers
now write `SYSTEM`. The migration first reclassifies the existing personal-work
operation rows, excluding explicit `WORK_COMMENT`/business discussion contexts,
before purging actual comments. This preserves progress, assignment and attachment
history rather than treating every old source label as a free-form comment.

## Cleanup and release

Migration `20261224090000_retire_business_discussion` replaces the unmerged draft's
technical-only cleanup. It removes comments, replies, user-comment timeline copies,
related notifications/push/delivery records and retired channel policies. It strips
cached counters and mention metadata. Audit event identities remain with comment
contents redacted. Trao đổi storage is untouched.

Shared legacy tables/enum members remain compatible with the prior application
release, but no live comment reader/writer uses them. Destructive schema removal is
not bundled into this rollout. No production/staging data was modified by the task.
Apply cleanup through the normal reviewed release process with its database backup;
rolling back application code alone cannot restore removed comment content.

## Checks

- `node scripts/check-retired-business-discussion.cjs`: actual repositories/services
  verify all business domains exclude comment/reply reads, legacy writes/read-marking
  stop without DB access, personal comments are unavailable, stale snapshots cannot
  enable discussion, and projections no longer subscribe to comment events.
- `node scripts/check-operation-entry-performance.cjs`: accompanying navigation
  read budget, sharing metadata and permission checks.
- Technical case list tests, changed-file ESLint and domain layering checks.
- `psql "$TEST_DATABASE_URL" -f scripts/check-retired-business-discussion.sql` uses
  temporary shadow tables to test cleanup scope, preserved progress/attachments,
  notifications, audit, chat and idempotence. It covers standalone personal Work
  with no parent Task as well as legacy personal Tasks. Disposable PostgreSQL16 CI
  passed this fixture and applied the migration twice against the real Prisma
  schema. The source migration preserves nullable Task bindings with LEFT JOIN.
- The detached-checklist database regression retains concurrency, permission,
  completion/reopen/cancel and atomic synchronization coverage. Browser checks
  retain technical history and attachment refresh while asserting retired
  discussion panels and deferred requests do not return.
- Release TypeScript and changed-file ESLint passed (five existing warnings).
  Broad repository lint also scans generated previews/legacy test files and fails;
  no repository-wide lint pass or live navigation latency improvement is claimed.
  The production release remains gated on exact-head CI/build and protected
  deployment approval with a database backup.
