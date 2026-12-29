# Storefront catalog ordering

The default `NEWEST` option is labeled **Mới lên kệ / Newest arrivals**. It orders
eligible watches by their current `Product.publishedAt` descending, followed by
product ID descending for deterministic pagination. No sale-stage grouping precedes
that timestamp. A recent operational edit to an older listing does not make it a
new arrival. The timestamp is the existing storefront publication time, not the
Watch intake date or media approval time.

The same ordering is applied in the database before selecting the page or cursor
window. Existing audience, collection, search, eligibility and price filters remain
part of the source query. No client-only reordering or data backfill is needed.
