import { z } from "zod";

export const storefrontSampleSchema = z.object({
  observedAt: z.string().datetime(),
  results: z.tuple([
    z.object({ path: z.literal("/"), status: z.number().int().min(0).max(599), milliseconds: z.number().int().min(0).max(20_000), applicationError: z.boolean().optional() }).strict(),
    z.object({ path: z.literal("/products"), status: z.number().int().min(0).max(599), milliseconds: z.number().int().min(0).max(20_000), applicationError: z.boolean().optional() }).strict(),
  ]),
}).strict();
export const storefrontSamplesSchema = z.array(storefrontSampleSchema).max(6);
export type StorefrontSample = z.infer<typeof storefrontSampleSchema>;
export type StorefrontMonitorState = { lastSampleAt: string; failures: number; healthy: number; firstFailureAt: string | null; incidentId: string | null };
export type StorefrontTransition = { kind: "FAILED" | "RECOVERED"; incidentId: string; sample: StorefrontSample };

export function advanceStorefrontMonitor(previous: StorefrontMonitorState | null, sample: StorefrontSample, incidentId: string) {
  const gap = Date.parse(sample.observedAt) - Date.parse(previous?.lastSampleAt || "1970-01-01");
  if (previous && gap < 45_000) return { state: previous, event: null }; // replay, duplicate worker or too frequent
  const state: StorefrontMonitorState = previous ? { ...previous } : { lastSampleAt: sample.observedAt, failures: 0, healthy: 0, firstFailureAt: null, incidentId: null };
  if (gap > 180_000) { state.failures = 0; state.healthy = 0; }
  state.lastSampleAt = sample.observedAt;
  const ok = sample.results.every(row => row.status === 200 && row.milliseconds < 5_000 && !row.applicationError);
  let event: StorefrontTransition | null = null;
  if (!ok) {
    if (!state.failures) state.firstFailureAt = sample.observedAt;
    state.failures = Math.min(2, state.failures + 1);
    state.healthy = 0;
    if (state.failures === 2 && !state.incidentId) {
      state.incidentId = incidentId;
      event = { kind: "FAILED", incidentId, sample };
    }
  } else {
    state.healthy = Math.min(2, state.healthy + 1);
    state.failures = 0;
    if (state.incidentId && state.healthy === 2) {
      event = { kind: "RECOVERED", incidentId: state.incidentId, sample };
      state.incidentId = null;
      state.firstFailureAt = null;
    }
  }
  return { state, event };
}

export function monitorPushDisplay(kind: string, notification: { type: string; title: string; message: string } | null, isAdmin: boolean) {
  return kind === "SYSTEM_STOREFRONT" && isAdmin && notification?.type.startsWith("SYSTEM_STOREFRONT_")
    ? { title: Array.from(notification.title).slice(0, 110).join(""), body: Array.from(notification.message).slice(0, 220).join(""), actor: "" } : null;
}
