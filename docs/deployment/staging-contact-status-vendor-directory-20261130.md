# Contact status navigation and vendor directory — staging, 2026-11-30

Deployed source: `1bfd08f9c1903ea4bf217e68d7ef34a22880a89f`, integration branch
`staging/pr181-pr182-20261130`. PR182 head: `85f97c877c3cc64f822e087fc059ac4fb80f273a`.
PR181 and PR183 remain included. A later handoff-only documentation commit is not
the deployed application revision. Main and production were not changed.

## Scope and behavior

Status views are nested in the left directory navigation using the shared view
navigation component. Customers: All/Open/Completed; vendors: All/Unpaid/Paid.
Badges count matching contacts, follow search and are independent of pagination.
A contact with transactions in both states can appear in both views. Selected
view scopes the row count/value and quick-preview history; cancelled owners only
appear in All. Fewest/most orders is a separate shared toolbar select and sorts
the complete result before the 30-contact page is selected.

Vendors now share the customer columns, quick-preview component, row action menu,
contact editor and grouped detail page. Vendor transactions include acquisitions,
technical issues linked to the vendor (falling back to their service vendor), and
legacy service requests without technical issues. A technical issue's service
parent is not counted again. Settlement uses positive actual liability and linked
owner/type/direction/currency payments in PAID/COLLECTED state. Partial/unknown
amounts stay unpaid. Mixed currencies do not produce a fabricated VND total.
Owner-read and owner-payment permissions are intersected; unauthorized owners do
not contribute. Vendor financial fields and internal notes remain permission gated.

No public-schema, dependency or migration changes. The PostgreSQL regression used
only a unique `contacts_test_<uuid>` schema, removed in finally; no customer/order/
vendor fixture rows were written to public tables.

## Verification

Current-schema TypeScript, scoped ESLint, nine service/permission tests, synthetic
API checks and domain/button guards passed. Existing directory dirty-edit/save/
retry/navigation and readonly UI regression passed. Browser checks covered both
directories, sidebar views, sorting, quick previews, detail/edit, 320/390/768/1440
widths, zoom and touch; vendor narrow navigation/detail had no body overflow.

Owned PostgreSQL fixtures passed global sorting across more than 30 contacts,
per-view counts/totals, cancellation, partial/settled/refund/direction handling,
technical-parent de-duplication, legacy services, mixed currencies, owner scopes
and private-field checks. Read-only queries against actual staging data passed.
All nine PR182 CI workflows passed at the head above. Full NAS build passed.

Authenticated post-activation checks passed both directory pages, status counts,
cross-page ordering, matching list/preview scopes and totals, customer/vendor
detail pages, bounded histories, media editor and all referenced JS assets.
The temporary test account was deactivated in finally. No real Codex work was
dispatched. LAN login returned 200; public internal-claim ingress remained 404.

## Runtime and rollback

- Admin container: `e9a4d70f575fe1c2f1dcf93550660cb15a0cc975816d3e882614e54317fec029`.
- Runtime: `watch-shop:staging-contact-status-1bfd08f9`, image
  `sha256:d93fd252a894f3c7108101dadfb72b04ee9df67495eb4b77c1aad354c4f7f062`.
- Ops: `watch-shop-ops:staging-contact-status-1bfd08f9`, image
  `sha256:72015d994a2fe39e229de7b561a6bf7d7e9dd61749f160019190506db24e3a20`.
- Stopped rollback: `watch-shop-contact-status-admin-rollback`, container
  `7afc313b898de83938473c6c43d314d848c3ed7680261c4d78f1d2cac7263c45`, source
  `a433563595dfb931963c4704d59260cf931cc37b`, image
  `sha256:0011260a852ea6ef684b6e10c2b0750ad3357d9fafc2d81554dea9cc063d821a`.

Both staging database URLs were guarded. All admin env and HostConfig were
preserved, including OAuth, Calendar/Codex keys and flags. Worker queues were empty
before its brief pause; the same worker container/image/config/volumes were
restarted unchanged. Storefront was unchanged. Only the two existing admin proxies
were validated/reloaded; ingress rules were not changed. No database restore.

Private release artifacts and the non-secret deployment receipt are under
`/share/CACHEDEV1_DATA/homes/user/.staging-deploy/contact-status-1bfd08f9-20261130`.
Do not print build.env, runtime env or tokens. Recheck live metadata before reuse.
