#!/usr/bin/env bash
# Isolated host fixture; never contacts production, Docker, or a real remote.
set -Eeuo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
fixture="$(mktemp -d)"
trap 'rm -rf -- "$fixture"' EXIT
trap 'cat "$fixture/result" "$fixture/success" 2>/dev/null || true' ERR
mkdir -p "$fixture/bin" "$fixture/config" "$fixture/releases/release-aaaaaaaa" "$fixture/releases/release-bbbbbbbb" "$fixture/state" "$fixture/ingress" "$fixture/control"
export FAKE_MAIN=cccccccccccccccccccccccccccccccccccccccc FAKE_SHA=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
export FAKE_CALLS="$fixture/calls" FAKE_CONTROL="$fixture/control"
export FAKE_SOURCE="$root"
cat > "$fixture/bin/git" <<'GIT'
#!/usr/bin/env bash
case "$1" in
 fetch) exit 0;;
 archive) tar -C "$FAKE_SOURCE" -cf - ops/deployment/verify-running-release.mjs ops/database/recovery-docker.mjs ops/database/recovery-environment.mjs;;
 rev-parse) case "$2" in --show-toplevel) echo "$FAKE_CONTROL";; refs/tags/*) echo "$FAKE_SHA";; *) echo "$FAKE_MAIN";; esac;;
 status) exit 0;;
 cat-file) echo "${FAKE_TAG_TYPE:-tag}";;
 merge-base) [[ "${FAKE_NON_ANCESTOR:-0}" != 1 ]];;
 ls-tree) echo 20260101_init;;
 *) exit 98;;
esac
GIT
cat > "$fixture/bin/docker" <<'DOCKER'
#!/usr/bin/env bash
echo "$*" >> "$FAKE_CALLS"
[[ "$1" == run && "$*" == *verify-running-release.mjs* && "$*" == *'--pull never'* ]] || exit 97
[[ "${FAKE_VERIFY_FAIL:-0}" != 1 ]] || exit 46
printf '{"version":1,"sha":"%s"}\n' "$FAKE_SHA"
DOCKER
chmod +x "$fixture/bin/git" "$fixture/bin/docker"
export PATH="$fixture/bin:$PATH"
export CONFIRMATION=FINALIZE RELEASE_TAG=production-fixture EXPECTED_RELEASE_SHA="$FAKE_SHA"
export EXPECTED_PREVIOUS_SHA=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
export EXPECTED_APP_IMAGE=sha256:1111111111111111111111111111111111111111111111111111111111111111
export EXPECTED_PRIMARY=nas EXPECTED_EPOCH=1 GITHUB_RUN_ID=123 GITHUB_RUN_ATTEMPT=1
export EXPECTED_MIGRATION_HISTORY=1111111111111111111111111111111111111111111111111111111111111111
export WATCHSHOP_CONFIG_DIR="$fixture/config" WATCHSHOP_RELEASE_ROOT="$fixture/releases"
export WATCHSHOP_DATABASE_RECOVERY_STATE_DIR="$fixture/state" WATCHSHOP_DATABASE_RECOVERY_MAINTENANCE_DIR="$fixture/ingress"
export WATCHSHOP_DOCKER_BIN="$fixture/bin/docker"
target="$fixture/releases/release-aaaaaaaa"
previous="$fixture/releases/release-bbbbbbbb"
printf '%s\n' "$FAKE_SHA" > "$target/RELEASE_COMMIT"
printf '%s\n' "$RELEASE_TAG" > "$target/RELEASE_TAG"
printf '%s\n' "$EXPECTED_PREVIOUS_SHA" > "$previous/RELEASE_COMMIT"
for file in .env.production .env.build; do
  printf 'fixture\n' > "$fixture/config/$file"
  cp "$fixture/config/$file" "$target/$file"
done
ln -s "$previous" "$fixture/releases/current"
reject() {
  if "$@" bash "$root/ops/deployment/finalize-production-runner.sh" > "$fixture/result" 2>&1; then cat "$fixture/result"; exit 1; fi
  [[ "$(readlink "$fixture/releases/current")" == "$previous" ]]
  [[ -z "$(find "$target" -name 'FINALIZATION-*' -print)" ]]
}
reject env CONFIRMATION=DEPLOY
reject env EXPECTED_MIGRATION_HISTORY=''
reject env FAKE_TAG_TYPE=commit
reject env FAKE_NON_ANCESTOR=1
reject env EXPECTED_PREVIOUS_SHA=dddddddddddddddddddddddddddddddddddddddd
touch "$target/.build-retry-allowed"
reject env
rm "$target/.build-retry-allowed"
printf 'different\n' > "$target/.env.production"
reject env
cp "$fixture/config/.env.production" "$target/.env.production"
touch "$fixture/ingress/maintenance"
reject env
rm "$fixture/ingress/maintenance"
mkdir "$fixture/state/data-plane.lock"
reject env
[[ -d "$fixture/state/data-plane.lock" ]]
rmdir "$fixture/state/data-plane.lock"
reject env FAKE_VERIFY_FAIL=1
[[ ! -e "$fixture/state/data-plane.lock" ]]
# The real runner has Docker on PATH but not at the NAS-host default path.
# Prove fallback reaches the verifier while preserving state on probe failure.
reject env WATCHSHOP_DOCKER_BIN="$fixture/nonexistent-host-docker" FAKE_VERIFY_FAIL=1
grep -q 'Verification failed; runtime and current pointer preserved' "$fixture/result"
export WATCHSHOP_DOCKER_BIN="$fixture/nonexistent-host-docker"
bash "$root/ops/deployment/finalize-production-runner.sh" > "$fixture/success" 2>&1
[[ "$(readlink "$fixture/releases/current")" == "$target" ]]
[[ "$(find "$target" -name 'FINALIZATION-*' -type f | wc -l)" -eq 1 ]]
[[ ! -e "$fixture/state/data-plane.lock" && ! -e "$target/.build-retry-allowed" ]]
grep -q 'no service or database changes performed' "$fixture/success"
if grep -Eq 'compose|build|retag|migrate|backfill|up -d' "$FAKE_CALLS"; then exit 1; fi
echo 'PASS finalization: configured Docker and PATH fallback, exact identity, metadata, canonical env, lease, failure preservation and verified pointer publication'
