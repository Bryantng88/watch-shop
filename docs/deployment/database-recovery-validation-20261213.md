# PR214 recovery validation — 2026-12-13

Production remains on Supabase. No app release, primary switch, production restore or runtime-role change was performed during commissioning.

## Real off-site backup and restore

- Private Supabase bucket: `watchshop-database-backups`.
- Encrypted backup ID: `20261213T121201506Z-540a1a35dc305cf7`; snapshot started 19:12:01 Asia/Bangkok.
- Production `public` schema was dumped read-only, archive checked, encrypted with AES-256-GCM, uploaded, downloaded and SHA-256 checked. Signed manifest and authenticated decryption were checked on a second remote download.
- Restored transactionally into a separate PostgreSQL 17 instance, `watch_shop_recovery_drill`, without public ports or business traffic.
- Verified exact inventory of 129 tables and 107 completed migrations; read checks found 817 `Product`, 35 `Task` and 6,392 `TaskItemActivity` rows. These are database-table counts, not a claimed count of all Personal Work items.
- Dump/encrypt/upload/download took 26 seconds; the independent repeat download/decrypt/restore/read checks took 24 seconds. These are commissioning measurements, not an application latency claim.
- Credentials live only in a mode-0600 controller config under the actual persistent NAS data volume. The user-only local plaintext transport file was deleted after transfer. No secrets were committed.
- A separate encrypted copy of controller config, backup key and operator code was restored from two on-disk files outside NAS. Its RSA key is protected by Windows DPAPI CurrentUser; this requires this Windows machine/account profile and is not a portable password-manager export.

An initial backup failed because `/share/WatchShopRecovery` was a 16 MB tmpfs rather than a persistent QNAP share. All private files were moved/verified on `/share/CACHEDEV1_DATA/WatchShopRecovery` and the old copies deleted. Backup now rejects tmpfs/ramfs and less than 256 MB available. No failed dump was counted as a valid backup.

## Isolated transfer rehearsal

Two independent real PostgreSQL 17 servers and synthetic records exercised planned promotion, complete row/sequence comparison, source-role fencing, canonical env changes, client/pool replacement, maintenance ingress and an independent recovery path. A namespace-sharing worker was reattached to the new app and retained its private bind. Running AI jobs block promotion.

The rehearsal interrupted a reverse transfer after source fencing: maintenance remained on, the new source data remained intact and no automatic stale-source rollback occurred. Explicit disaster recovery restored a selected verified snapshot, accepted the demonstrated missing post-snapshot write, stopped/disconnected the former NAS DB, disabled retired restarts and reopened only the selected primary.

These rehearsal transfers used an in-memory object-storage adapter. The separate commissioning test above used real Supabase Storage and real production data in an isolated restore target. Neither test restored over production Supabase.

## Checks and remaining release gates

Unit/policy, HTTP authorization without a business database, actual API adapter, UI at 320–1440 px, System navigation, Ben readiness, deployment retry/lease guards, TypeScript and domain-layering checks were run. The standalone controller/operator-UI Docker target was built on NAS. New GitHub workflow repeats these checks with disposable databases and builds that target.

Repository-wide `npm run lint` reports 4,498 existing errors/warnings across legacy/source/test areas; it is not a passing check. Scoped lint of the new recovery implementation is tracked separately. Normal exact-head GitHub checks remain required.

Before cutover: commission the fresh primary and dedicated runtime roles, map canonical runtime/ops files, verify maintenance on every public/admin/vendor ingress and the independent operator route, run restored-domain acceptance with external delivery disabled, then follow normal reviewed-commit release and user-operated production Environment approval. Do not promote the old shadow DB or infer cutover permission from these tests.

Backup snapshots are not zero-loss replication. Remote retention/pruning and proactive backup-age alert delivery are not implemented by this change; monitor capacity/RPO operationally. NAS/S3 media bytes need their own backup.

## Replacement credential verification

After operator replacement of the initial S3 credential, Supabase rejected the retired key on a read of a known backup object. The replacement credential uploaded/download-verified backup `20261213T123938025Z-a0f9bf154a0fa4f1` (19:39:38 Asia/Bangkok), then decrypted and transactionally restored all 129 tables / 107 migrations into the isolated drill instance. It also read and authenticated the earlier backup successfully: the database encryption key was retained. The complete replacement roundtrip took 46 seconds.

The restricted local replacement credential file and NAS transfer file were deleted; only the private controller config retains the new credential. The encrypted off-NAS recovery package was refreshed and decrypted/authenticated from its on-disk files. Production source/runtime configuration remains unchanged.
