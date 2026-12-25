# Chat connection recovery

Temporary NAS/network interruptions preserve the loaded roster, thread and draft.
The shared chat store exposes online/reconnecting/offline status instead of
placing transport errors in both the roster and composer. Brief reconnects stay
silent; after 1.5 seconds a small neutral status with an amber dot offers manual
retry. Offline is shown immediately. Desktop uses the roster; phone threads and
the standalone dock use the same notice component in their visible pane.

Expected request cancellation stays silent. A 20-second request deadline remains
a retryable timeout. Network failures and 5xx responses never expose fetch/abort
messages or server details to the UI. Business validation and authentication
failures remain distinct. Authentication changes still invalidate cached content
and drafts as before. Notification-summary outages do not alter chat connectivity.

Polling backs off during outages (up to 15 seconds when visible, 20 when hidden),
skips HTTP while the browser is offline, and wakes on online/focus/visibility.
Recovery requires the relevant roster/thread reads to succeed. Successful typing
or unrelated summary reads cannot prematurely clear a failed thread sync.

Failed sends keep their message and restored draft, with manual resend on that
message. Reconnect never automatically repeats a POST. Manual resend keeps the
existing request ID for server idempotency. No offline delivery queue is added.

Validation: `node scripts/check-chat-connection.cjs` exercises the actual store
with deterministic network/timer fixtures and renders the real notice in Chromium
at 220/390px. Checks cover cache/draft preservation, cancellation, timeout,
offline/online recovery, manual send idempotency, authentication and responsive
status display. Changed-file ESLint and domain layering pass. Full typecheck is
blocked by existing snapshot/dependency errors outside changed modules; full build
and live NAS outage testing are not validated here.
