import assert from "node:assert/strict";
import test from "node:test";
import { catalogCrawlPolicy } from "./catalog-crawl-policy";
import robots from "../../../app/robots";

test("base catalog is indexable; filter/search/pagination combinations are not", () => {
  assert.deepEqual(catalogCrawlPolicy({}), { index: true, follow: true });
  assert.deepEqual(catalogCrawlPolicy({ _rsc: "navigation" }), { index: true, follow: true });
  for (const params of [{ brand: "seiko" }, { audience: "MEN", style: "SPORT" }, { page: "2" }, { q: "omega" }, { unknown: "combination" }]) {
    assert.deepEqual(catalogCrawlPolicy(params), { index: false, follow: false });
  }
});

test("robots discourages query crawling but keeps product detail discovery available", () => {
  const rules = robots().rules;
  assert.ok(Array.isArray(rules));
  const general = rules.find(rule => rule.userAgent === "*");
  assert.ok(general?.disallow?.includes("/products?"));
  assert.ok(!general?.disallow?.includes("/products/"));
  assert.ok(!general?.disallow?.includes("/_next/"), "Do not prevent legitimate crawlers from rendering CSS/JS");
  assert.ok(!general?.disallow?.includes("/api/public/"), "Public product images remain discoverable");
  assert.ok(rules.some(rule => rule.userAgent === "meta-externalads" && rule.disallow === "/"));
});
