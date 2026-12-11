# Dashboard and finance projection batching

The registered global dashboard and finance summaries previously rebuilt their complete source rollups once per matching delivery. A burst of 20 payment events could perform 20 dashboard and 20 finance builds, in addition to required entity projections.

Only these two full-source builders opt into `batchAcrossEvents`. Claimed deliveries first run their other builders with bounded concurrency, then run each matching global summary once, sequentially. Summaries see source state after entity builders have finished. Calculations, subscriptions, projection versions and stored payloads are unchanged; no migration is required.

Periodic maintenance uses its existing claimed batch. After-commit processing claims its requested event and drains up to 19 other ready deliveries through the same batch path. Existing SQL claim locks, blocked coordination/workflow barriers, retry limits and delivery statuses remain authoritative. A delivery is acknowledged only after its entity builders and every required summary succeed. A failed summary fails all dependent deliveries for durable retry; unrelated deliveries may complete. A crash leaves claimed rows recoverable through the existing lease timeout.

The grouping unit is one claim batch, not a time debounce or global cross-worker cache. Separate workers/batches may still rebuild the same summary. Isolated events still rebuild immediately. No events are dropped, and entity projections are never grouped across different objects. The legacy direct dispatcher remains compatible and retains individual builds.

Verification:
- Unit orchestration checks: 20 entity builds -> 1 dashboard + 1 finance build; mixed subscriptions; summary failure and entity retry.
- Isolated PostgreSQL CI test uses audit triggers to count actual summary writes, tests 20 pending deliveries, after-commit draining, an unclaimable BLOCKED delivery, injected finance-write failure and subsequent retry.
- Existing projection timing instrumentation wraps actual builder execution. Compare production/staging queue age, per-builder durations and source/query latency before claiming an end-user speedup.

Local PostgreSQL verification is unavailable: the environment has no database service/image and Docker Hub returns Service Unavailable. CI provisions PostgreSQL explicitly. No production data or deployment was changed.

Remaining audit items are separate from this optimization: versioned/atomic full rebuild publication, empty-store bootstrap on read, readiness freshness, and measured query/index tuning. They should not be mixed into this change without their own consistency tests.

Coverage audit also found `media.post.watch.gallery.copied` declared a projection consumer without a matching builder. It is an audit receipt emitted in the same transaction as `media.post.created`; the created event already updates the media board. Removing only the receipt's redundant projection requirement avoids failed/retried no-builder deliveries while preserving the receipt and other consumers. Registry coverage tests assert both sides.

## Atomic rebuild and readiness follow-up

Registered event/repair builders and public projection write helpers now publish inside a transaction guarded by a PostgreSQL transaction advisory lock per projection key. Full rebuild deletion and insertion commit together: concurrent readers retain the prior committed rows and failures roll back. Event writers and explicit repair scripts use the same lock so a repair cannot overwrite a concurrent event update. Nested helpers reuse their caller's transaction and reentrant lock. Distinct projection keys can still build concurrently. The transaction has a 120-second timeout and 10-second connection wait; exceeding either fails durably rather than exposing partial output. Large datasets must be measured against this bound; no claim of unlimited rebuild capacity is made.

Readiness uses an indexed existence query rather than COUNT, with caches and in-flight checks scoped to each database client and projection version/policy. Bootstrap compatibility rechecks emptiness inside the projection lock, preventing concurrent processes from rebuilding a populated store repeatedly. Successful empty results are cached for 30 seconds in the caller process; they are not a durable initialization marker across processes. Transaction callers do not populate a long-lived readiness cache. Readiness indicates availability, not proof that every pending event has been processed.

Dashboard and finance GET applications select read-only readiness. If no projected row exists they return their existing source calculation, coalescing concurrent source reads without retaining the result. No repair/write is triggered by those reads. Maintenance now checks the finance singleton as well as dashboard. Other existing surfaces retain their protected empty-store bootstrap for compatibility; converting them to read-only initialization requires defining their empty-state/fallback UX separately.

PostgreSQL regression coverage includes visibility of the old snapshot while rebuild writes are uncommitted, rollback after exceptions and returned failure results, 20 concurrent readiness calls, independent-client lock coordination and read-only readiness, plus coalesced source reads. The existing batch/failure tests rerun with atomic writers enabled. No schema migration or change to financial formulas is needed.
