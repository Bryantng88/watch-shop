#!/usr/bin/env bash
# Uses an isolated nginx + mock origin: no production requests, ports or DB.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
D="${DOCKER_BIN:-docker}"
TMP="$(mktemp -d /tmp/watchshop-proxy-test.XXXXXX)"
NAME="watchshop-proxy-overload-test-$$"
cleanup() { "$D" rm -f "$NAME" >/dev/null 2>&1 || true; rm -f "$TMP/default.conf"; rmdir "$TMP"; }
trap cleanup EXIT
cp "$ROOT/ops/nginx/storefront-production.conf" "$TMP/default.conf"
cat >> "$TMP/default.conf" <<'MOCK'

server {
  listen 3000; access_log off;
  location = /api/public/slow { limit_rate 1; return 200 'slow mock response'; }
  location / { return 200 'mock origin'; }
}
MOCK
"$D" run -d --name "$NAME" --network none --add-host app:127.0.0.1 \
  -v "$TMP/default.conf:/etc/nginx/conf.d/default.conf:ro" nginx:1.28.0-alpine >/dev/null
"$D" exec "$NAME" nginx -t
status() { "$D" exec "$NAME" curl -sS --max-time 3 -o /dev/null -w '%{http_code}' -H 'Host: vinticwatches.vn' "$@"; }
for attempt in {1..20}; do
  if [[ "$(status http://127.0.0.1:8080/robots.txt 2>/dev/null || true)" == 200 ]]; then break; fi
  sleep 0.2
done
[[ "$(status http://127.0.0.1:8080/)" == 200 ]]
[[ "$(status -A meta-externalads/1.1 http://127.0.0.1:8080/products)" == 403 ]]
for path in /admin /api/admin/users /api/internal/jobs/run /login /api/health; do
  [[ "$(status "http://127.0.0.1:8080$path")" == 404 ]]
done
# Run inside the disposable container so docker-exec overhead cannot hide a
# burst. Forwarding-header spoofing/renamed UAs must not bypass global budgets.
burst() {
  "$D" exec "$NAME" sh -c '
    for n in $(seq 1 40); do
      curl -sS --max-time 3 -o /dev/null -w "%{http_code}\n" -H "Host: vinticwatches.vn" -H "CF-Connecting-IP: 192.0.2.$n" -A "changed-agent-$n" "http://127.0.0.1:8080/$1?brand=test-$n"
    done' sh "$1"
}
pages="$(burst products)"
analytics="$(burst api/analytics/events)"
page_denied="$(printf '%s\n' "$pages" | grep -c '^429$')"
analytics_denied="$(printf '%s\n' "$analytics" | grep -c '^429$')"
[[ "$page_denied" -gt 0 && "$analytics_denied" -gt 0 ]]
# This API zone is still empty: 20 requests fit its rate burst of 24, so
# concurrent 429s here demonstrate the shared work cap rather than rate limits.
concurrent="$("$D" exec "$NAME" sh -c '
  for n in $(seq 1 20); do
    (curl -s --max-time 1 -o /dev/null -w "%{http_code}\n" -H "Host: vinticwatches.vn" http://127.0.0.1:8080/api/public/slow || true) &
  done
  wait')"
concurrent_denied="$(printf '%s\n' "$concurrent" | grep -c '^429$')"
[[ "$concurrent_denied" -gt 0 ]]
[[ "$(status http://127.0.0.1:8080/_next/static/app.js)" == 200 ]]
[[ "$(status http://127.0.0.1:8080/robots.txt)" == 200 ]]
sleep 4
[[ "$(status http://127.0.0.1:8080/products)" == 200 ]]
printf '{"ok":true,"pageBurstRejected":%s,"analyticsBurstRejected":%s,"concurrentRejected":%s,"privatePathsHidden":true,"recovery":true}\n' "$page_denied" "$analytics_denied" "$concurrent_denied"
