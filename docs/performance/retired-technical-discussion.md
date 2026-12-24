# Retired technical issue discussion

Technical work uses Trao đổi for conversation. Its former per-issue comment,
reply, mention and unread-comment features are removed from both list and board.
Urgency, overdue filters, stage changes, vendor reports, cost approval, case notes,
and the separate read-only processing history remain.

The technical preview no longer reads task-execution discussion bindings, activity
threads or mentionable users. Its old deferred discussion endpoint returns no
activity without reading the database. Case list queries no longer scan mention
metadata, even if an old client sends comment filters. Projection reads no longer
join per-viewer mentions; projection writes no longer count replies or subscribe
to comment events. Shared write services reject technical comments and replies so
stale clients cannot recreate them. Other business domains retain their discussion.

## Data cleanup

Migration `20261224090000_retire_technical_issue_discussion` removes only technical
issue discussion rows, replies on technical history, their mention notifications
and obsolete notification/projection deliveries. It removes cached technical
comment counters and mention metadata. Comment event audit identities remain,
with their old content redacted. Business processing events and Trao đổi messages
are untouched. Shared tables and columns remain compatible with the prior release.

The migration contains destructive, scoped data cleanup. It has **not** been
applied to staging or production by this task. Apply it only through the normal
reviewed release procedure with the existing database backup. Restoring removed
comment content requires that backup; application rollback alone cannot restore it.

## Verification

- `node scripts/check-retired-technical-discussion.cjs`: actual service/repository
  modules verify technical writes stop before persistence, technical history omits
  comments/replies, other domain replies remain available, and old technical
  discussion/case requests do not perform mention/discussion reads.
- `npx tsx --test src/domains/coordination/shared/technical-issue-list.test.ts`:
  business stage, priority, due-date and list navigation behavior.
- `node scripts/check-operation-entry-performance.cjs`: entry read-budget and
  permission checks from the accompanying navigation optimization.
- Changed-file ESLint and domain layering checks pass (existing lint warnings).
- Full TypeScript check remains blocked by 60 snapshot/dependency errors outside
  changed files; no errors in the changed modules. Full build not validated in
  this incomplete snapshot.
- `psql "$TEST_DATABASE_URL" -f scripts/check-retired-technical-discussion.sql`
  is a PostgreSQL fixture using temporary shadow tables. It checks cleanup scope,
  preserved business history/other domains and idempotence. **Not executed here**:
  no PostgreSQL binary/test database is available, and network package retrieval
  returned 503. This check remains required before merging the migration.

No production navigation timing improvement is claimed: staging access is blocked
by the Cloud VPN/CONNECT 503 problem.
