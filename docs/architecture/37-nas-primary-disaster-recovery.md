# NAS primary and Supabase disaster recovery

Status: implementation in PR214; not enabled on production until release gates pass.

The approved target is one writable PostgreSQL primary on the NAS. Supabase is an
external encrypted-backup destination and a deliberately promoted recovery target.
There is no best-effort dual write and no latency-triggered automatic failover.

## Control and data planes

Business commands keep the shared Prisma client and existing transactions. Runtime
DATABASE_URL and operational DIRECT_URL must name the same active database; the
migration/backup URL is never left pointing at the retired primary. Every producer,
including admin, public site, vendor portal and background workers, participates in
a transfer. Unmanaged clients or a missing producer inventory block the operation.

The admin System database panel shows primary, last successful off-site backup,
restore verification, age/RPO, operation progress and sanitized audit history. It
submits bounded named operations to a separate durable control plane. The web app
must never receive the Docker socket, SQL superuser secret, backup encryption key,
or Supabase Storage key. Do not store recovery state/jobs solely in the active
business database. Keep an independent operator procedure for a dead database and
for loss of the entire NAS; switching databases alone cannot replace a lost app host.

Only ADMIN can initiate normal operations. Destructive promotion requires a fresh
explicit confirmation naming the target and selected recovery point, an idle global
operation lease, current topology preflight and a durable operation identity.
Repeated submission is rejected while an operation is pending; interrupted work requires operator inspection and is never replayed blindly.
Do not accept arbitrary URLs, shell text, filenames, bucket names or container IDs
from a browser. Supabase credentials stay in host-managed private configuration.

## Backup and restore

Use a transactionally consistent custom-format public-schema dump (including
migration history and sequences); validate archive and SHA-256. Encrypt before
upload to a dedicated private Supabase Storage bucket using unique immutable object
names. Download and verify the remote artifact before recording off-site success.
Encryption keys and a recovery copy of private configuration must exist outside the
NAS; keeping the only decryption key on the NAS defeats disaster recovery.

A successful upload is not a successful restore drill. Restore into a disposable
isolated PostgreSQL instance, validate schema/migration lineage, table inventory,
constraints and data totals, and run auth/permission, inventory, payment, Work,
projection and outbox smoke checks with external integrations disabled. Retain
multiple recovery points so accidental deletion/corruption does not replace every
usable copy. Database backups do not contain NAS/S3 media bytes; protect those
separately and report their recovery status independently.

## Planned transfer (either direction)

1. Acquire the durable exclusive operation lease and record source/target identities.
2. Check current release compatibility, disk space, target PostgreSQL version,
   extensions, private networking, off-site credentials and completed restore drill.
3. Enter maintenance, stop/drain every writer and background producer, fence source
   credentials/connections and prove no unmanaged writers remain. Keep recovery
   controls available outside business database/layout dependencies.
4. Take the final source dump after fencing. Preserve a separate target backup before
   any destructive restore. Encrypt, upload and verify final source backup off NAS.
5. Restore target, apply only reviewed forward migrations, validate content and
   sequences and execute bounded acceptance checks without external delivery.
6. Atomically record the new primary epoch and update ALL runtime/operational secret
   mappings; recreate all clients/pools. Prove each client reports the intended epoch
   and database identity before opening traffic. No mixed-primary interval.
7. Reopen writes once, monitor readiness, latency and durable-delivery backlog.
   Keep the former primary fenced. Release the lease with a completed audit record.

Failure before reopening writes leaves maintenance/fencing in place and can resume
or restore the untouched source after verification. Once the target accepts writes,
returning is another planned transfer of NEW data, never an image rollback or URL
flip. Application release rollback and database promotion are separate operations.

## Unplanned NAS failure

Restore the newest VERIFIED off-site backup into Supabase, show its exact timestamp
and maximum known data-loss window, fence the NAS from reconnecting, validate, then
promote with explicit operator approval. Never claim zero loss from periodic dumps.
When the source is unreachable and fencing cannot be proven, require an independent
infrastructure fence before promotion. If the NAS/app host is lost, use the separate
recovery host with the same pinned app release and recovered media/configuration.

## Production release gates

- Fresh restore rehearsal on production-compatible isolated data, including recovery
  in the reverse direction, duplicate requests, interrupted steps and concurrent jobs.
- Verified external backup download/decryption/restore and external key custody.
- Complete writer inventory and effective fencing, including vendor/background jobs.
- Existing environment/release approval rules remain; final release commit approval
  and user-operated GitHub production Environment approval are not bypassed.
- No primary switch merely because these files merge, build or deploy. The explicit
  cutover operation runs only after all gate evidence is current.
