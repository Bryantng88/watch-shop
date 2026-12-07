import type { PublicCatalogFacets } from "../contracts";

const FACET_TTL_MS = 60_000;

type Entry = {
  value?: PublicCatalogFacets;
  expiresAt: number;
  pending?: Promise<PublicCatalogFacets>;
};

/** Only public filter counts/bounds belong here, never cards, carts or availability. */
export function createPublicCatalogFacetCache(
  now: () => number = Date.now,
  ttlMs = FACET_TTL_MS,
) {
  const entries = new Map<string, Entry>();
  return {
    invalidate() { entries.clear(); },
    async get(key: string, load: () => Promise<PublicCatalogFacets>): Promise<PublicCatalogFacets> {
      let entry = entries.get(key);
      if (entry?.value && now() < entry.expiresAt) return structuredClone(entry.value);
      if (!entry?.pending) {
        entry = { expiresAt: 0 };
        entries.set(key, entry);
        const current = entry;
        current.pending = Promise.resolve().then(load).then((value) => {
          // A committed mutation may invalidate while this read is in flight.
          // Its old result must not repopulate the cache after invalidation.
          if (entries.get(key) === current) {
            current.value = structuredClone(value);
            current.expiresAt = now() + ttlMs;
            current.pending = undefined;
          }
          return value;
        }).catch((error: unknown) => {
          if (entries.get(key) === current) entries.delete(key);
          throw error;
        });
      }
      return structuredClone(await entry.pending!);
    },
  };
}

// Next may put the same server module into several route bundles. Share one
// cache in this process; other instances/writers are bounded by the hard TTL.
const host = globalThis as typeof globalThis & {
  __watchShopPublicFacetCacheV1?: ReturnType<typeof createPublicCatalogFacetCache>;
};
export const publicCatalogFacetCache = host.__watchShopPublicFacetCacheV1
  ??= createPublicCatalogFacetCache();

/** Call only after the owning mutation/transaction has successfully committed. */
export function invalidatePublicCatalogFacets() {
  publicCatalogFacetCache.invalidate();
}
