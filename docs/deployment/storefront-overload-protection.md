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
reloading. Do not replace the mount inode. No DB changes or migration are needed.

After approval/application: verify a normal visitor gets 200, the denied UA gets
403, admin/private public paths remain 404, and new P2024/P2028 cease. Do not use
login 200 alone as evidence that authenticated business pages work.

## Detection and operating checks

Run `node scripts/probe-storefront-availability.mjs` for two sequential, bounded
public probes. It exits nonzero on non-200, an 8s timeout or latency >=5s, providing
a machine-readable alert signal. An existing operator scheduler may invoke it
once/minute; alert on two consecutive failures or latency breaches, not one sample.
Monitor nginx REJECTED/429 rates and app P2024/P2028 summaries alongside Supabase
egress in the provider dashboard. Never log full URLs, auth cookies or DB URLs.

The probe does not install a scheduler or send notifications by itself. Configure
the existing monitoring destination explicitly before claiming automatic alerts
are enabled. Set Supabase billing/usage alerts in the provider UI; NAS logs alone
cannot provide authoritative egress totals.
