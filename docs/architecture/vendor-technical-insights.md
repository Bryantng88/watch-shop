# Vendor technical cost insights

Read-only composition in the internal vendor detail, for vendors with the Technical
business role. Reuse the existing service financial-read scope (ADMIN, or
SERVICE_VIEW together with SERVICE_PAYMENT_VIEW/PAYMENT_VIEW_ALL). Product or
acquisition access alone does not grant these costs. External vendor sessions
remain excluded by the existing middleware/auth fence. No price entry, schema
migration, notification, payment mutation or automatic quotation is introduced.

Each completed, non-cancelled TI contributes its nonnegative `actualCost` once,
under the explicit TI vendor, falling back to the parent service vendor only when
the TI has none. Estimates, unapproved vendor proposals and mirrored TI maintenance
logs never contribute. A cancelled parent service is excluded too.

Legacy completed/delivered services contribute only when they have no TI. Approved
or approval-not-required COST logs without a TI link are summed per service,
catalog and currency. They must belong to the same vendor, or inherit that
service's vendor when unset. If no accepted COST logs exist, take the latest
accepted COMPLETED snapshot per catalog/currency, not all repeated snapshots.
Payments and catalog list prices are not substitutes for an unknown actual cost.

Operations use canonical ServiceCatalog IDs, or TechnicalDetailCatalog IDs for TI
without a service catalog. Do not infer operations from free-text descriptions or
merge different catalog IDs just because their names match. Unclassified and
unknown-cost completed records are counted separately, outside operation averages.
An explicit zero is valid; NULL is unknown. Currencies are always separate.

Default period is the last 12 months; 3/6 months and all time are available. TI dates
use completedAt (updatedAt as legacy fallback); service costs use servicedAt or
createdAt, and unpriced legacy services use updatedAt for period inclusion. SQL
aggregates the source before paginating 20 operation groups or 10 sample records.
Average, minimum, maximum, latest cost/date and sample count are displayed. Fewer
than three samples are labelled as limited data. Cost may include parts; the
existing sources do not guarantee a labour-only unit price. Drill-down links use
the existing service technical detail route, including the TI reference in text.
