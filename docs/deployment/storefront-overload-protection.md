# Storefront overload protection

## Incident and boundaries

On 2026-12-07, a 60-second sample contained 1,869 requests, 1,756 declaring
`meta-externalads`, including 230 analytics POSTs and 331 filtered catalog GETs.
The application logged P2024/P2028 and public pages timed out. The incident deny
reduced load and restored public responses to roughly 1–2 seconds. This does not
prove the UA's identity or account for all Supabase egress.

`ops/nginx/storefront-production.conf` now defines origin-wide budgets. The proxy
is behind cloudflared; its peer IP is shared. Do not apply per-visitor limits to
that peer, or trust arbitrary CF-Connecting-IP/X-Forwarded-For headers. The global
budgets work even when agents rename themselves or rotate IPs. They protect
capacity, not fair access: a sustained distributed flood can still consume the
public budget and cause public 429s. Use verified edge rate limits/challenges for
that case. This change does not configure the Cloudflare account.

## Budgets and behavior

- HTML/catalog: 4 requests/second, immediate burst allowance 12.
- Public API: 12/second, burst 24, including direct image downloads.
- Next image transforms: 12/second, burst 24.
- These expensive routes share at most 8 concurrent requests in nginx.
- Analytics: separate 2/second, burst 4, at most 1 concurrent request.
- Static JS/CSS and robots remain available when catalog is saturated.
- Over-budget requests return 429 before reaching the application.
- The approved incident deny for declared `meta-externalads` remains 403.
- Admin/private paths remain 404 on the public host. Zalo's authenticated ingress
  and its existing signature/idempotency checks are unchanged.

These are conservative initial origin budgets, not a claim about maximum NAS
capacity. Inspect 429/latency rates during normal traffic before tuning. Do not
raise DB connection limits blindly: account for all app/worker instances and the
Supabase pooler/compute budget first.

## Application protection

Analytics drops declared crawler events before DB access. Every application
browser batches page-start events for 100ms (at most 10 pending plus one bounded
in-flight batch), with an 8s timeout and no retries. Normal session/product events
therefore share a request rather than competing for the single DB slot. Every server
process admits at most one analytics operation and four starts/second, with no
pending queue. Pool/connection failures open a ten-second cooldown. Its transaction
uses non-blocking advisory locking, a 500ms start wait and 3s transaction timeout;
the existing per-fingerprint event limit and event-id deduplication stay intact.
The slot remains held until actual work settles. This is load shedding: telemetry
can be dropped under pressure, while order/cart operations remain source-backed.
It is not a separate DB pool or a strict global quota across multiple processes.

Analytics failure logs are bounded to one summary/minute, without request payloads
or raw Prisma exception dumps. Nginx access logs expose URI (no query string),
status, request/upstream duration, limit status and the declared-crawler flag.
Canonical/noindex/nofollow and robots discourage filter crawling; they are
advisory only. Filter links do not prefetch Cartesian combinations.

## Verification and rollout

Run `bash scripts/smoke-storefront-proxy-overload.sh` on a Docker host. It runs a
disposable nginx with a mock origin and no network/ports/DB, checks private-route
denials, crawler denial, renamed-agent/header-spoofed bursts, recovery and static
asset access. Never load-test production.

Application source uses the official PR/release workflow. The proxy is an
independently mounted NAS config, not replaced by an application image. Before
applying its prepared config, inspect the live mount and compare the diff. Preserve
the current private allowlist/upstream. Back up that exact file, validate with
`nginx -t`, then reload only the storefront proxy. If validation fails, restore the
backup. Roll back by copying the backup into the same mounted file, validating and
reloading. Do not replace the mount inode. No schema migration is needed.

After approval/application: verify a normal visitor gets 200, the denied UA gets
403, admin/private public paths remain 404, and new P2024/P2028 cease. Do not use
login 200 alone as evidence that authenticated business pages work.

## Detection and operating checks

Run `node scripts/probe-storefront-availability.mjs` for two sequential, bounded
public probes. It exits nonzero on non-200, an 8s timeout or latency >=5s, providing
a machine-readable alert signal. The existing notification worker runs this same
probe in the background at most once/minute; it does not delay reminder/push calls.
Monitor nginx REJECTED/429 rates and app P2024/P2028 summaries alongside Supabase
egress in the provider dashboard. Never log full URLs, auth cookies or DB URLs.

The production `notifications` Compose service enables it using
`STOREFRONT_MONITOR_ENABLED=1` and `STOREFRONT_MONITOR_URL` (default public production
origin). Other manually provisioned workers do not enable it implicitly. The
existing internal-job authenticated endpoint accepts at most six fixed-path,
bounded observations; it never accepts target URLs. The worker retains at most
six unacknowledged samples and retries without losing samples collected in flight.

Two bad samples (HTTP failure/timeout or >=5s) create one ADMIN inbox notification
and a durable Ben push outbox entry. Two consecutive healthy samples create one
recovery notification. Replays, closely spaced duplicate workers and continued
failures do not reset read state or resend alerts. State is persisted under the
existing `SystemJobControl` key `STOREFRONT_AVAILABILITY_MONITOR`, locked together
with notification/outbox writes. Pause that control or disable the worker flag to
stop alerts. Active ADMIN recipients are resolved live; inbox display and push
delivery recheck ADMIN access after role revocation. No schema change is needed.
Ben recipients must have already enabled push on their device. The push carries
the incident/recovery summary and opens Ben; full inbox details remain in web
admin Notifications. No new Ben proxy allowlist is opened.

This monitor runs on the NAS, not an independent offsite service. If NAS/DB is
fully unavailable, alert delivery can be delayed until the internal endpoint and
DB recover; the buffer is bounded and cannot preserve an unlimited outage history.
Set independent uptime and Supabase billing/usage alerts in the provider UI for
coverage during complete NAS/DB outages and authoritative egress totals.
