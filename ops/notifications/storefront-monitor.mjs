// Fixed, public, sequential probes; never accepts an HTTP caller's target URL.
export async function probeStorefront(baseUrl, fetcher = fetch) {
  const base = new URL(baseUrl);
  if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password || base.search || base.hash || base.pathname !== '/') throw new Error('Invalid public base URL');
  const results = [];
  for (const path of ['/', '/products']) {
    const start = performance.now();
    try {
      const response = await fetcher(new URL(path, base), { signal: AbortSignal.timeout(8_000), redirect: 'manual', headers: { 'User-Agent': 'VinticAvailabilityProbe/1.0' } });
      await response.body?.cancel();
      const milliseconds = Math.min(20_000, Math.round(performance.now() - start));
      results.push({ path, status: response.status, milliseconds, ok: response.status === 200 && milliseconds < 5_000 });
    } catch {
      results.push({ path, status: 0, milliseconds: Math.min(20_000, Math.round(performance.now() - start)), ok: false });
    }
  }
  return { ok: results.every(result => result.ok), results };
}

export function appendMonitorSample(pending, result, now = new Date()) {
  return [...pending, { observedAt: now.toISOString(), results: result.results.map(({path, status, milliseconds}) => ({path, status, milliseconds})) }].slice(-6);
}

export function acknowledgeMonitorSamples(pending, sent) {
  const acknowledged = new Set(sent.map(sample => sample.observedAt));
  return pending.filter(sample => !acknowledged.has(sample.observedAt));
}
