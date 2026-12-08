// Catalog refinements are usable links, but are not separate indexable pages.
// Do not depend on this advisory policy for overload protection.
export function catalogCrawlPolicy(params: Record<string, string | string[] | undefined>) {
  const refined = Object.entries(params).some(([key, value]) => key !== "_rsc" && value !== undefined && value !== "");
  return { index: !refined, follow: !refined };
}

export function storefrontCanonicalOrigin() {
  try {
    const url = new URL(process.env.NEXT_PUBLIC_STOREFRONT_URL || "https://vinticwatches.vn");
    if (url.protocol === "https:" || url.protocol === "http:") return url.origin;
  } catch { /* use the public production origin */ }
  return "https://vinticwatches.vn";
}
