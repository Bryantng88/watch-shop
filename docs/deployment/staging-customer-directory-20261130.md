# Customer directory and detail — staging, 2026-11-30

Deployed source: `a433563595dfb931963c4704d59260cf931cc37b` on
`staging/pr181-pr182-20261130`. PR182 head: `81cd60aeaa53701fbe4b22cd44a13e038324cf6d`.
This staging integration retains PR181 and PR183. The later documentation commit
is not the deployed code revision. Production and main were not changed.

## Behavior

- Customer list has separate order-count and total-value columns. Count opens
  the shared content dialog, rather than expanding orders within the list.
- Shared row action menu contains Edit (permission gated) and View detail.
- Customer detail uses the shared grouped Watch/Order layout and contact editor.
  It shows contact/address fields, creation/update times and bounded order history.
- Count and value share the complete customerId-linked order scope, including
  drafts and cancelled orders. Value sums canonical Order.subtotal, not revenue
  or receipts. Sales fields/history require CUSTOMER_VIEW plus ORDER_VIEW (or ADMIN).
- No schema, dependency or database migration changes.

## Verification

Current-schema local TypeScript, scoped ESLint, domain layering/button checks,
eight service/permission tests, synthetic API regression and existing directory
UI regression passed. Customer browser checks cover count/value columns, modal
paging/empty/retry/Escape, action menus, full detail, saved edits, restricted sales,
320/390/768/1440 widths, 200% zoom and touch targets. Full detail/edit also checked
at those widths. All nine PR182 CI workflows passed at the head above.

Both the initial build and final build succeeded on their first attempt. Only
the final source above was activated. New ops source was checked read-only against
the staging database before activation: contact DTO allowlist, restricted sales
fields and canonical aggregate values passed.

After activation, an authenticated temporary staging test account verified the
customer directory, order count/value against the database, customer detail,
bounded/scoped order history, media editor and all referenced JavaScript assets.
The test account was deactivated in finally; no customer/order records were edited.
Public login and /api/health returned 200; LAN internal claim route remained 404.
No live Codex work was dispatched as part of this UI acceptance.

## Runtime and rollback

- Admin: `watch-shop-storefront-staging-admin-app`, container
  `7afc313b898de83938473c6c43d314d848c3ed7680261c4d78f1d2cac7263c45`.
- Runtime tag: `watch-shop:staging-customer-detail-a4335635`, image
  `sha256:0011260a852ea6ef684b6e10c2b0750ad3357d9fafc2d81554dea9cc063d821a`.
- Ops tag: `watch-shop-ops:staging-customer-detail-a4335635`, image
  `sha256:c39cd449197ae9210078e73c92bf131d9e3e016a49417411c87127b97b2d4c9d`.
- Retained stopped rollback: `watch-shop-customer-detail-admin-rollback`, container
  `74f649132153e1fe546c1099ec4ce232a3ea7a182d5cbcd7dd28daf0ddb0ddf5`, prior
  source `404b980fac2bf3d010b914a62af8acb5dffbd00c`, image
  `sha256:e9bc9aad0ebbd6ade376ed702c1377b692fb45663df81542c1cbae2ea5b3b2e0`.

Database host/name guards checked both DATABASE_URL and DIRECT_URL against the
isolated staging database. Candidate preserved all admin env and HostConfig,
including OAuth, token encryption, Codex and Calendar settings. Worker queues were
empty before its brief pause; the same worker container/image/env/HostConfig and
volumes were restarted unchanged. Staging storefront was unchanged. Only the two
existing admin proxies were validated/reloaded, with no ingress rule changes.
Rollback retains the previous application; no database restore was performed.

Private build logs, archive, compose file and non-secret deployment receipt live
under the NAS staging release directory
`/share/CACHEDEV1_DATA/homes/user/.staging-deploy/customer-detail-a4335635-20261130`.
Do not print build.env, runtime env or tokens. Recheck live metadata before reuse.
