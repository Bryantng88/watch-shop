// Fixed, public, sequential probes; never accepts an HTTP caller's target URL.
export async function probeStorefront(baseUrl, fetcher = fetch) {
  const base = new URL(baseUrl);
  if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password || base.search || base.hash || base.pathname !== '/') throw new Error('Invalid public base URL');
  const results = [];
  for (const path of ['/', '/products']) {
    const start = performance.now();
    try {
      const response = await fetcher(new URL(path, base), { signal: AbortSignal.timeout(8_000), redirect: 'manual', headers: { 'User-Agent': 'VinticAvailabilityProbe/1.0' } });
      // A streamed Next.js error can retain HTTP 200. Inspect a bounded HTML
      // prefix and include body wait in latency rather than timing headers only.
      let html = '', remaining = 256 * 1024;
      const reader = response.body?.getReader(), decoder = new TextDecoder();
      if (reader) {
        try {
          while (remaining > 0) {
            const {done, value} = await reader.read();
            if (done) break;
            html += decoder.decode(value.subarray(0, remaining), {stream:true});
            remaining -= value.byteLength;
          }
          html += decoder.decode();
        } finally { await reader.cancel().catch(() => {}); }
      }
      const applicationError = /Application error: a server-side exception|<title>500: Internal Server Error/i.test(html);
      const milliseconds = Math.min(20_000, Math.round(performance.now() - start));
      results.push({ path, status: response.status, milliseconds, ...(applicationError?{applicationError:true}:{}), ok: response.status === 200 && milliseconds < 5_000 && !applicationError });
    } catch {
      results.push({ path, status: 0, milliseconds: Math.min(20_000, Math.round(performance.now() - start)), ok: false });
    }
  }
  return { ok: results.every(result => result.ok), results };
}

export function appendMonitorSample(pending, result, now = new Date()) {
  return [...pending, { observedAt: now.toISOString(), results: result.results.map(({path, status, milliseconds, applicationError}) => ({path, status, milliseconds,...(applicationError?{applicationError:true}:{})})) }].slice(-6);
}

export function acknowledgeMonitorSamples(pending, sent) {
  const acknowledged = new Set(sent.map(sample => sample.observedAt));
  return pending.filter(sample => !acknowledged.has(sample.observedAt));
}
