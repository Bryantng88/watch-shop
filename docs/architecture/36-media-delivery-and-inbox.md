# Media delivery and actionable inbox

2026-12-07. Incremental change to contracts 28 and 35; no storage/schema or media-file workflow change.

## Command and progress

Watch-list Media intake sends chunks of up to four watch IDs under one actor-scoped
UUID. The server reads current Gallery state to choose photography or media
processing; existing pipeline checks and per-watch source transactions remain.
Each accepted item retains its durable projection handle. Missing, already-active
and failed items remain separate outcomes. Stop prevents the next chunk, not a
rollback of committed work. Uncertain network results require reconciliation,
not automatic resubmission of commands.

The chunk's after-commit runner attempts all coordination/workflow deliveries,
two operations at a time, before draining remaining consumers. Projection runs
as soon as its required barriers finish, without waiting for notification or
timeline in the same worker group. Notification claims for Watch operations wait
for workflow as well as coordination, so recipient resolution sees the handoff.
Durable retries, lease recovery, barrier semantics and failure statuses remain.
Bulk status polling reads all pending keys in one bounded query (up to 100), rather
than one server action per watch. UI completion still requires SUCCEEDED.

Consumer outbox rows are inserted in one statement per event while retaining
operation/consumer idempotency. An unchanged progress draft returns its existing
values without another metadata write or activity, after the existing validation
and row lock. Content/spec/cover events remain where workflow/projections depend
on them; no configured workflow rule is assumed redundant without runtime evidence.

## Notification policy

Default Media inbox covers requests/handoffs, review submissions, rejection and
recall. Per-part approval and posted status are activity/read-model changes and
no longer enqueue a notification consumer. Old pending deliveries for these
quiet milestones return a no-op. Existing non-Media policy is untouched.

Prefer active assignees of the relevant work stage who can perform the action.
If none are eligible, use active Media editors/reviewers (or admins), never
MEDIA_VIEW alone. Exclude the actor when other responsible recipients exist;
retain a sole responsible actor to avoid hiding their next work. Review requires
PRODUCT_APPROVE; other Media actions require PRODUCT_UPDATE plus MEDIA_VIEW.

In-app Media rules use this single policy, avoiding a second in-app rule fanout.
Explicit external-channel rules remain configured overrides and are not disabled
or migrated by this change; they can still send individual external messages.
They execute after required projections and keep their existing channel retries.
This PR does not claim to aggregate configured Zalo rules.

A batch inbox key is `(actor-scoped batchId, eventKey, recipient)`. PostgreSQL
atomically unions committed member watch IDs into metadata; no client-provided
selection becomes notification membership. Retry/concurrent consumers preserve
membership, isRead, createdAt and updatedAt. Counts are derived at presentation.
Single-watch keys use the event instance rather than the mutable BusinessEventLog
identity. Batch details read only the current user's notifications and recheck
MEDIA_VIEW. They never return another recipient's membership or search by title.

Direct Gallery intake retains its existing no-notification event contract; this
change does not add notifications to ordinary asset saves. Media file ingest,
NAS paths, derivatives, Cover confirmation, approval conditions and publication
rules are unchanged.

## Validation and rollout evidence

`node scripts/check-media-delivery.cjs` exercises real modules with controlled
ports: actor/assignee/reviewer permissions, no-op drafts, commit-before-drain,
mixed stages, chunk limits, grouped polling at 1/10/20, bulk outbox SQL and
projection-before-slow-notification. `--database` additionally verifies concurrent
notification union, retries and read-state preservation on isolated PostgreSQL;
it rejects any database except localhost/127.0.0.1 `media_delivery_test`.
The PR workflow supplies this disposable PostgreSQL database; it never connects
to staging or production.

Optional `MEDIA_PERF_LOG=1` records Watch operation/consumer elapsed time in
production without titles, content or credentials. Batch actions log commit time
and accepted counts. Compare command acceptance, handoff/projection completion,
poll requests, p50/p95 and failures for 1/10/20 watches after staging rollout.
No production latency improvement is claimed from static code or mocked tests.
