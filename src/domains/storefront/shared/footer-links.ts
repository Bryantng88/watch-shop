export const DEFAULT_FOOTER_SOCIALS = [
  { label: "Instagram", href: "https://www.instagram.com/vinticwatch/" },
  {
    label: "Facebook",
    href: "https://www.facebook.com/profile.php?id=61585747980904",
  },
] as const;
type Link = { label: string; href: string };
export function footerLinks(links: Link[]) {
  const social = new Map<string, Link>(),
    other: Link[] = [];
  for (const link of links) {
    let host = "";
    try {
      const url = new URL(link.href);
      if (!["https:", "http:"].includes(url.protocol)) continue;
      host = url.hostname.toLowerCase().replace(/^www\./, "");
    } catch {
      if (link.href.startsWith("/") && !link.href.startsWith("//"))
        other.push(link);
      continue;
    }
    const label =
      host === "instagram.com" || host.endsWith(".instagram.com")
        ? "Instagram"
        : host === "facebook.com" ||
            host.endsWith(".facebook.com") ||
            host === "fb.com" ||
            host === "m.me"
          ? "Facebook"
          : host === "zalo.me"
            ? "Zalo"
            : null;
    if (label) social.set(label, { label, href: link.href });
    else other.push(link);
  }
  for (const link of DEFAULT_FOOTER_SOCIALS)
    if (!social.has(link.label)) social.set(link.label, link);
  // Zalo is intentionally omitted until the shop supplies an official address.
  social.delete("Zalo");
  return { social: [...social.values()], other };
}
