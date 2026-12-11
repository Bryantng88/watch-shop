# External vendor technical access

Access contract, 2026-12-07.

Confirmed scope: external vendor has a separate login and only the Technical
Issues currently assigned to their Vendor record in VENDOR mode. They update
progress and propose their own cost, then submit completion. Shop performs final
acceptance and settles through existing completion/payment logic. External
users never receive general SERVICE_VIEW or SERVICE_UPDATE.

One dedicated account per Vendor, live account/user/vendor
checks, separate `/vendor/technical` list and strict `/api/vendor/technical` API.
Restrict external accounts at middleware as well as each owning command; no
general admin shell, customer/order/payment/product APIs or unrestricted Media
API. Admin creates/disables accounts from vendor detail with USER_MANAGE plus
SERVICE_UPDATE (or ADMIN). No production account/role/data is modified by coding.

Vendor reports are separate from TechnicalIssue completion. Scope is rechecked
under the issue row lock on writes, with report version checks. Only current
vendor reports are visible; reassignment and account revocation remove access.
Only report charge and final charge for that issue may reach the external DTO;
customer identity/contact, internal notes, order/pricing/cost/margin and other
vendor details are excluded. Shop review uses existing TechnicalIssue completion
and its payment/outbox path in the same transaction.

Source base: main a3b6a6cc42b992bacb9ce334e1a201907be49360. Independent new PR;
preserve existing PR203 and dirty working trees. Read AGENTS.md, UI contract and
domain layering contract before implementation. Environment VPN is unavailable;
no staging/production actions are authorized.

Vendor login uses `vendor_auth_token` with a purpose-bound signature. Staff token
verification rejects vendor tokens; staff getCurrentUser rejects any linked
external account, even if an administrator accidentally adds internal roles.
Vendor identity, account state and assignment are checked freshly at each API.
No vendor-facing endpoint accepts an actor/vendor ID or a final payment amount.

Deployment requires the forward Prisma migration before application rollout.
No automatic account seeding or production account creation is performed. Staff
creates the account from the vendor information dialog and sends credentials through their normal
private channel. Disable access there to revoke it; do not delete the account to
convert it into a staff user. Keep the additive tables if rolling back app code.

Draft saves do not emit events. Completion submission emits one versioned
milestone for staff notification; retries deduplicate, while a later resubmission
after return is a new instance. Staff acceptance remains the owning TI completion
command and existing payment transaction. Vendor cannot access unrestricted media
or customer/order APIs; attachment handling is outside this initial portal scope.



## Vendor business roles (2026-12-08)

`Vendor.businessRoles` is multi-select: TRADE (Mua bán), TECHNICAL (Kỹ thuật),
and STRAP (Dây). Business roles classify the supplier and do not grant login or
staff permissions. One vendor may have any nonempty combination. The contact
editor, directory rows and detail facts use the same labels.

The forward migration preserves vendor IDs and relationships and maps existing
SUPPLIER/PRIVATE_SELLER to TRADE, SERVICE to TECHNICAL, BOTH to TRADE + TECHNICAL.
The scalar role remains for legacy callers. Empty arrays from older create paths
fall back to the scalar classification. Older edits without businessRoles preserve
all explicit roles; role-aware saves synchronize the compatible scalar while
retaining PRIVATE_SELLER identity when there is no technical role.

Authorized staff open “Tài khoản đăng nhập” in vendor information. Account
creation and management stay in a compact dialog on that detail route, with the
same USER_MANAGE plus SERVICE_UPDATE (or ADMIN) guards. Choosing a business role
does not create an account, grant permissions, reassign a TI or emit an event.

Only active vendors with TECHNICAL are eligible to create or enable technical
access; combinations with TRADE/STRAP are supported. An active linked account
must be locked before TECHNICAL can be removed. Locked accounts retain their
identity/history; restoring TECHNICAL does not automatically enable them. Existing
ineligible accounts can always be disabled. Login, middleware, dedicated session
identity and every portal command/query enforce current technical eligibility.

Provisioning/enabling and role changes lock Vendor before reading the account.
Vendor contact saves use ReadCommitted so the eligibility check sees accounts
committed while waiting for that lock; customer duplicate-phone handling retains
Serializable. Portal writes take Vendor SHARE, account SHARE, then issue UPDATE
locks, preserving the same ordering and serializing role revocation with writes.


## Username login and account management (2026-12-08)

`User.username` is a unique, normalized lowercase login identifier (2–40 ASCII
letters/digits/dot/hyphen/underscore, no @). User.email is optional. New account
forms prioritize username + password; no synthetic email addresses are created.
Existing usernames are not guessed or backfilled: existing email/password login
continues, and staff can assign a username through user editing. Session signatures,
expiry and separate vendor/staff cookies retain their existing behavior.

Account administration is available through the “Tài khoản đăng nhập” dialog in
vendor information; it never redirects to or injects a form above the Users list.
The dialog uses shared AdminFormDialog geometry/focus handling, preserves route
and scroll context and guards dismissal during requests. User management remains
the central account list. The owning APIs retain dedicated account-management
permission and external-identity guards. Vendor creation requires username/password
and derives display name from the Vendor. Email remains optional contact data.

Directory tables use a separate vendor-role column and explicit “Xem N giao dịch”
controls. Customer order counts use the same visible action wording.

After username-only users exist, keep a client compatible with nullable email
when rolling back application code. Restoring an older Prisma client that requires
email would fail to read those accounts. Existing emails/passwords are never
rewritten and no fake email backfill is performed.

## Itemized vendor work (2026-12-09)

The original TI summary, area and catalog are retained as “Đề xuất từ shop”.
Vendor may choose other active TechnicalDetailCatalog entries across all areas,
add/remove up to 20 distinct operations and enter a VND cost and completion state
for each line in the same form. Draft completion is saved explicitly. Submit
requires every active line completed and priced (zero is valid); totals are
computed on the server. Source labels are derived from the shop snapshot.

The first active operation maps to the original TI; additional operations use
canonical TIs in the same assessment/SR and vendor through the existing owning
commands. Removed operations are canceled rather than deleted. Permanent parent
report links keep generated TIs grouped in this vendor's portal; reassignment
revokes old-vendor access and allows the new assignee to work independently.
Versions and parent/child row locks serialize vendor edits and shop acceptance.

Shop accepts or returns the entire report. Prices remain vendor-owned. Acceptance
completes each canonical TI at its submitted line cost in one transaction using
the existing payment/outbox path, children before the original TI. There is one
payable per operation, with no extra total payable. Failure rolls back the whole
acceptance. Direct completion of an itemized TI requires its report's acceptance
context, so staff cannot bypass the submitted costs. Price insights use canonical
per-operation TI costs; the vendor/report view displays the total.

The additive migration snapshots existing suggestions and backfills a primary
line for existing reports with a catalog. Older clients can read the prior fields;
editing an itemized report requires reloading the new form. Rollback retains the
new tables and existing history. No new public route or permission is introduced.
