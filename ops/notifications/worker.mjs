import { setTimeout } from "node:timers/promises";
import { PUSH_POLL_MS, MAINTENANCE_INTERVAL_MS } from './cadence.mjs';
import { probeStorefront, appendMonitorSample, acknowledgeMonitorSamples } from './storefront-monitor.mjs';
const origin = process.env.WORK_PUSH_APP_URL || "http://app:3000";
const secret = process.env.INTERNAL_JOB_SECRET;
if (!secret) throw new Error("INTERNAL_JOB_SECRET is required for notification worker");
let stopping = false;
const monitorUrl = process.env.STOREFRONT_MONITOR_URL;
const monitorEnabled = process.env.STOREFRONT_MONITOR_ENABLED === '1' && Boolean(monitorUrl);
let pendingSamples = [], nextProbeAt = 0, probeRunning = false, nextMaintenanceAt = 0;
process.on("SIGTERM",()=>{stopping=true;});
process.on("SIGINT",()=>{stopping=true;});
while (!stopping) {
  if (monitorEnabled && !probeRunning && Date.now() >= nextProbeAt) {
    nextProbeAt = Date.now() + 60_000;
    probeRunning = true;
    // Do not delay reminder/push delivery while a public request times out.
    void probeStorefront(monitorUrl).then(result => {
      pendingSamples = appendMonitorSample(pendingSamples, result);
    }).catch(() => console.error('Storefront monitor configuration invalid')).finally(() => { probeRunning = false; });
  }
  const batch = pendingSamples.slice();
  const maintenance = Date.now() >= nextMaintenanceAt;
  const body = { ...(!maintenance ? {fastOnly:true} : {}), ...(batch.length ? {monitorSamples:batch} : {}) };
  try {
    const response = await fetch(`${origin}/api/internal/work-push/run`, {method:"POST",headers:{"x-internal-job-secret":secret,'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(45000),redirect:"error"});
    if (!response.ok) console.error("Notification cycle failed",response.status);
    else {
      const outcome = await response.json();
      if (maintenance) nextMaintenanceAt = Date.now() + MAINTENANCE_INTERVAL_MS;
      if (!batch.length || outcome.monitorAccepted === true) pendingSamples = acknowledgeMonitorSamples(pendingSamples, batch);
    }
  } catch { console.error("Notification service unavailable; retrying next cycle"); }
  await setTimeout(PUSH_POLL_MS);
}
