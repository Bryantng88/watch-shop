# Vendor reconciliation release handoff

This is preparation, not authorization to deploy or modify production accounts.

The normal release migrates `20261213090000_vendor_reconciliation_customer` before
starting the new application. It adds one nullable unique Vendor-to-Customer link
with an FK and an account reconciliationEnabled flag defaulting to false; no
existing contact, payment or role is changed and no account gains financial access.
Keep this additive column on an app rollback; older app versions simply ignore it.

Deploy the dedicated vendor runtime at the same reviewed release as the admin.
Preserve APP_SURFACE=vendor, environment, workers, volumes and existing ingress.
The current production workflow's admin rollout is not proof that a separately
managed vendor container/proxy has updated. Verify both separately.

Merge the exact page/list GET routes and scoped item-image GET regex from the
updated vendor nginx example into the
live dedicated ingress without broadening `/api/`, `/admin`, general media or
Server Action access. Validate nginx syntax before reloading and retain the old
config for rollback. These live infrastructure steps require their usual explicit
authorization. No new public port, credential or model worker is needed for this
portal (rembg is a separate change in the same PR).

In an isolated acceptance environment:

- Create or use synthetic vendors A/B, customer A and purchase/order/service rows.
- As authorized staff, open Vendor > Tài khoản đăng nhập. Explicitly enable
  Cho phép đối chiếu công nợ and select the correct Customer. Existing technical
  login remains unchanged; a finance-only trade vendor should land on công nợ.
- Verify own purchases, sold watch names/SKUs, accepted service costs, partial and
  paid payments, unpriced values, separate currencies/directions and pagination.
- Confirm no data from B or another customer, no draft/cancelled/internal work,
  no private notes/customer contacts/admin links and no payment-write controls.
- Verify disabling the account, revoking the finance permission and removing the
  customer link each take effect on the next request. A technical-only account
  must get 403 for the financial API while retaining technical access.
- Verify a finance-only account cannot read/write technical work or use a staff
  cookie/API, regardless of accidental broad roles. Check exact ingress methods.

Automated checks: `check-vendor-reconciliation.cjs` uses isolated embedded
PostgreSQL through PGLITE_MODULE_PATH; `check-vendor-reconciliation-ui.cjs` uses
PLAYWRIGHT_MODULE_PATH and optional CHROMIUM_EXECUTABLE. The vendor CI installs
both tools outside app dependencies, applies the forward migration and runs the
existing technical portal/profile/auth regression checks. No production seed is
part of these tests.

The production runner now updates an existing dedicated vendor runtime after the app and Ben are healthy. It uses the same immutable runtime digest, preserves vendor origin/authentication/environment, bind/security settings, copies only the active runtime DB identity and strips recovery-control credentials. Candidate private-surface checks run before retiring the old runtime; network aliases and proxy reload follow promotion. Failed probes keep the original runtime; later failures restore it and fail the release. The stopped old vendor is retained with restart disabled.

To apply a reviewed vendor ingress candidate in that release, provision `vendor-nginx.release-candidate.conf` and `vendor-nginx.release-candidate.expected-sha` under `/share/WatchShop/vendor-production`. The latter is the SHA-256 of the current `vendor-nginx.conf`. Independently validate candidate nginx syntax first. The runner refuses changed current configuration; it never replaces the live proxy from an unchecked repository example. Private backups of the current configuration remain part of the commissioning procedure.
