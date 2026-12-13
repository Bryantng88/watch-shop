const VCB_XML_URL = "https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx";
const FALLBACK: StorefrontExchangeRate = { vndPerUsd: 26_500, source: "FALLBACK" };

export type StorefrontExchangeRate = { vndPerUsd: number; source: "VIETCOMBANK" | "FALLBACK" };

// Collectible watches use USD even in Vietnamese, so retain rate semantics.
export function createStorefrontRateCache(options: {
  fetcher?: typeof fetch; now?: () => number; ttlMs?: number;
  waitMs?: number; requestMs?: number; retryMs?: number; maxAgeMs?: number;
  onFailure?: (failure: { reason: "timeout" | "upstream-error"; milliseconds: number }) => void;
} = {}) {
  const fetcher = options.fetcher ?? fetch, now = options.now ?? Date.now;
  const ttl = options.ttlMs ?? 3_600_000, wait = options.waitMs ?? 750;
  const maxAge = options.maxAgeMs ?? 86_400_000;
  let value: StorefrontExchangeRate | undefined, verifiedAt = 0, retryAt = 0;
  let pending: Promise<StorefrontExchangeRate> | undefined;
  const current = () => value && now() - verifiedAt < maxAge ? { ...value } : { ...FALLBACK };

  function refresh() {
    if (pending) return pending;
    pending = Promise.resolve().then(async () => {
      const started = performance.now();
      const controller = new AbortController();
      const deadline = setTimeout(() => controller.abort(), options.requestMs ?? 1_500);
      try {
        // Only validated XML enters this cache; an HTML error never does.
        const response = await fetcher(VCB_XML_URL, { cache: "no-store", signal: controller.signal });
        if (!response.ok) {
          await response.body?.cancel().catch(() => {});
          throw new Error("Exchange rate unavailable");
        }
        const reader = response.body?.getReader();
        if (!reader) throw new Error("Exchange rate body missing");
        const decoder = new TextDecoder(); let xml = "", bytes = 0;
        try {
          for (;;) {
            const chunk = await reader.read(); if (chunk.done) break;
            bytes += chunk.value.byteLength;
            if (bytes > 64 * 1024) throw new Error("Exchange rate response too large");
            xml += decoder.decode(chunk.value, { stream: true });
          }
          xml += decoder.decode();
        } finally { await reader.cancel().catch(() => {}); }
        const usd = xml.match(/<Exrate\b[^>]*\bCurrencyCode=["']USD["'][^>]*>/i)?.[0];
        const sell = usd?.match(/\bSell=["']([^"']+)["']/i)?.[1];
        const rate = Number(sell?.replaceAll(",", ""));
        if (!Number.isFinite(rate) || rate <= 0) throw new Error("Invalid USD exchange rate");
        value = { vndPerUsd: rate, source: "VIETCOMBANK" }; verifiedAt = now();
        retryAt = verifiedAt + ttl;
      } catch {
        retryAt = now() + (options.retryMs ?? 60_000);
        options.onFailure?.({ reason: controller.signal.aborted ? "timeout" : "upstream-error", milliseconds: Math.round(performance.now() - started) });
      } finally { clearTimeout(deadline); pending = undefined; }
      return current();
    });
    return pending;
  }

  return {
    async get(): Promise<StorefrontExchangeRate> {
      if (now() < retryAt) return current();
      const refreshResult = refresh();
      if (value && now() - verifiedAt < maxAge) return current();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([
          refreshResult,
          new Promise<StorefrontExchangeRate>(resolve => { timer = setTimeout(() => resolve(current()), wait); }),
        ]);
      } finally { if (timer) clearTimeout(timer); }
    },
  };
}

// Next bundles share public reference data and one pending refresh per process.
const host = globalThis as typeof globalThis & {
  __watchShopStorefrontRateCacheV1?: ReturnType<typeof createStorefrontRateCache>;
};
const rates = host.__watchShopStorefrontRateCacheV1 ??= createStorefrontRateCache({
  onFailure: failure => console.warn("[storefront-rate-refresh]", failure),
});
export const getStorefrontUsdRate = () => rates.get();
