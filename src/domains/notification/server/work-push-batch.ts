// Bound provider concurrency; a slow/dead device must not stall every recipient.
// Await all started lanes even after failure, so the next cycle cannot overlap.
export async function deliverWorkPushBatch<T>(rows: readonly T[], deliver: (row: T) => Promise<void>, recipient: (row: T) => string) {
  const groups = new Map<string, T[]>();
  for (const row of rows) { const key = recipient(row); const group = groups.get(key) || []; group.push(row); groups.set(key, group); }
  const pending = [...groups.values()];
  let next = 0, failed = false;
  const results = await Promise.allSettled(Array.from({length:Math.min(4,pending.length)},async()=>{
    while(!failed && next<pending.length){
      const group=pending[next++];
      try { for(const row of group){if(failed)return;await deliver(row);} }
      catch(error){failed=true;throw error;}
    }
  }));
  const failure = results.find(result => result.status === "rejected");
  if (failure?.status === "rejected") throw failure.reason;
}
