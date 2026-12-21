# Customer buyback

The watch acquisition form uses its existing form layout, field styling, buttons,
sections, list footer and acquisition detail panel. The source selector switches
between Vendor and Customer. Customer source fixes the receipt type to BUY_BACK;
TRADE_IN continues to derive its customer from the source order. Accessories and
consignment keep their existing paths.

A buyer and seller share the canonical Customer profile. Users search existing
profiles by name/phone or enter a new name, phone and optional address. New
profiles and receipts commit atomically. Phone formatting is normalized for new
profiles and duplicate detection; an existing match requires explicit selection,
never silent merging or editing another customer's identity. Customer lookup
requires CUSTOMER_VIEW and watch/all acquisition-create rights; inline creation
additionally requires CUSTOMER_CREATE. No existing permission is expanded.

The additive nullable Acquisition.sellerSnapshot JSONB field stores the seller's
name, phone and address at receipt creation. Existing profile edits do not alter
this snapshot. Historical receipts are not backfilled with invented snapshots.
Only readers with CUSTOMER_VIEW receive snapshot phone/address and the profile
link. Normal acquisition readers retain source names and receipt/item history.

Customer detail has a separate 'Bán lại cho shop' section, using the existing
receipt detail modal and pagination. History preserves acquisition product scope
and financial permissions, includes canceled records with their status, and
leaves sales orders intact. The watch transaction history links to the existing
acquisition focus route; the receipt links back to its customer profile. Buyback
posting retains a null vendor and continues the existing stock/payment flow.

Validation: shared seller/service tests and real-form browser acceptance cover
existing/new customers on mobile and desktop, payload separation and vendor/edit
regressions. Dedicated PostgreSQL CI checks the additive migration, atomic
customer creation, duplicate/rollback behavior, unchanged vendor intake, posting,
product linkage and scoped history, then full TypeScript and build.

Rollout requires applying the additive migration before running this release.
The PR does not deploy or modify production data.
