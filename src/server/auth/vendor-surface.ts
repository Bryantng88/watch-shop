/** Runtime isolation is explicit, never selected using a caller-controlled Host. */
export function vendorSurfaceRoute(path: string, method: string) {
  const read = method === "GET" || method === "HEAD";
  if (read && (path === "/" || path === "/login")) return "HOME";
  if (read && (path === "/vendor/login" || path.startsWith("/_next/static/"))) return "PUBLIC";
  // Health is exposed only to the container network by the vendor ingress.
  if (read && path === "/api/health") return "PUBLIC";
  if (method === "POST" && /^\/api\/vendor\/auth\/(login|logout)$/.test(path)) return "PUBLIC";
  if (read && path === "/vendor/technical") return "PROTECTED";
  if (read && path === "/api/vendor/technical") return "PROTECTED";
  if (read && /^\/api\/vendor\/technical\/[A-Za-z0-9_-]{1,100}\/image$/.test(path)) return "PROTECTED";
  if (method === "POST" && /^\/api\/vendor\/technical\/[A-Za-z0-9_-]{1,100}$/.test(path)) return "PROTECTED";
  return "DENY";
}
