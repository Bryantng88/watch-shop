# Ben watch lookup

Ben full-page navigation shows Đồng hồ for the existing effective PRODUCT_VIEW
scope (including ADMIN). `/admin/ben/watches` uses the compact Ben shell, with
matching route policy and server-side requirePermission. It does not grant new
permissions or use the public storefront's publication filter.

The read-only view reuses the admin inventory query: all audience segments by
default, text search, sale-status/segment filters and 25-row server pagination.
Filters/search/page are URL state and reset to page 1 when changed; invalid page
numbers are bounded and out-of-range pages clamp to the final page. The server
returns a small allow-listed DTO: product ID, admin identity, SKU, image, sale
price and sale status. Cost/min prices and the rich inventory row are excluded
even for administrators.

TASK_VIEW retains the existing shared quick-preview modal behavior; users with
only PRODUCT_VIEW use the already-authorized product detail link. No preview
permission is widened. Closing a preview retains the lookup URL and restores
focus. Session scroll restoration is optional; disabled storage does not block
navigation. Search, paging, empty, pending and retry states use existing shared
UI primitives; there are no create/edit or inventory actions in the lookup.

The browser fixture uses the actual lookup and shared preview host, with
synthetic catalogue/navigation/preview-body ports. It is not a live database or
model acceptance test. Run `node scripts/check-ben-watch-lookup.cjs`; set
BEN_WATCH_PREVIEW=1 to serve a synthetic local preview on port 4191.
