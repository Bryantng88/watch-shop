#!/usr/bin/env bash
# Complete metadata for an already-running, explicitly reviewed release only.
set -Eeuo pipefail
die() { printf '[finalize] ERROR: %s\n' "$*" >&2; exit 1; }
[[ "${CONFIRMATION:-}" == FINALIZE ]] || die 'Explicit FINALIZE confirmation required'
[[ "${RELEASE_TAG:-}" =~ ^production-[a-zA-Z0-9._-]+$ ]] || die 'Invalid production tag'
for value in "${EXPECTED_RELEASE_SHA:-}" "${EXPECTED_PREVIOUS_SHA:-}"; do
  [[ "$value" =~ ^[a-f0-9]{40}$ ]] || die 'Exact target and previous pointer SHAs required'
done
[[ "${EXPECTED_APP_IMAGE:-}" =~ ^sha256:[a-f0-9]{64}$ ]] || die 'Reviewed immutable application image required'
[[ "${EXPECTED_MIGRATION_HISTORY:-}" =~ ^[a-f0-9]{64}$ ]] || die 'Reviewed migration history fingerprint required'
[[ "${EXPECTED_PRIMARY:-}" == nas || "${EXPECTED_PRIMARY:-}" == supabase ]] || die 'Recorded database primary required'
[[ "${EXPECTED_EPOCH:-}" =~ ^[1-9][0-9]*$ ]] || die 'Recorded database epoch required'
config_dir="${WATCHSHOP_CONFIG_DIR:-/share/WatchShop/app}"
release_root="${WATCHSHOP_RELEASE_ROOT:-/share/WatchShop/releases}"
recovery_state="${WATCHSHOP_DATABASE_RECOVERY_STATE_DIR:-/share/CACHEDEV1_DATA/WatchShopRecovery/state}"
maintenance_dir="${WATCHSHOP_DATABASE_RECOVERY_MAINTENANCE_DIR:-/share/CACHEDEV1_DATA/WatchShopRecovery/ingress}"
docker_bin="${WATCHSHOP_DOCKER_BIN:-/share/CACHEDEV1_DATA/.qpkg/container-station/bin/docker}"
control_root="$(git rev-parse --show-toplevel)"
for path in "$release_root" "$config_dir" "$recovery_state" "$maintenance_dir" "$control_root"; do
  [[ "$path" == /* && "$path" != / && "$path" != *:* && "$path" != *,* && "$path" != *$'\n'* ]] || die 'Unsafe host path'
  [[ -d "$path" && ! -L "$path" ]] || die 'Expected real directory missing'
done
# The runner container has its own CLI on PATH, rather than the NAS host's
# Container Station path. Match normal deployment's executable resolution.
if [[ ! -x "$docker_bin" ]] && command -v docker >/dev/null 2>&1; then
  docker_bin="$(command -v docker)"
fi
[[ -x "$docker_bin" ]] || die 'Docker executable missing'
git fetch --quiet origin main --tags
control_sha="$(git rev-parse HEAD)"
[[ "$control_sha" == "$(git rev-parse origin/main)" ]] || die 'Finalization control must be current main'
[[ -z "$(git status --porcelain --untracked-files=no)" ]] || die 'Finalization control checkout must be clean'
[[ "$(git cat-file -t "refs/tags/$RELEASE_TAG")" == tag ]] || die 'Annotated production tag required'
[[ "$(git rev-parse "refs/tags/$RELEASE_TAG^{commit}")" == "$EXPECTED_RELEASE_SHA" ]] || die 'Tag differs from approved target'
git merge-base --is-ancestor "$EXPECTED_RELEASE_SHA" "$control_sha" || die 'Target is outside current main history'
git merge-base --is-ancestor "$EXPECTED_PREVIOUS_SHA" "$EXPECTED_RELEASE_SHA" || die 'Refusing pointer rollback'
release_dir="$release_root/release-${EXPECTED_RELEASE_SHA:0:8}"
[[ -d "$release_dir" && ! -L "$release_dir" ]] || die 'Existing release workspace required'
[[ "$(cat "$release_dir/RELEASE_COMMIT")" == "$EXPECTED_RELEASE_SHA" && "$(cat "$release_dir/RELEASE_TAG")" == "$RELEASE_TAG" ]] || die 'Release metadata mismatch'
[[ ! -e "$release_dir/.build-retry-allowed" ]] || die 'Build-only workspace cannot be finalized'
for file in .env.production .env.build; do
  [[ -f "$config_dir/$file" && ! -L "$release_dir/$file" ]] && cmp -s "$config_dir/$file" "$release_dir/$file" || die 'Release environment differs from canonical configuration'
done
if [[ -e "$config_dir/.env.ops.production" || -e "$release_dir/.env.ops.production" ]]; then
  [[ ! -L "$release_dir/.env.ops.production" ]] && cmp -s "$config_dir/.env.ops.production" "$release_dir/.env.ops.production" || die 'Operations environment differs'
fi
[[ ! -e "$maintenance_dir/maintenance" ]] || die 'Recovery maintenance active'
lock="$recovery_state/data-plane.lock"
mkdir -- "$lock" || die 'Data-plane lease already held; preserve for inspection'
scratch=''
cleanup() {
  [[ -z "$scratch" ]] || rm -rf -- "$scratch"
  rmdir -- "$lock" || true
}
trap cleanup EXIT
[[ ! -e "$maintenance_dir/maintenance" ]] || die 'Recovery maintenance active'
[[ -L "$release_root/current" ]] || die 'Existing current pointer required'
previous_target="$(readlink "$release_root/current")"
[[ "$previous_target" == "$release_root/release-${EXPECTED_PREVIOUS_SHA:0:8}" &&
  ! -L "$previous_target" && "$(cat "$previous_target/RELEASE_COMMIT")" == "$EXPECTED_PREVIOUS_SHA" ]] || die 'Current pointer changed since review'
scratch="$(mktemp -d "$release_root/.finalize.XXXXXX")"
git ls-tree -d --name-only "$EXPECTED_RELEASE_SHA:prisma/migrations" > "$scratch/migrations"
[[ -s "$scratch/migrations" ]] || die 'Target migration inventory missing'
# Docker runs on the NAS host, while checkout can live inside the runner
# container. Materialize only committed control files on the shared host path.
mkdir "$scratch/control"
git archive "$control_sha" ops/deployment/verify-running-release.mjs ops/database/recovery-docker.mjs ops/database/recovery-environment.mjs | tar -x -C "$scratch/control"
# Run only clean current-main control code. Never execute an old release script.
# The pinned app image supplies Node; no image build, pull or retag is permitted.
"$docker_bin" run --rm --pull never --network none --user 0 --read-only --cap-drop ALL \
  --security-opt no-new-privileges --memory 128m --pids-limit 64 \
  -e "EXPECTED_RELEASE_SHA=$EXPECTED_RELEASE_SHA" -e "EXPECTED_APP_IMAGE=$EXPECTED_APP_IMAGE" \
  -e "EXPECTED_PRIMARY=$EXPECTED_PRIMARY" -e "EXPECTED_EPOCH=$EXPECTED_EPOCH" \
  -e "EXPECTED_MIGRATION_HISTORY=$EXPECTED_MIGRATION_HISTORY" \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v "$scratch/control/ops:/control/ops:ro" -v "$scratch/migrations:/expected-migrations:ro" \
  --entrypoint node "$EXPECTED_APP_IMAGE" /control/ops/deployment/verify-running-release.mjs > "$scratch/verification.json" \
  || die 'Verification failed; runtime and current pointer preserved'
[[ -s "$scratch/verification.json" ]] || die 'Verification receipt missing'
[[ ! -e "$maintenance_dir/maintenance" && "$(readlink "$release_root/current")" == "$previous_target" ]] || die 'State changed during verification'
# Preserve an immutable per-attempt record before atomically publishing current.
# If interrupted before the rename, this record proves verification only, not
# publication. Retrying requires a fresh verification and explicit pointer SHA.
receipt="$release_dir/FINALIZATION-$(date -u +%Y%m%dT%H%M%SZ)-${GITHUB_RUN_ID:-local}-${GITHUB_RUN_ATTEMPT:-1}.json"
[[ ! -e "$receipt" ]] || die 'Attempt receipt already exists'
printf '{"controlSha":"%s","previousSha":"%s","verification":' "$control_sha" "$EXPECTED_PREVIOUS_SHA" > "$scratch/receipt"
cat "$scratch/verification.json" >> "$scratch/receipt"
printf '}\n' >> "$scratch/receipt"
ln "$scratch/receipt" "$receipt" || die 'Cannot preserve finalization receipt'
ln -s "$release_dir" "$scratch/current"
mv -Tf -- "$scratch/current" "$release_root/current"
printf '[finalize] Completed existing release %s (%s); no service or database changes performed\n' "$RELEASE_TAG" "$EXPECTED_RELEASE_SHA"
