// Analytics is best effort. Never queue it behind other analytics or let a
// burst occupy every connection used by admin/Ben. Limits are per process;
// the storefront proxy supplies the shared, cross-request limit.
export class AnalyticsBusyError extends Error {
  constructor() {
    super("STOREFRONT_ANALYTICS_BUSY");
    this.name = "AnalyticsBusyError";
  }
}

export function createAnalyticsAdmission(now = Date.now) {
  let active = false;
  let windowStart = 0;
  let starts = 0;
  let cooldownUntil = 0;
  return {
    async run<T>(work: () => Promise<T>): Promise<T> {
      const time = now();
      if (active || time < cooldownUntil) throw new AnalyticsBusyError();
      if (time - windowStart >= 1_000) {
        windowStart = time;
        starts = 0;
      }
      if (starts >= 4) throw new AnalyticsBusyError();
      starts++;
      active = true;
      try {
        return await work();
      } catch (error) {
        const code = error && typeof error === "object" && "code" in error ? error.code : null;
        if (["P2024", "P2028", "P1001", "P1002", "P1008", "P1017"].includes(String(code))) {
          cooldownUntil = now() + 10_000;
        }
        throw error;
      } finally {
        // Hold the slot until the actual DB work settles, including a timeout.
        active = false;
      }
    },
  };
}

const processState = globalThis as typeof globalThis & {
  __storefrontAnalyticsAdmission?: ReturnType<typeof createAnalyticsAdmission>;
};
export const analyticsAdmission = processState.__storefrontAnalyticsAdmission ??= createAnalyticsAdmission();
