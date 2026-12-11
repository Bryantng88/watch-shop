# External technical vendor portal (PR205)

Status: application/configuration ready for review; no DNS, Tunnel, production
container or access-policy changes are applied by committing these files.

## Account and daily workflow

1. Authorized staff opens vendor detail, selects Technical business role and
   creates its dedicated username/password under Login account. Credentials must
   be sent securely outside this application; passwords are never displayed again.
2. Each vendor signs in at the dedicated host /vendor/login. No internal Cloudflare
   Access identity, LAN access, staff credentials or admin UI is needed.
3. Vendor sees only VENDOR-mode technical issues currently assigned to that vendor,
   with shop instructions, due date, own progress/result and proposed cost.
4. Start calls the existing technical start command. Save updates the versioned
   vendor report. Submit requests shop acceptance, rather than completing the TI
   or creating a payable. Shop accepts/returns through the existing technical flow;
   accepted actual cost and payment stay under internal financial permissions.
5. Staff can reset password or lock/unlock. Locking/removing the Technical role,
   disabling vendor/user or reassigning a TI takes effect on subsequent reads and
   writes, including already signed-in sessions. A reset changes the password for
   future login; use Lock to immediately suspend existing access.

## API boundary

The vendor API is an adapter/policy boundary in the same modular monolith, not an
HTTP tunnel to internal admin APIs and not a duplicate technical domain. It checks
vendor-purpose cookie, fresh account/role/assignment, strict command DTO, same
origin for mutations, issue/report versions and row locks; then uses existing
owning-domain services and their transactional events/outbox. Clients cannot set
vendor identity, actual cost, payment or final TI status. Conflicts require reload.
Only vendor-safe DTOs are returned; no customer, internal note, order or bank data.

Dedicated endpoints:
- POST /api/vendor/auth/login, POST /api/vendor/auth/logout
- GET /api/vendor/technical (scoped/paginated)
- POST /api/vendor/technical/<id> (start/save/submit)

The login endpoint rejects internal users even if their password is correct.
Vendor tokens have a separate signature purpose and host-only HttpOnly cookies.
Staff-token fallback is disabled on the vendor surface. Page POSTs / Server Actions
are denied; explicit JSON APIs are the sole mutation path.

## Deployment preparation

Proposed hosts: vendor.vinticwatches.vn and vendor-staging.vinticwatches.vn.
Provision a separate app container from the exact reviewed runtime image with
APP_SURFACE=vendor, APP_URL=https://<vendor-host>, AUTH_COOKIE_SECURE=true and a
separate random AUTH_SECRET (at least 32 characters). Give it the environment
needed by the existing technical domain/database and event delivery, using secret
files outside git. Do not copy admin OAuth/Codex/worker secrets unnecessarily.
Use the same environment-specific database, with a small explicit connection pool
budget in DATABASE_URL. No new schema or separate vendor database is required.
Do not change the existing admin/storefront container environment or worker mounts.

Expose the app only on a private Docker network, without a public host port or
Docker socket. Attach a separate nginx ingress using
ops/deployment/nginx-vendor-public.conf.example. Its port 8080 is a private TLS
Tunnel origin; do not publish that cleartext listener on the internet. Point only
the vendor Tunnel hostname at that ingress, keep its admin-host routes unchanged,
and retain a final catch-all 404. Set server_name for staging when testing there.
No Cloudflare Access gate is required for external vendors: application login is
the identity boundary, with ingress login throttling and narrow path/method allowlist.
Health is reachable only directly on the app network for Docker checks, never
through public ingress. Do not expose /_next/image or internal media routes.

Rate limits use the direct peer address by default (conservative when behind a
Tunnel); before deployment configure real client IP ONLY from the specifically
trusted Tunnel proxy subnet. Never trust arbitrary X-Forwarded-For or
CF-Connecting-IP from a public socket. Keep the origin inaccessible externally.
Validate nginx -t and login throttling after selecting the actual network topology.

Resource/rollback: cap vendor app/proxy CPU, memory and connections independently;
size against existing NAS limits. Keep the reviewed previous image/config and
rollback only the new vendor container/ingress. Database migrations remain the
existing PR205 forward-only migrations. Production activation requires its own
release/ingress authorization; this document is not an applied configuration.

## Acceptance before activation

- External phone without LAN/Access: login, list, start, save, submit, logout.
- Two vendor accounts cannot list/edit each other's TIs; reassignment and account
  locking revoke access immediately. Correct staff credentials cannot sign in.
- Internal shop sees the same progress/result/report and can accept/return it;
  final TI/cost/payment and durable notifications follow the existing flow once.
- Direct /admin, /api/admin, /api/auth/login, /api/internal, /api/media,
  /_next/image and page POSTs return deny. Test both ingress and direct app.
- Reject cross-origin writes; issue/report concurrency returns conflict without
  losing updates. Failed/limited login has a useful generic message.
- Confirm mobile and keyboard flow; no internal navigation or private data.
- Verify health, proxy config, pool/resource usage and rollback before routing DNS.


## Vendor workflow follow-up

VendorTechnicalReport.startedAt records vendor activity separately from an already
IN_PROGRESS internal TI. Viewing never starts work. First start/save uses the
canonical technical start/update commands in the same row-locked transaction,
validates an active TechnicalDetailCatalog entry for the TI area, and records
replacement parts. Shop accepts the exact vendor-submitted charge or returns it;
all completion entrypoints reject overwriting an existing vendor report charge.

GET /api/vendor/technical/<id>/image is the only additional ingress route. It
rechecks active vendor account and current assignment, derives the product image
key server-side, reads only the staging media bucket, limits source bytes/pixels
and concurrent decodes, and returns a private non-cacheable WebP. It never accepts
an arbitrary file key or URL. Supply dedicated read-only staging media credentials
to the vendor container; general /api/media and /_next/image remain denied.
Apply migration 20261209100000_vendor_report_started before both app rollouts,
with staging backup/rehearsal and backwards-compatible rollback checks.
## Self-service vendor profile

The vendor's own signed-in account has a focused `/vendor/profile` page, linked
from the assigned-work header. It can change its avatar, phone, email and bank
details, plus its password with proof of the current password. It cannot choose
a user/vendor ID or edit usernames, roles, activation, staff or other accounts.
The vendor password minimum is six characters, with a 72-byte bcrypt maximum;
this shared rule covers shop provisioning/reset and self-service changes.

Contact email is saved atomically to the vendor and login account; phone and bank
details use the existing vendor fields. Version checks reject stale profile
writes. Bank names come from the existing Bank catalog. Existing vendor contact
email is displayed when the account has no login email yet.

Avatars are cropped client-side, validated and re-encoded server-side as a small
128px WebP (at most 48 KB), stored in the existing User.avatarUrl as an image data
URL. This bounded profile-only format avoids granting the vendor application
write access to media storage or exposing internal upload/sign APIs. SVG and
arbitrary remote URLs are rejected by the update command; no image metadata is
retained. No schema migration is required.

The ingress example includes only GET `/vendor/profile`, GET/PATCH
`/api/vendor/profile` and POST `/api/vendor/profile/password`. Profile requests
have a 360 KB body ceiling; password requests use 4 KB and the login rate limit.
Both application route policies include these exact paths/methods and commands
require the active authenticated vendor account plus same-origin mutations.
The example is a candidate configuration: it does not update any live ingress.
Applying it to staging/production requires the normal infrastructure approval
and must retain existing denied routes, limits, upstream and session isolation.

Regression checks: `node scripts/check-vendor-profile.cjs` and
`node scripts/check-vendor-profile-ui.cjs`. The first uses an isolated transaction
port and does not connect to a live database; the second uses real components
with fixture HTTP responses, including mobile/desktop avatar/profile/password
flows. A release must also test authenticated profile persistence and login with
the changed password on the target staging environment.
