import assert from "node:assert/strict";
import { test } from "node:test";
import { footerLinks } from "./footer-links";
test("official contacts work without configuration and intentionally omit Zalo", () => {
  const result = footerLinks([]);
  assert.deepEqual(
    result.social.map((row) => row.label),
    ["Instagram", "Facebook"],
  );
  assert.equal(result.social[0].href, "https://www.instagram.com/vinticwatch/");
  assert.equal(
    result.social[1].href,
    "https://www.facebook.com/profile.php?id=61585747980904",
  );
});
test("configured channels deduplicate, preserve query strings and reject unsafe schemes", () => {
  const result = footerLinks([
    { label: "IG", href: "https://www.instagram.com/fixture/" },
    { label: "IG again", href: "https://instagram.com/fixture-new/" },
    { label: "Zalo", href: "https://zalo.me/123" },
    { label: "Privacy", href: "/privacy-policy" },
    { label: "unsafe", href: "javascript://instagram.com/alert(1)" },
    { label: "invalid", href: "//evil.invalid" },
  ]);
  assert.equal(result.social.length, 2);
  assert.equal(result.social[0].href, "https://instagram.com/fixture-new/");
  assert.deepEqual(result.other, [
    { label: "Privacy", href: "/privacy-policy" },
  ]);
});
