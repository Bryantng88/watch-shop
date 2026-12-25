#!/usr/bin/env bash
# Exercise the real runner using isolated fake Git/Docker/config; no NAS access.
set -Eeuo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
fixture="$(mktemp -d)"
trap 'rm -rf -- "$fixture"' EXIT
mkdir -p "$fixture/bin" "$fixture/config" "$fixture/source/ops/deployment"
cp "$root/ops/deployment/release-workspace.sh" "$root/ops/deployment/reattach-vendor-runtime.mjs" "$fixture/source/ops/deployment/"
cp "$root/compose.yaml" "$fixture/source/compose.yaml"
printf 'synthetic-runtime\n' > "$fixture/config/.env.production"
printf 'synthetic-build\n' > "$fixture/config/.env.build"
export FAKE_SHA=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
export FAKE_SOURCE="$fixture/source" FAKE_CALLS="$fixture/calls" FAKE_APP_STATE="$fixture/app-state"
cat > "$fixture/bin/git" <<'GIT'
#!/usr/bin/env bash
case "$1" in
 fetch) exit 0;;
 archive) tar -C "$FAKE_SOURCE" -cf - .;;
 rev-list) echo "$FAKE_SHA";;
 rev-parse) if [[ "$2" == --short=8 ]]; then echo aaaaaaaa; else echo "$FAKE_SHA"; fi;;
 *) exit 98;;
esac
GIT
cat > "$fixture/bin/docker" <<'DOCKER'
#!/usr/bin/env bash
set -eu
echo "$*" >> "$FAKE_CALLS"
case "$1" in
 build) echo 'Raw Docker build is unavailable on this fixture/NAS' >&2; exit 97;;
 inspect)
  if [[ "$2" == watch-shop-production-ben-worker ]]; then printf 'sha256:%064d\n' 1
  elif [[ "$2" == watch-shop-vendor-app ]]; then printf 'sha256:%064d\n' 3
  elif [[ "$2" == watch-shop-app-1 && "$*" == *'{{.Image}}'* ]]; then printf 'sha256:%064d\n' 2
  elif [[ "$*" == *State.Health.Status* ]]; then echo healthy
  elif [[ -f "$FAKE_APP_STATE" ]]; then echo watch-shop:release-aaaaaaaa
  else echo watch-shop:previous; fi;;
 image) printf 'sha256:%064d\n' 2;;
 tag) exit 0;;
 compose)
  if [[ "$*" == *'build ben-worker-release'* && "${FAKE_FAIL_WORKER:-0}" == 1 ]]; then exit 47; fi
  if [[ "$*" == *'backfill-purchase-request-work.ts --production --apply'* && "${FAKE_FAIL_BACKFILL:-0}" == 1 ]]; then exit 48; fi
  if [[ "$*" == *'up -d --no-deps app'* ]]; then touch "$FAKE_APP_STATE"; fi;;
 run) if [[ "$*" == *'--preflight'* && "${FAKE_FAIL_PREFLIGHT:-0}" == 1 ]]; then exit 49; fi; if [[ "$*" == *recovery-prepare-runtime.mjs* ]]; then [[ "${FAKE_FAIL_RECOVERY_PREPARE:-0}" != 1 ]]; elif [[ "$*" == *VENDOR_RUNTIME_IMAGE=sha256:* ]]; then [[ "${FAKE_FAIL_VENDOR:-0}" != 1 ]]; else [[ "$*" == *BEN_WORKER_IMAGE=sha256:* ]]; fi;;
 *) exit 96;;
esac
DOCKER
chmod +x "$fixture/bin/git" "$fixture/bin/docker"
export PATH="$fixture/bin:$PATH"
export RELEASE_TAG=production-fixture EXPECTED_RELEASE_SHA="$FAKE_SHA"
export WATCHSHOP_CONFIG_DIR="$fixture/config" WATCHSHOP_RELEASE_ROOT="$fixture/releases"
export WATCHSHOP_DOCKER_BIN="$fixture/bin/docker"
export WATCHSHOP_DATABASE_RECOVERY_ROOT="$fixture/recovery-root"
export WATCHSHOP_DATABASE_RECOVERY_STATE_DIR="$fixture/recovery-state" WATCHSHOP_DATABASE_RECOVERY_MAINTENANCE_DIR="$fixture/recovery-ingress"
mkdir "$WATCHSHOP_DATABASE_RECOVERY_STATE_DIR" "$WATCHSHOP_DATABASE_RECOVERY_MAINTENANCE_DIR"
if FAKE_FAIL_WORKER=1 bash "$root/ops/deployment/deploy-production-runner.sh" > "$fixture/first.log" 2>&1; then exit 1; fi
[[ -f "$fixture/releases/release-aaaaaaaa/.build-retry-allowed" ]]
if grep -q 'db-backup' "$FAKE_CALLS"; then exit 1; fi
if FAKE_FAIL_PREFLIGHT=1 bash "$root/ops/deployment/deploy-production-runner.sh" > "$fixture/preflight.log" 2>&1; then exit 1; fi
if grep -q 'db-backup' "$FAKE_CALLS"; then exit 1; fi
if grep -q 'up -d --no-deps app' "$FAKE_CALLS"; then exit 1; fi
touch "$WATCHSHOP_DATABASE_RECOVERY_MAINTENANCE_DIR/maintenance"
if bash "$root/ops/deployment/deploy-production-runner.sh" > "$fixture/maintenance.log" 2>&1; then exit 1; fi
grep -q 'Database recovery maintenance is active' "$fixture/maintenance.log"
rm "$WATCHSHOP_DATABASE_RECOVERY_MAINTENANCE_DIR/maintenance"
mkdir "$WATCHSHOP_DATABASE_RECOVERY_STATE_DIR/data-plane.lock"
if bash "$root/ops/deployment/deploy-production-runner.sh" > "$fixture/lease.log" 2>&1; then exit 1; fi
grep -q 'data-plane lease' "$fixture/lease.log"
rmdir "$WATCHSHOP_DATABASE_RECOVERY_STATE_DIR/data-plane.lock"
bash "$root/ops/deployment/deploy-production-runner.sh" > "$fixture/retry.log" 2>&1
grep -q 'Retrying the approved build from a fresh source archive' "$fixture/retry.log"
grep -q 'Production deployed successfully' "$fixture/retry.log"
[[ ! -f "$fixture/releases/release-aaaaaaaa/.build-retry-allowed" ]]
[[ "$(cat "$fixture/releases/current/RELEASE_COMMIT")" == "$FAKE_SHA" ]]
worker_line="$(grep -n 'build ben-worker-release' "$FAKE_CALLS" | tail -1 | cut -d: -f1)"
backup_line="$(grep -n 'db-backup' "$FAKE_CALLS" | head -1 | cut -d: -f1)"
[[ "$worker_line" -lt "$backup_line" ]]
creation_line="$(grep -n -- '--preflight' "$FAKE_CALLS" | tail -1 | cut -d: -f1)"
[[ "$worker_line" -lt "$creation_line" && "$creation_line" -lt "$backup_line" ]]
preflight_line="$(grep -n 'backfill-purchase-request-work.ts --production$' "$FAKE_CALLS" | tail -1 | cut -d: -f1)"
apply_line="$(grep -n 'backfill-purchase-request-work.ts --production --apply' "$FAKE_CALLS" | tail -1 | cut -d: -f1)"
app_line="$(grep -n 'up -d --no-deps app' "$FAKE_CALLS" | tail -1 | cut -d: -f1)"
[[ "$preflight_line" -lt "$backup_line" && "$app_line" -lt "$apply_line" ]]
if bash "$root/ops/deployment/deploy-production-runner.sh" > "$fixture/active.log" 2>&1; then exit 1; fi
export WATCHSHOP_RELEASE_ROOT="$fixture/backfill-failure-releases"
rm -f -- "$FAKE_APP_STATE"
if FAKE_FAIL_BACKFILL=1 bash "$root/ops/deployment/deploy-production-runner.sh" > "$fixture/backfill-failure.log" 2>&1; then exit 1; fi
grep -q 'Customer request transfer failed' "$fixture/backfill-failure.log"
grep -q 'Rolling the application image back to watch-shop:previous' "$fixture/backfill-failure.log"
[[ ! -e "$WATCHSHOP_RELEASE_ROOT/current" ]]
export WATCHSHOP_RELEASE_ROOT="$fixture/vendor-failure-releases"
rm -f -- "$FAKE_APP_STATE"
if FAKE_FAIL_VENDOR=1 bash "$root/ops/deployment/deploy-production-runner.sh" > "$fixture/vendor-failure.log" 2>&1; then exit 1; fi
grep -q 'Deployment failed vendor runtime verification' "$fixture/vendor-failure.log"
[[ ! -e "$WATCHSHOP_RELEASE_ROOT/current" ]]
grep -q 'VENDOR_RUNTIME_IMAGE=sha256:' "$FAKE_CALLS"
mkdir -p "$WATCHSHOP_DATABASE_RECOVERY_ROOT/private"
printf 'synthetic-private-paths\n' > "$WATCHSHOP_DATABASE_RECOVERY_ROOT/private/compose.production.env"
export WATCHSHOP_RELEASE_ROOT="$fixture/recovery-failure-releases"
rm -f -- "$FAKE_APP_STATE"
if FAKE_FAIL_RECOVERY_PREPARE=1 bash "$root/ops/deployment/deploy-production-runner.sh" > "$fixture/recovery-failure.log" 2>&1; then exit 1; fi
[[ ! -e "$WATCHSHOP_RELEASE_ROOT/current" ]]
export WATCHSHOP_RELEASE_ROOT="$fixture/recovery-success-releases"
rm -f -- "$FAKE_APP_STATE"
bash "$root/ops/deployment/deploy-production-runner.sh" > "$fixture/recovery-success.log" 2>&1
grep -q 'up -d --no-deps database-recovery' "$FAKE_CALLS"
if grep -q 'up -d database$' "$FAKE_CALLS"; then exit 1; fi
[[ "$(cat "$WATCHSHOP_RELEASE_ROOT/current/RELEASE_COMMIT")" == "$FAKE_SHA" ]]

echo 'PASS real runner: Compose worker build, failure before database boundary, safe fresh-source retry and active-release rejection'
