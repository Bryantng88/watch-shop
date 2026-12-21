# Remembered device sessions

Installed apps default to remembering the device; browser login keeps the explicit checkbox. The user's opt-out always wins. A remembered login creates a random, opaque HttpOnly, SameSite=Lax cookie (Secure on HTTPS) backed by an AuthDeviceSession row. Only the secret hash is stored in the database. Credentials are never stored in localStorage or returned by the device-management API.

The session expires after **30 days without use**. Authenticated activity extends that deadline, throttled to once every five minutes. Middleware validates and renews before rendering protected pages, so reopening the app does not depend on a client-side refresh racing a redirect. The visible app also refreshes periodically and on focus/online. Network failures and Cloudflare errors never trigger application logout; only an explicit application 401 does. Cloudflare Access remains an independent outer session.

Every device request checks live revocation, expiry, active account, password version and staff/vendor scope. Logout revokes the presented session on the server before clearing cookies. Password changes invalidate existing remembered sessions; inactive users cannot use them. In Profile → Thiết bị đăng nhập, staff can list and revoke their own remembered devices. Revocation of the current device also clears its cookie and push subscription. Renewals cannot undo a concurrent revocation.

Opt-out keeps the existing fixed 12-hour session. Existing legacy cookies remain valid only until their original expiry and are never silently enrolled or extended. After rollout, users sign in once with remembering enabled to enroll a device. Staff and external-vendor credentials stay separate and existing permission checks still apply.

## Rollout

Apply `20261221140000_auth_device_sessions` and generate Prisma Client before starting the new application. This is additive and does not rewrite existing users or cookies. Existing legacy sessions remain compatible. Deploy all instances against the migrated database; do not drop this table while the new app is running. A rollback to older app code requires users enrolled in the new device flow to sign in again.

Expired/revoked rows can be removed by ordinary retention maintenance; no per-device raw user-agent or IP address is stored. Device names identify browser/platform, not a hardware fingerprint. Clearing browser data removes the local remembered credential and requires login again.

Validation includes mocked policy/API/middleware contracts, real browser foreground/offline behavior and disposable PostgreSQL acceptance applying the additive migration. CI performs complete-tree TypeScript and build checks.
