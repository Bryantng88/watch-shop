# Interactive command and read latency contract

Status: accepted for incremental rollout, 2026-12-13. Applies to every domain.
Companion contracts: [28](28-durable-business-event-consumer-outbox.md),
[33](33-projected-command-and-task-item-stage-contract.md), and
[35](35-domain-layering-contract.md). This does not authorize removing permission,
concurrency, audit, financial or projection-completion guarantees.

## 1. Define what the user is waiting for

Distinguish `committed`, `projection ready` and `external sync pending/failed`.
A command may acknowledge committed business truth and a durable pending job.
Never describe a queued Google update, notification or projection as completed.
Existing per-item delivery handles and eligibility locks remain mandatory for
projected operational/bulk commands. Do not repeat a committed command to retry
its downstream deliveries.

Order's existing clients still require ready read models at response time. Their
managed transaction explicitly awaits only coordination/workflow barriers and
projection reconciliation with `barriersOnly`; Timeline/Notification stay deferred.
This compatibility path must not be widened to all consumers. A future client
migration can wait on the returned delivery handles without blocking the request.

Request critical path: authenticate/authorize, validate, write required business
truth + audit/outbox atomically, commit, serialize the outcome and invalidate the
relevant read surface. A service layer in the modular monolith is a local call;
removing pass-through folders does not replace reducing database round trips.

## 2. Post-commit delivery is asynchronous by default

Use `runBusinessEventTransaction` with one declared policy:

- Request adapters pass `deferConsumers: work => after(work)` through the owning
  service/application boundary. Services do not import Next runtime schedulers.
- Background/maintenance producers may declare `consumerMode: "worker"`.
- An absent/undefined scheduler leaves durable deliveries for recovery. It must
  never silently await all consumers in the original request.
- Explicit `consumerMode: "inline"` is for CLI/maintenance callers only; application
  source is rejected by the interaction-latency gate. Do not hide an inline drain
  in a callback collector, a helper, or `Promise.allSettled` after commit.
- Scheduler failure after commit does not turn the committed command into an
  apparent failed save. Log a sanitized operational signal; worker recovery owns
  retry. Never use an untracked `void promise` as durable delivery.

The authenticated notification worker checks ready push deliveries every three
seconds plus cycle duration. Lightweight ticks skip reminder scans, retention
cleanup and durable recovery. Full ticks retain their 15-second cadence and run
bounded durable recovery with `after()`. It claims consumers,
projections and Calendar jobs; it does not perform a full drift-repair scan each
cycle. Keep the notification worker enabled and monitor backlog age/dead deliveries.
Push provider requests run at most four at once, preserving FIFO per device; existing per-delivery leases,
subscription revision/access checks and retry backoff remain mandatory. A cycle
awaits all started lanes before returning, including failures.
The existing system-job maintenance path remains a second recovery entry point.

Explicit external operations such as creating a shipping label or verifying a
requested media copy may need to await a provider to confirm the requested result.
Document these dependencies. They do not authorize awaiting unrelated notifications
or workflow consumers. Never hold a database transaction during provider HTTP I/O.

## 3. Read surfaces and polling

Use separate list, summary, detail and edit-preparation read modes/DTOs. A detail
request must not fetch an all-user list, integration connection, dispatch capability
or global form context merely to discard them. Preserve live row/field scope,
entry-only sharing redaction and domain-owned reads. Do not expose broader source
records for the sake of fewer queries.

Bound list pagination and activity windows. Batch visible-row background reads;
do not assign every row an independent Server Action polling loop. Server Actions
are mutation RPCs and share a client action queue. Read/status HTTP endpoints must
retain the same authentication and domain checks, no-store responses, bounded
payloads and same-origin protection whenever they can record visibility.

Pure receipt reads do not acquire a parent mutation lock. Recording a view must
still lock the parent, recheck current access and check the content hash. Mark only
content actually visible in a focused tab; mounting a hidden component is not a view.
Batch at most 30 updates per work/mode/request; batch persistence as one upsert
statement, not 30 sequential writes under the parent lock. A server/action compatibility entry
point can remain without being used as a per-card poller.

## 4. Changed fields, notifications and refresh ownership

Send changed fields, not the whole form, for ordinary edits. Compare stable IDs,
not presentation labels/order, when diffing targets and shares. Null is an explicit
clear; undefined means unchanged. Server-side authorization and transition guards
remain authoritative. Unchanged shares must not be rewritten on every note save.

Expand a recipient set once; admin fanout must not recursively re-expand for each
recipient. Keep notification records/delivery intents in the business transaction;
provider push delivery remains outside it. Preserve scoped entry-only presentation.

Choose one owner for the post-save refresh. An action invalidating and returning
an updated route should not be followed automatically by another full `router.refresh`.
Scoped refreshes and explicit provider-sync buttons may have separate contracts.

## 5. Durable Calendar synchronization

`PersonalCalendarSyncDelivery` is coalesced by the existing Calendar link's
(userId, taskItemId). Task edits, cancellation, finalization and derived checklist
schedule changes enqueue in the same transaction as the source mutation. No link
means no implicit Calendar creation. An explicit connect/sync action retains its
provider-confirmation behavior.

A worker claims <=4 deliveries with SKIP LOCKED and a 180-second lease, executes
<=2 concurrently outside database locks, and reads current source/access before
calling Google, including active user, current TASK_VIEW capability and work edit
scope. Revoked access skips provider writes/deletes and acknowledges the obsolete
revision. Acknowledgement is conditional on lease token and revision. A new
mutation during an older provider call remains pending. Crashed leases expire.
Failures back off from 30 seconds to one hour and stop after eight attempts; dead
counts are surfaced to the existing job summary and sanitized logs. A new source
edit resets retry eligibility. Link deletion cascades obsolete delivery rows.

Save outcomes distinguish QUEUED from SYNCED. A post-response fast path is optional;
loss of that callback cannot lose the database intent. Deploy the additive migration
before the new app. Old app rollback leaves the table intact for later recovery.
No production data migration or Google write is implied by running unit tests.

## 6. Verification and rollout

Run `npm run check:interaction-latency`, `npm run test:interaction-latency`, existing
architecture checks, TypeScript and a production build. The new CI also runs the
Calendar migration/claim/rollback/lease tests against an isolated local PostgreSQL.
The source gate checks explicit delivery policies, bans inline application policy,
and prevents the receipt-card Server Action regression. It is a bounded source
check, not proof that every transitive external wait has been eliminated.

For changed hot paths, record warm/cold elapsed time, actual SELECT count separately
from transaction-control statements, payload/fixture shape, pool size, provider
behavior and measurement boundary. Compare like-for-like p50/p95 before/after on
staging. Do not present a mock test, isolated service read or target as browser latency.

The current pilot emits `[interaction-latency]` for detail/update/receipt service
phases >=1000 ms with only fixed phase, elapsedMs and outcome. This is a diagnostic
threshold, not a promised system-wide SLA; auth, browser queue and refresh may add
latency outside these phases. Never log task bodies, IDs, user identities, SQL text,
credentials or provider errors. Extend fixed-label timing to other measured hotspots.

See [rollout and audit](interaction-latency-rollout-20261213.md) for completed scope,
remaining verification and deliberately retained provider operations.


## Notification refresh latency

An arriving Ben push broadcasts a content-free invalidation hint to open clients
only after displaying the OS notification. Each visible surface reloads its
current authenticated endpoint; hints never supply counts/content or mark a
notification/message as read. Focus/resume refresh and no-push polling remain
available. Inbox summary and notification conversation fallback refresh every
five seconds; chat checks selected messages every two seconds (one while typing)
and checks a five-second freshness threshold for conversation summaries. Hidden
documents do not poll data.
Overlapping background loads are coalesced rather than repeatedly aborted.

These are scheduling intervals, not end-to-end delivery guarantees. Provider/OS
background scheduling, network time, permission checks and cycle execution add
latency. Real Android/iOS delivery must be measured on devices separately from
mock tests, provider HTTP acknowledgement and foreground UI invalidation.
