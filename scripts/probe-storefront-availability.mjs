// One bounded probe, suitable for an existing operator scheduler. Does not
// log response bodies, cookies, queries or credentials; never generates load.
import { pathToFileURL } from "node:url";

export async function probeStorefront(baseUrl, fetcher = fetch) {
  const base = new URL(baseUrl);
  if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password || base.search) throw new Error('Invalid public base URL');
  const results = [];
  for (const path of ['/', '/products']) {
    const start = performance.now();
    try {
      const response = await fetcher(new URL(path, base), { signal: AbortSignal.timeout(8_000), redirect: 'manual', headers: { 'User-Agent': 'VinticAvailabilityProbe/1.0' } });
      await response.body?.cancel();
      const milliseconds = Math.round(performance.now() - start);
      results.push({ path, status: response.status, milliseconds, ok: response.status === 200 && milliseconds < 5_000 });
    } catch {
      results.push({ path, status: 0, milliseconds: Math.round(performance.now() - start), ok: false });
    }
  }
  return { ok: results.every(result => result.ok), results };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await probeStorefront(process.env.STOREFRONT_BASE_URL || 'https://vinticwatches.vn');
  console.log(JSON.stringify(result));
  if (!result.ok) process.exitCode = 1;
}
