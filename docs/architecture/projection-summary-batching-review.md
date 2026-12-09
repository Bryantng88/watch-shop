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
