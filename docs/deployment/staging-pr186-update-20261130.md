# PR186 staging refresh — 2026-11-30

Requested scope: update PR186 on staging only. No production deployment or main merge.

- Source: `326f367956c17850b054fbe104038311eff5b44a`.
- Previous staging source: `69bfe486accaca980133c11f86cd7cca245970bd`.
- Branch: `staging/pr186-update-326f3679`; subsequent documentation commit is not the application image source.
- Admin: https://admin-staging.vinticwatches.vn
- Runtime: `watch-shop:staging-pr186-326f3679`, image `sha256:a8a6a1418f488c860683281c4e787d6079b1615832ca6e4596da4d9ebb7851e9`.
- Ops image: `sha256:f475e9011d7a6aadf5cc49cf6ff163594ad1632d352a579e7bd23ab4d0b156cf`.
- Current admin ID: `bc1319175573c4e70e6454e814f1372caa4068235989923007ac3b8cc87a39c8`.
- Rollback: `watch-shop-pr186-update-admin-rollback`, ID `e52159466976a2e84b54651583ac6d78fbc19c9b0973109e5036c5ce892f77ea`.
- NAS record/build/acceptance directory: `/share/CACHEDEV1_DATA/homes/user/.staging-deploy/pr186-326f3679-20261130`.

The refresh adds the detailed filtered vendor ledger, distinct payment columns, accessible headers and neutral inline checklist editor grouping. No Prisma or migration changes relative to prior staging; no migration or DB reset was run.

All 18 checks passed at the source SHA. The details job initially timed out closing the acquisition dialog; exact-source local acquisition and quick-preview browser fixtures passed, and rerunning the failed CI job also passed. Two NAS builds failed with QNAP filesystem `Unknown system error -10` during mkdir. A fresh no-cache runtime build passed compilation, TypeScript validation, all 170 static pages and image export. No application code or test bypass was introduced; existing build configuration skips lint, with separate CI checks.

Authenticated synthetic-admin acceptance passed directory counts/status/sort/paging, customer totals and order previews, customer/vendor detail pages, bounded technical-issue/follow-up reads, media editor and application JS assets. Vendor detail additionally passed 25-row page size, IN/OUT directions, each source filter and a no-match text query. Acceptance created no charges, payments or order links; synthetic user was deactivated. These are HTTP/data checks plus synthetic browser fixtures, not live browser billing acceptance.

Current staging Env/HostConfig/network memberships and both database URL guards were preserved. Calendar/Codex configuration checks passed. Queues were empty before worker pause. The same worker ID/image/config was restarted unchanged; storefront remained unchanged. Only the two staging admin proxies were validated/reloaded; ingress rules were retained. LAN login returned 200 and public internal claim stayed 404. No fresh worker model run was dispatched.

Rollback follows the staging runbook: stop worker, stop/rename replacement, restore retained admin canonical name/start state, validate/reload only its proxies, verify app, restart the same worker. Recheck live IDs first. Keep the existing additive PR186 schema and history; no automatic DB restore/reverse. Older images were only proved read-compatible with source-linked TI charges, so do not use legacy wholesale order editing after rollback if new charge links exist.

Final checks: direct container /api/health and /api/ready returned 200; public login through the existing gateway ended at 200; admin healthy; preserved worker running with restart count zero.
