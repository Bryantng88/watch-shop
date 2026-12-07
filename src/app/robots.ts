import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/products?", "/api/", "/_next/", "/admin", "/login", "/request", "/offline"] },
      { userAgent: "meta-externalads", disallow: "/" },
    ],
  };
}
