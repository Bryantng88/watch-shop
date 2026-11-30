# Order-linked service follow-up

An SR's existing `orderItemId` identifies the originating watch/service line.
Every TI in that SR inherits this context, including later additions and completed
TIs. Do not infer the order from a matching watch name, phone, or latest sale.
A previously unlinked SR can be explicitly attached to an order line; the UI
states that this applies to all sibling TIs. Known customer/product identities
must agree. Without either identity, lookup requires an exact order reference.

Technical progress, internal cost and customer price are independent. Creating
or completing a TI never modifies the order total. An operator with both service
and order edit permissions must confirm an agreed positive customer price.
The initial TI is already covered by its original order service line.

`OrderItem.sourceTechnicalIssueId` is an additive nullable unique FK. It identifies
the exact TI billed by a line and prevents duplicate charges/retries. New order
intake sets it on the initial service line. Legacy intake is identified only by
its earliest TI with exactly the same title and service catalog as the source
line, not merely by being the first TI after manual linkage. Existing rows are
not automatically backfilled or charged by this release.

An unpaid, open order with no received/refunded payments, deposit, invoice or
shipment accepts an appended service line. A paid/locked order instead gets a
separate DRAFT service order for the same customer, whose service line links to
the original line and the completed TI. The source order's total and status stay
unchanged. Creating the supplement additionally requires ORDER_CREATE. Cancelled
or returned source orders cannot receive charges. No payment is automatically
created, collected, or marked paid.

Writes use a serializable transaction, source SR/TI/order row locks, a snapshot
version and the unique source-TI constraint. They emit existing order business
events for audit/projection delivery. Explicit source linkage also emits the
existing metadata-only `technical_issue.updated` event so the SR list refreshes
its order reference. Existing TI execution, cost, maintenance,
SR progress and vendor payment flows are untouched. Posting or reconciling a
charge line skips fresh service intake, since its technical work already exists.
Generic draft replacement is blocked for orders with these source pointers to
avoid dropping the links or regenerating work; cancellation remains available
through the existing order operations.

Both customer order previews and order detail show the linked TIs with execution
status and billing state. SERVICE_VIEW and ORDER_VIEW are both required. DTOs do
not expose vendor costs or resolution notes. Customer previews remain bounded
at eight TIs per displayed order; order detail shows up to fifty and links to the
service board for further inspection.

Validation: permission policy units, existing customer-history units, real
browser fixtures for the contact grid and dialogs at 320/390/768/1440 px, and a
disposable loopback PostgreSQL fixture for identity checks, completed-TI
preservation, concurrency/retry idempotency, supplements and duplicate-intake
prevention. CI generates Prisma, type-checks, lints and builds the application.
The migration is nullable/additive and deployment follows the existing release
process; this PR does not mutate production records or deploy anything.

## Vendor directory audit

The same directory now names and counts Acquisition, Technical Issue, Consignment
and legacy Service sources explicitly. Consignments still use their existing
Acquisition payment owner and totalAmount from SALE; the directory does not
recalculate fees or create payments. Legacy consignment rows without the new
metadata retain their existing amount and payment direction. IN consignments are payables, OUT
consignments are receivables. Pending terms remain unpriced, returned/cancelled
records leave paid/unpaid views, and a settled zero-net consignment remains
settled. Mixed currencies and incomplete values do not become a false numeric
sum. The displayed aggregate is gross transaction value, not net debt or cash
already paid.

TI uses actualCost and its own vendor, falling back to the parent SR vendor only
when absent. An explicit payment to another vendor does not settle that vendor's
current row. SR-level historical maintenance/payments without a TI remain visible
alongside newer TI work; TI-bound records never enter the SR-only subtotal.
Existing acquisition/technical financial read scopes are preserved for rows,
source counts, totals and paid/unpaid views. No vendor-related schema or writes
are added. The existing disposable contacts SQL fixture covers the added sources,
directions, unknown/zero values, source de-duplication and restricted scopes; the
customer/vendor browser fixture checks their rendering on desktop and mobile.

### Vendor preview and detail

Preview and detail use the same scoped transaction DTO and payment-state renderer.
Preview is a compact three-column table (identity, payment, value). Detail uses a
natural page-flow ledger with source, payment-state, direction and text filters,
25 rows per page, and separate value/paid/remaining columns. Acquisition item
title snapshots identify the subject without repeating generic source labels.
Paid-count and last-payment metadata describe the matched completed payments.

A direction/currency summary spans all filtered rows, not just the current page.
The completed-payment sum preserves the existing owner/direction/currency/vendor
match and excludes refunded payments. Remaining is max(total minus paid, 0),
with cancelled/returned rows at zero and draft/unpriced/mixed-currency rows
unresolved; draft/unpriced counts are explicit. IN and OUT are never netted, and
currencies are never converted or summed together. These are read compositions,
not payment commands, write-side reconciliation or a replacement for the ledger.
Source query SQL lives in vendor-transactions.repo.ts under the existing
repeatable-read service transaction; URL filter parsing lives at the API boundary.
Financial scopes still apply before every filter, aggregate and page operation.
