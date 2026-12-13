type Phase = "home.content" | "home.featured" | "home.journal" | "layout.cart" | "layout.rate" | "layout.content";

/** Slow-read evidence only: never log query text, cookies, users or page data. */
export async function measureStorefrontRead<T>(phase: Phase, read: () => Promise<T>): Promise<T> {
  const start = performance.now();
  let failed = false;
  try { return await read(); }
  catch (error) { failed = true; throw error; }
  finally {
    const milliseconds = Math.round(performance.now() - start);
    if (milliseconds >= 1_000) console.warn("[storefront-slow-read]", { phase, milliseconds, failed });
  }
}
