# GitHub Actions production runner on QNAP NAS

This repository deploys production only from a `production-*` tag that points
to the current `main` commit. The GitHub-hosted control plane dispatches the job,
but all production commands run locally on the NAS through a self-hosted runner.

## Security model

- Use a dedicated, non-admin NAS account for the runner.
- Give that account access only to the runner directory, `/share/WatchShop`, and
  the Container Station Docker command required by this deployment.
- Do not put `.env.production`, `.env.build`, SSH keys, or NAS passwords in the
  repository or GitHub Actions secrets. They remain on the NAS.
- Do not attach the `watch-shop-production` label to a general-purpose runner.
- Do not run untrusted pull-request workflows on this production runner.
- Configure the GitHub `production` Environment with required reviewers so a tag
  cannot deploy until an authorized person approves it.

## 1. Prepare NAS directories

Create these directories as the dedicated runner account:

```text
/share/WatchShop/app
/share/WatchShop/releases
/share/WatchShop/backups/database
```

Keep the existing production files here:

```text
/share/WatchShop/app/.env.production
/share/WatchShop/app/.env.build
```

Ensure `.env.production` defines `DB_BACKUP_DIR` as
`/share/WatchShop/backups/database` (or another persistent NAS path). Restrict
both environment files so only the deployment account can read them.

The default Docker executable is:

```text
/share/CACHEDEV1_DATA/.qpkg/container-station/bin/docker
```

If the NAS uses a different path, set the repository variable
`WATCHSHOP_DOCKER_BIN` to the correct absolute path.

## 2. Build the runner container

QNAP's host libraries can be older than the minimum required by the official
GitHub runner. This NAS therefore runs the official runner binaries inside the
repository's Ubuntu-based image instead of executing them directly on the host.
The image contains system compatibility packages and the Docker client; the
runner archive still comes directly from GitHub and must have its published
SHA-256 verified. The client reaches the NAS Docker daemon through its socket.

Build `ops/deployment/nas-runner.Dockerfile` on the NAS as
`watch-shop-actions-runner:local`. The container needs these mounts:

```text
/share/WatchShop/actions-runner -> /runner
/share -> /share
/var/run/docker.sock -> /var/run/docker.sock
```

Run it as the dedicated runner account's numeric UID/GID and add the numeric
group that owns `/var/run/docker.sock`. Do not run it as a privileged container.

## 3. Register a dedicated runner

In GitHub, open the repository and go to **Settings > Actions > Runners > New
self-hosted runner**. Select Linux and the NAS CPU architecture, then run the
exact download and configuration commands GitHub displays while signed in as
the dedicated NAS account.

Run `config.sh` once inside the runner image with the short-lived registration
token supplied by GitHub. During configuration:

- give the runner a recognizable name such as `watch-shop-nas-production`;
- add the custom label `watch-shop-production`;
- use a dedicated runner work directory;
- keep the runner work directory inside `/runner` so it persists on the NAS;
- configure Container Station to restart the runner container automatically.

Registration tokens are short-lived. Generate one from GitHub only when the NAS
is ready. Never paste the token into source files or chat.

## 4. Configure GitHub production protection

Create an Environment named `production` under **Settings > Environments** and:

1. Add the owner as a required reviewer.
2. Disable self-review when that option is available.
3. Restrict deployment branches and tags to protected production tags as
   supported by the repository plan.

Add these optional repository variables under **Settings > Secrets and
variables > Actions > Variables** only when the defaults do not match the NAS:

| Variable | Default |
| --- | --- |
| `WATCHSHOP_CONFIG_DIR` | `/share/WatchShop/app` |
| `WATCHSHOP_RELEASE_ROOT` | `/share/WatchShop/releases` |
| `WATCHSHOP_DOCKER_BIN` | `/share/CACHEDEV1_DATA/.qpkg/container-station/bin/docker` |
| `WATCHSHOP_KEEP_RELEASES` | `5` |

These values are paths, not credentials.

## 5. Validate before the first deployment

From an interactive shell running as the runner account, verify:

```bash
test -r /share/WatchShop/app/.env.production
test -r /share/WatchShop/app/.env.build
/share/CACHEDEV1_DATA/.qpkg/container-station/bin/docker version
/share/CACHEDEV1_DATA/.qpkg/container-station/bin/docker compose version
```

The workflow also requires GNU `bash`, `git`, `tar`, `find`, `sort`, `tail`,
`cut`, and `mktemp` on the runner host.

## 6. Release

Make sure the intended commit is the current `origin/main`, then create and push
an annotated production tag:

```bash
git tag -a production-YYYYMMDD-description -m "Production: description"
git push origin production-YYYYMMDD-description
```

GitHub queues the production job and waits for Environment approval. After
approval, the NAS runner:

1. verifies the tag points to the current `origin/main`;
2. creates an immutable release directory;
3. builds the app and operations images;
4. backs up the database;
5. applies Prisma migrations and refreshes the Watch List projection;
6. starts the application and waits for Docker health checks;
7. restores the previous application image if health checks fail;
8. retains the newest configured number of release directories.

Database migrations are forward-only and are not automatically reversed by an
application rollback. Production migrations must therefore remain backward
compatible with the previously deployed application image.

## Emergency controls

- Stop the runner service to prevent new deployments immediately.
- Cancel a queued or running workflow in the GitHub Actions UI.
- Do not delete the current and previous Docker images until the release has
  been verified.
- Review the Actions log and the release metadata files `RELEASE_TAG`,
  `RELEASE_COMMIT`, and `PREVIOUS_IMAGE` when diagnosing a failed deployment.

## Finalize an inspected release that is already running

Use this only when an approved deployment passed the database/application
boundary, its exact application image is still running, and a later verification
failure prevented publication of `releases/current`. Fix the underlying failure
first. A failed workflow remains failed; finalization creates a separate audit
record and does not change the original run's conclusion.

Do not delete `.build-retry-allowed`, clear a recovery lock, retag an image, or
rerun migrations to bypass the existing build-only retry guard. Normal deployment
and its tag-at-current-main rule remain unchanged.

After reviewing the original deployment logs and live runtime, obtain explicit
authorization for the exact existing target SHA and app image digest. Dispatch
**Deploy production to NAS** from **main** with:

| Input | Value |
| --- | --- |
| `operation` | `finalize` |
| `confirmation` | `FINALIZE` |
| `release_tag` | Existing annotated `production-*` tag |
| `expected_sha` | Full approved target commit SHA |
| `expected_app_image` | Inspected immutable running app `sha256:â€¦` ID |
| `expected_previous_sha` | Full commit currently referenced by `releases/current` |
| `expected_primary` | Recorded database primary: `nas` or `supabase` |
| `expected_epoch` | Recorded positive database epoch |
| `expected_migration_history` | SHA256 fingerprint of the explicitly inspected migration history |

Before requesting approval, inspect migration history using the existing app's
runtime identity with a read-only query. Review names/checksums and unfinished
entries, including legacy entries not present in the target source tree. Do not
delete history or grant extra database privileges to make this pass. The approved
fingerprint binds **all** records, their checksums and completion/rollback times;
any subsequent history change fails verification. A completed legacy migration
is accepted only as part of that explicitly reviewed fingerprint. Every target
migration must still be completed and no migration may remain unfinished.

To collect the fingerprint (prints only a digest and counts; inspect names and
checksums separately before approval), use the existing Docker CLI and app:

```bash
docker exec -i watch-shop-app-1 node <<'NODE'
const { PrismaClient } = require('@prisma/client');
const { createHash } = require('node:crypto');
const p = new PrismaClient();
(async () => {
  const rows = await p.$queryRawUnsafe('SELECT migration_name, checksum, finished_at, rolled_back_at FROM public._prisma_migrations');
  const entries = rows.map(r => JSON.stringify([
    r.migration_name, r.checksum,
    r.finished_at ? new Date(r.finished_at).toISOString() : null,
    r.rolled_back_at ? new Date(r.rolled_back_at).toISOString() : null,
  ])).sort();
  console.log(JSON.stringify({ fingerprint: createHash('sha256').update(JSON.stringify(entries)).digest('hex'),
    records: rows.length, unfinished: rows.filter(r => !r.finished_at && !r.rolled_back_at).length }));
})().catch(() => { console.error('MIGRATION_HISTORY_INSPECTION_FAILED'); process.exitCode = 1; })
  .finally(() => p.$disconnect());
NODE
```

The user must approve the same protected `production` Environment. If its ref
policy does not permit dispatch from protected main, stop for an explicit policy
review; do not bypass protection or create a substitute production tag.

The finalizer uses clean **current-main control code**, while the existing target
must be an ancestor of that control commit. This permits the repair code to be
reviewed and merged after the application release. It cannot start an older app:
the target must already be the running app's exact image, and the old pointer
must match the reviewed SHA and be an ancestor of the target. No tag is created
or moved by this operation.

Under the shared data-plane lease, it requires matching workspace metadata and
canonical environment files, absence of maintenance/build-retry markers, healthy
stable app/Ben/vendor/notification/controller/proxy containers, correct Ben
namespace and release revision, matching vendor and notification image/database
profiles, private vendor surface and valid nginx configuration. Read-only probes
verify connectivity, **completed target migrations and the exact reviewed history fingerprint**, authenticated recovery
primary/epoch, no blocked/pending transfer, and a matching restore drill verified
within 24 hours. Missing provisioned services fail closed in this initial flow;
it does not adopt an unknown runtime topology.

Only after all checks pass does it preserve a `FINALIZATION-<time>-<run>-<attempt>.json`
receipt and atomically replace `releases/current`. The receipt records successful
verification, not proof of pointer publication if interrupted before the atomic
rename. A retry must repeat verification with the actual reviewed previous SHA.
The finalizer never builds/pulls/retags images, restarts services, runs business
backfills/projection refreshes, writes database data, changes primary/epoch,
clears recovery locks, or removes old releases. A probe failure preserves the
running services and current pointer for inspection.


## QNAP build output

The legacy `Unknown system error -10 ... mkdir /app/.next/...` is an observed overlay2 build failure on this NAS; it is not a TypeScript failure or database outage. The current Dockerfile keeps Next's parallel output in a bounded 2 GiB tmpfs mount, then serially archives standalone/static artifacts into image layers. Runtime extracts the same artifacts with the nextjs UID/GID; build credentials remain a BuildKit secret. Do not fall back to the legacy builder with this Dockerfile: it cannot handle the required secret mount. Do not delete Docker storage or restart the Docker daemon to work around this build error.


## Ben worker image depth

Repeatedly layering each Ben release on the previous release can exhaust Docker
storage-driver layer depth (`max depth exceeded`) during container creation,
even when the image build succeeds. The release Dockerfile copies the deployed
filesystem into a fresh scratch stage before applying the reviewed protocol
files. This preserves deployed CLI/launcher files while bounding image layers.
The guarded reattachment still copies the existing container's complete runtime
configuration, mounts, user, restrictions and environment; image defaults are
not used as a substitute for that configuration.

Before any database work or application replacement, the runner creates and
removes a never-started Ben candidate with the same guarded configuration. An
image-creation or cleanup failure aborts the release at that boundary. The later
running-worker connectivity check and app/worker rollback remain mandatory.
Do not delete Docker storage, weaken runtime restrictions, or bypass attachment
checks to work around an exhausted image chain.
