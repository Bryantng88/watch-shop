# PR214 database commissioning and recovery

This is an explicit production topology change. The former NAS
`watch-shop-production-db-shadow` is an old restore fixture, NOT the new primary.
Never point production at that stale database. `compose.database-recovery.yaml`
provisions a separate durable production volume and no public PostgreSQL port.
It is an opt-in operational stack; normal application deployment cannot start it.

## Required private setup

1. Keep the existing Supabase project as the recovery target. Create a dedicated
   PRIVATE Supabase Storage bucket `watchshop-database-backups` and separate S3
   credentials. Do not reuse the NAS media bucket or expose a service/Storage key
   to NEXT_PUBLIC variables, screenshots, chat, source or browser responses.
2. Make a host-only copy of `ops/database/recovery.config.example.json`, mode 0600.
   Generate separate 32-byte random encryption and control secrets; use a unique
   key ID. Preserve the encryption key AND private profiles/config in an encrypted
   password manager or other external custody independent of the NAS. Record the
   actual external-custody verification date; a file on the NAS is not escrow.
3. Inventory ALL database writers and auxiliary producers by exact container name,
   including app/admin, vendor, notifications, Ben/Codex and any schedulers. An
   unlisted matching DATABASE_URL client blocks promotion. Back up existing private
   env files and list their canonical `/runtime/...` paths in config.
4. Provision dedicated distinct `watchshop_runtime_nas` / `watchshop_runtime_supabase` non-superuser/non-owner login roles using
   `recovery-commission.mjs PRIVATE_CONFIG --apply` through the tools image. This
   does not rotate an existing role. Explicitly test the configured credentials.
   Keep separate owner URLs for dump/restore/migrations. Deploy each existing
   Supabase client onto that runtime role BEFORE attempting promotion. The
   controller rejects privileged runtime clients: stopping containers alone is
   not enough to fence another connection using an owner credential.
5. Configure the separate recovery-drill PostgreSQL instance/database with a name
   ending `_recovery_drill`; no app or integration traffic may reach it. Backups
   are downloaded, checksum/authentication verified, decrypted and transactionally
   restored there. Do not reuse staging business data or a live Supabase schema.
6. Mount hostMaintenanceDir read-only at `/watchshop-recovery` in EVERY ingress proxy and
   add the maintenance check before any business route. The following unconditional check is for public/vendor proxies only; the private admin proxy must use the independent-recovery exception shown below:

   ```nginx
   if (-f /watchshop-recovery/maintenance) { return 503; }
   ```

   Test each admin/public/vendor/Ben host and API while the flag exists; all
   business writes must return 503. Recovery control itself must have an independent
   private operator path. Record tested ingress names and verification time; a
   partial host list is not acceptable. Verify DNS/proxy re-resolution when app
   containers are replaced. Do not remove ingress access controls.

7. Build the pinned `database-recovery` target and provision the opt-in Compose
   stack with private config/state/backup/runtime paths. The controller is privileged
   operational tooling: only it receives the Docker socket and database/backup keys.
   Its operator listener is bound only to NAS loopback `127.0.0.1:18468`, for the existing host-network private admin proxy. No external interface publishes it. The app receives only the private control URL and a
   separate shared control secret:

   ```dotenv
   DATABASE_RECOVERY_CONTROL_URL=http://database-recovery:8088
   DATABASE_RECOVERY_CONTROL_SECRET=<same private control secret>
   ```

   Do not copy these values into vendor/frontend build environments. Preserve all
   existing app AUTH_SECRET/OAuth/Codex/private ingress configuration.

8. Admin → System → Database và phục hồi: run a real backup, then restore drill.
   Off-site success means encrypted upload AND download/checksum verification.
   A green technical restore is not domain acceptance. Run login/permission,
   Work save/view/sharing, acquisition, stock, order, payment, vendor, projections
   and durable delivery checks on an isolated restored dataset, with real external
   integrations disabled. Record the exact reviewed release and acceptance date.

## Planned NAS promotion / planned return to Supabase

Use the admin preflight. Every check must pass and be fresh. The confirmation text
includes target and current primary epoch; stale clients cannot re-submit a switch.
The controller writes the durable job before starting, enables maintenance, stops
all producers, sets source runtime NOLOGIN and terminates its sessions, backs up
both target and final source, verifies the final source off-site, restores target,
compares complete public-table content fingerprints and sequence values, updates
canonical env files and recreates every client/pool. It commits the new epoch before
reopening ingress. The old primary remains fenced and old containers are retained.

A failed/interrupted switch leaves maintenance and an operator-inspection block.
Do not restart old clients or delete lock/maintenance files just to make the UI
available. Inspect the persisted transfer phase and per-client replacement IDs,
which database has accepted writes, private env snapshots and final backup ID.
Once new writes have been opened, rollback is a NEW transfer of the newest data.
Rolling back an app image must never revert database credentials/profile mappings.

## Disaster path and limits

Periodic encrypted snapshots are NOT synchronous replication or zero-loss failover.
The UI shows snapshot START time as the conservative data-loss boundary. Keep
multiple immutable recovery points; do not automatically overwrite the recovery
Supabase database every hour, which would also replicate corruption/deletions.

If the source is unreachable, the planned-transfer button deliberately refuses:
there can be no final source dump. Independently fence the old NAS/site, recover the
selected authenticated off-site artifact on an isolated/replacement host, show and
explicitly accept the data-loss interval, restore/validate Supabase, recreate ALL
clients on the new primary epoch and only then reopen. Restore the app host/media
as well if the entire NAS was lost. This emergency operation needs its own tested
operator evidence; do not describe a planned-transfer button as automatic disaster
recovery. Keep the private recovery config and command/image inventory outside NAS.

## Operational policy

Scheduled backups default to 60 minutes (configurable 15–1440). The controller
serializes them with manual jobs and runs a technical restore drill for each new
backup. A failed automatic operation backs off; show the last success age and alert
on missed RPO rather than declaring success from an upload request alone.

No remote backup is pruned automatically by this implementation. Establish an
explicit bucket retention/lifecycle policy after verifying several restore points;
monitor costs/capacity. Database dumps cover public schema, not NAS/S3 media bytes.

The controller's lock file lives OUTSIDE the business DB. An abrupt kill leaves it
behind and requires operator inspection, preventing a blind replay of a half-finished
restore. On a clean idle shutdown the lock is removed. Keep controller logs free of
provider stderr, full URLs, keys and raw SQL output containing business data.

Normal production release authorization/Environment approval remains unchanged.
Do not cut over merely because code is merged or a health endpoint is green.

PR214 also provides `recover` / `preflight-recovery` controller operations and the
admin emergency section. Recovery requires a matching technically verified NAS
backup, explicit acknowledgement of the snapshot data-loss boundary, and a fresh
fencing check. On the surviving NAS the controller stops its dedicated production
DB container, disables restart and disconnects every network before restoring
Supabase. On a replacement host, require a private external fencing proof naming
the old primary epoch, operator, verification time and `power-isolated` or
`network-isolated` method. No application URL switch can substitute for that proof.

Use `node ops/database/recovery-cli.mjs /run/secrets/recovery.json status` inside
the independent controller when the normal admin cannot authenticate because its
business DB is down. The CLI reads the control secret privately. For a selected
recovery point, run `preflight-recovery supabase EPOCH BACKUP_ID`, inspect status,
then `recover supabase EPOCH BACKUP_ID 'PHUC HOI SUPABASE EPOCH'`. This is a deliberate
infrastructure-operator action and accepts the snapshot data-loss interval.

Ingress receives ONLY the separate mode-0755 public flag directory read-only;
it must not receive the private state/config/backup directory. Mounting a mode-0700
state directory into an unprivileged nginx worker would silently defeat `-f` checks.
Runtime env files use runtime credentials for BOTH DATABASE_URL and DIRECT_URL;
`.env.ops.production` keeps owner credentials for migration/backup tools only.
The production release runner uses the same exclusive data-plane lease and refreshes
canonical runtime/ops configuration after acquiring it, so a build started before
a transfer cannot deploy the retired source URL afterward.

### Independent admin recovery page

Provision `operatorSecretHash` as SHA-256 of a separate random recovery code of at
least 32 characters, keep the plaintext code outside NAS, and configure the exact
HTTPS `operatorOrigin`. Never reuse AUTH_SECRET, the S3 key or the control secret.
`/recovery/database/` is served by the controller, not Next middleware/layout or
business authentication. It requires the independent code, keeps it only in browser
memory, throttles failures and checks the POST Origin. A known staff cookie does
not grant recovery access. The operator listener is published only on NAS loopback, never on external interfaces.

On the PRIVATE admin ingress only, forward `/recovery/database/` to the controller
and exempt that exact path from the business-maintenance gate:

```nginx
set $database_gate 0;
if (-f /watchshop-recovery/maintenance) { set $database_gate 1; }
if ($uri ~ "^/recovery/database/") { set $database_gate 0; }
if ($database_gate = 1) { return 503; }
location ^~ /recovery/database/ {
    proxy_pass http://127.0.0.1:18468;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Keep all current private-admin/Cloudflare controls. Never add this location to
public storefront or vendor ingress. Test the recovery login/control path while
business traffic is 503 and the application/DB are stopped. Record
`operatorIngressVerifiedAt`; NAS promotion requires this fresh evidence. Add
`DATABASE_RECOVERY_OPERATOR_URL=https://admin.vinticwatches.vn/recovery/database/`
only to the admin runtime env to display its bookmark link. When the entire NAS is
lost, run this pinned controller and private ingress on the replacement host and
use independently recorded fencing proof for the old site.

Supabase S3 access keys have project-wide Storage privileges and bypass RLS; they
are not scoped to this bucket. Creating the key requires explicit action-time
approval. Use it only in the private controller. The web/vendor/worker images and
browser never receive it. Credential creation and temporary private transfer require explicit authorization.
Creating an empty private bucket does not mean a real off-site backup has passed.

Before source runtime-role reprofiling and every primary transfer, update
`BEN_PRODUCTION_DATABASE_USER` to the runtime connection's username and
`DATABASE_PRIMARY_PROVIDER` to `nas` or `supabase`. PR214 preserves the exact
production origin/account/token checks while allowing the explicit NAS production
identity. It does not enable production-only features on staging. Namespace-sharing
Ben workers are recreated AFTER their new app peer, with hostname fields omitted,
network IDs remapped, volumes/env/security preserved and `/api/ready` connectivity
verified. Active AI jobs must drain before fencing; queued durable jobs are copied.
The NAS profile requires fsync, full_page_writes, synchronous_commit and page
checksums enabled. No public SQL port is published.

On QNAP, use an actual persistent data-volume path such as `/share/CACHEDEV1_DATA/WatchShopRecovery`; a manually created `/share/WatchShopRecovery` directory may live on the 16 MB RAM filesystem. Backup refuses tmpfs/ramfs and less than 256 MB free. Verify mounts and free capacity before commissioning.

### Controller filesystem identity

Run the controller with the dedicated deployment account UID/GID and only the Docker socket supplemental group. On this NAS these are UID 1000, GID 100 and socket GID 0. Set `DATABASE_RECOVERY_UID`, `DATABASE_RECOVERY_GID` and `DATABASE_RECOVERY_DOCKER_GID` explicitly. The existing mode-0700 state/backup directories belong to that account; chown the commissioned private config and backup files to the same account and retain mode-0600 files / mode-0700 directories (the separate ingress flag directory stays 0755). Do not relax world access or grant extra Linux capabilities. Root with all capabilities dropped cannot traverse another user's private directory. CI runs independent HTTP/auth with non-root UID, read-only root, dropped capabilities, writable temporary storage and actual Docker-socket group access.

List all polling producers explicitly in `backgroundClients` (notifications and the Ben worker on production). During a transfer their replacement containers are created but remain stopped until the target primary epoch is durably committed. Before any target producer/public traffic starts, the restored target itself must have an encrypted off-site snapshot and a successful independent restore drill. This makes a verified NAS recovery point available immediately after the first promotion, rather than waiting for the first hourly backup. The previous source remains fenced on every failure.

### Preserving existing server access under RLS

The source currently enables RLS without policies on `Bank` and `ProductImage`; the old owner connection bypasses it. A plain non-owner role would silently lose those rows. Commissioning grants a named policy only on those two reviewed tables. Its predicate allows only the two configured server runtime role names (`current_user::text`); anonymous/authenticated frontend roles remain denied. No BYPASSRLS or superuser capability is granted. The policy uses role-name values rather than role dependencies, so independent restore drills do not need production login roles. An unreviewed RLS-enabled table blocks commissioning. Before enabling a target, compare owner/runtime row counts for both tables and verify the actual login.


Pin the commissioned Docker daemon ID, exact NAS database container ID and PostgreSQL system identifier in private config before promotion. Container names/Compose labels alone do not identify the original host. A recreated container/cluster requires explicit identity review and rebinding; never silently accept a fresh volume. Emergency recovery may fence the managed database only when daemon and container pins match. A replacement/unreachable host instead requires a fresh independent power/network-isolation proof for the old NAS and current epoch. Routine application releases must never start a retired/fenced NAS database automatically.


A private `compose.production.env` opts the approved production runner into building and updating only the recovery-controller service. It never starts/restarts the NAS database or drill service during ordinary application releases. Under the shared data-plane lease, runtime preparation validates the recorded current primary, authenticates its restricted role, preserves all unrelated app settings, stores private pre-change snapshots, and separates runtime and operations credentials. It refuses missing initialized state or pending/blocked transfers. The main app/vendor/notifications/Ben rollout then consumes that same current profile. No automatic NAS promotion occurs during code deployment.


The containerized production runner must see the private Compose metadata file at `/share/CACHEDEV1_DATA/WatchShopRecovery/private/compose.production.env` read-only, the shared `state` directory at the identical host path read-write, and the maintenance `ingress` directory read-only. Mount these exact paths in addition to the existing runner/config/release/backup/socket binds. Do not grant a broad `/share` mount or copy private database/S3 credentials into the runner image. The Docker daemon resolves the controller's private secret-file bind sources on the host. Verify the paths as the actual runner UID before releasing.
