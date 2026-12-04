# Purchase requests in Personal Work

Customer requests retain their PurchaseRequest source and order rules. The operational purchase-request queue is retired; old links redirect to Personal Work. No source records, old tickets, or history are deleted.

A durable personal-work consumer handles purchase_request.created and purchase_request.items_added. One stable task identity per request plus transaction locks prevents duplicate tasks on retry. Only an active SALE_ADMIN receives new work; an eligible existing assignee is retained. Missing or ambiguous recipients fail visibly in durable delivery and can be retried after configuration is corrected. No arbitrary SALE fallback is used.

Protected customer contact data is loaded separately under ORDER_VIEW. Order creation and source cancellation retain ORDER_CREATE/ORDER_UPDATE requirements. Sharing a task does not grant those permissions. Opening work does not create an order. A confirmed source result closes work only when no checklist entries remain unfinished; otherwise source resolution is recorded and the remaining work stays open.

## Staging rollout

Build from the recorded immutable integration revision. Preserve the current staging app configuration, private ingress and worker volumes. No schema change or production access is required. Verify exactly one active SALE_ADMIN before activation. Run the SQL acceptance script only in an isolated disposable purchase_work_test database. It refuses the live staging database.

Before removing the old queue, inspect existing open requests with `node --import tsx scripts/backfill-purchase-request-work.ts` (dry run). Apply only on the authorized staging environment after reviewing the counts. The idempotent backfill retains source status/history and creates the corresponding personal work. Never execute this against production as part of staging deployment.

Keep the previous staging app for rollback. Existing queued business events have no personal-work delivery yet; open-request backfill covers pre-deployment requests, while subsequent events create durable delivery normally. No bulk source mutation or automatic order creation is performed.

## UI

Watch media/service and operational media/shipping use blue only for active processing; other processing states are neutral. The operational row action menu reuses AdminRowActionMenu and existing carrier commands. Sale status retains its existing distinct presentation.

## Production promotion

The production runner first executes a read-only routing/backfill preflight using the candidate operations image. Exactly one active SALE_ADMIN must be configured; otherwise deployment stops before database writes or app replacement. Normal database backup and forward-only migrations remain mandatory, including PR192 nullable view-receipt columns.

After the new app becomes healthy and the old app has stopped, the runner executes the idempotent open-request backfill with explicit `--production --apply`. This covers requests committed while the image was building. New requests use durable events. A request closed concurrently is skipped without creating work. If transfer fails, the existing app rollback path runs; additive work/history is retained and database migrations are not reversed. Production apply is refused without the explicit flag and expected public application host. This production data step is part of the exact release confirmation; staging authorization alone never runs it.
