import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/products?", "/api/admin/", "/api/internal/", "/api/analytics/", "/admin", "/login", "/request", "/offline"] },
      { userAgent: "meta-externalads", disallow: "/" },
    ],
  };
}
