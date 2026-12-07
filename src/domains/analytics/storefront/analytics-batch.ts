// Batch normal page-start events so session_started + product_viewed do not
// compete for the single analytics admission slot. Never retry or grow a queue.
export function createAnalyticsBatcher<T>(send: (events: T[]) => Promise<boolean>, delayMs = 100) {
  const pending: { event: T; resolve: (accepted: boolean) => void }[] = [];
  let sending = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function schedule() {
    if (timer !== undefined || sending || !pending.length) return;
    timer = setTimeout(() => { void flush(); }, delayMs);
  }
  async function flush() {
    timer = undefined;
    const batch = pending.splice(0, 10);
    sending = true;
    let accepted = false;
    try { accepted = await send(batch.map(row => row.event)); }
    catch { /* Best effort: do not retry dropped telemetry. */ }
    finally {
      sending = false;
      for (const row of batch) row.resolve(accepted);
      schedule();
    }
  }
  return (event: T): Promise<boolean> => {
    if (pending.length >= 10) return Promise.resolve(false);
    return new Promise(resolve => { pending.push({ event, resolve }); schedule(); });
  };
}
