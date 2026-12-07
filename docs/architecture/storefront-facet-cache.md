# Public catalog facet cache

The public `/products` route previously loaded every eligible watch's facet
fields on each request, including Prisma's separate relation queries. This
change caches the final public filter DTO in the application process for at
most 60 seconds and coalesces concurrent misses for the same eligibility mode.
It preserves the existing eligibility query and facet calculations.

Only counts, filter options and price bounds are cached. Product cards, order
eligibility, cart state, permissions and private/admin data are not cached.
An explicit `DB` supplied to `getPublicCatalogFacets` always bypasses this cache,
including transaction clients. Cover-required and local-cover-bypass modes have
separate keys. DTOs are cloned so consumers cannot corrupt subsequent responses.

Publish/unpublish/price-visibility API updates and the core, pricing, deletion
and specification commands invalidate after the owning database operation has
completed successfully. An invalidated in-flight load cannot repopulate the
cache. Failed loads are not retained; expired entries are not served as stale
fallbacks. Other write paths, maintenance tools and other application processes
are covered by the hard 60-second expiry, not a claim of global instant
invalidation. A new instance starts cold. No database migration is required.

An audit observed 196 eligible watches plus 46 brands per facet load; the cache
does not turn this into a database aggregate. It removes repeated loads within
the cache window. The unit experiment verifies 20 simultaneous and 20 warm
reads cause one loader call. A separate measurement on an isolated restored
database observed 5 SQL statements for 20 concurrent cold requests, 0 for 20
warm requests, 5 after invalidation and 10 for two explicit-client reads. All
concurrent results were equal. Neither result measures production bytes saved.

## Validation and release acceptance

- Cache tests: concurrent misses, hard expiry, eligibility isolation, DTO
  mutation isolation, errors/retry, invalidation during an in-flight read.
- Facet service test: explicit clients are fresh and preserve size counts and
  exclusion of sold/hidden prices from bounds.
- Existing eligibility tests remain unchanged.
- `scripts/smoke-storefront-facet-cache-db.ts` repeats the actual SQL-count
  experiment using `STOREFRONT_FACET_TEST_DATABASE_URL`. It rejects remote/live
  database names, performs reads only, and prints no query text or connection
  details. Use an isolated test database or the production shadow clone, never
  the production application runtime.
- After a separately authorized rollout, compare `pg_stat_statements` counter
  deltas for repeated `/products` requests with no concurrent mutations. Record
  instance count, cold/warm state and eligibility flags. Do not equate global
  database counter changes during live traffic with per-request traces.
- Change publication, visibility, price and specs through normal commands and
  confirm options/bounds refresh; verify an external writer is visible by the
  next request after 60 seconds. Order eligibility must remain source-backed.

This optimization is independent of the NAS database migration. Production
deployment and switching database URLs require their normal release gates.
