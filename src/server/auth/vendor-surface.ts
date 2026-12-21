/** Runtime isolation is explicit, never selected using a caller-controlled Host. */
export function vendorSurfaceRoute(path: string, method: string) {
  const read = method === "GET" || method === "HEAD";
  if (read && (path === "/" || path === "/login")) return "HOME";
  if (read && (path === "/vendor/login" || path.startsWith("/_next/static/"))) return "PUBLIC";
  // Health is exposed only to the container network by the vendor ingress.
  if (read && path === "/api/health") return "PUBLIC";
  if (method === "POST" && /^\/api\/vendor\/auth\/(login|logout|session)$/.test(path)) return "PUBLIC";
  if (read && (path === "/vendor/technical" || path === "/vendor/profile" || path === "/vendor/reconciliation")) return "PROTECTED";
  if (read && /^\/api\/vendor\/reconciliation\/(ACQUISITION|CONSIGNMENT|ORDER|TECHNICAL_ISSUE|SERVICE)\/[A-Za-z0-9_-]{1,100}\/items\/[A-Za-z0-9_-]{1,100}\/image$/.test(path)) return "PROTECTED";
  if (read && path === "/api/vendor/reconciliation") return "PROTECTED";
  if (read && path === "/api/vendor/technical") return "PROTECTED";
  if (read && /^\/api\/vendor\/technical\/[A-Za-z0-9_-]{1,100}\/image$/.test(path)) return "PROTECTED";
  if (method === "POST" && /^\/api\/vendor\/technical\/[A-Za-z0-9_-]{1,100}$/.test(path)) return "PROTECTED";
  if ((read || method === "PATCH") && path === "/api/vendor/profile") return "PROTECTED";
  if (method === "POST" && path === "/api/vendor/profile/password") return "PROTECTED";
  return "DENY";
}
