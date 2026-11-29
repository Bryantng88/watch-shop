# Ben watch lookup ingress

The dedicated `ben.vinticwatches.vn` access proxy has a default-deny route list.
Deploying an application route alone does not expose it on this hostname. Admin
login/health HTTP 200 and app container health do not verify Ben's ingress.

PR176's `/admin/ben/watches` initially returned proxy 404 even though the app
contained the route. On 2026-11-29, the owner explicitly authorized NAS diagnosis
and repair. The targeted fix added the GET-only lookup, shared preview/activity
reads and product-detail fallback from `nginx-ben-watch-lookup.inc.conf`.

Verified live target at repair time (recheck before any future operation):

- Container: `watch-shop-ben-access-proxy`, network mode `host`.
- Host-mounted config: `/share/WatchShop/ben-access-proxy/nginx.conf`.
- Container target: `/etc/nginx/conf.d/default.conf`, file bind read-only.
- Existing listener: `127.0.0.1:18466`; upstream `127.0.0.1:3000`.
- Backup: `nginx.conf.backup-20261129-watch-lookup` in the same private folder.

This fragment is an explicit reference, not an automatically installed whole
proxy configuration. Read/compare live rules, back up before changing, retain
the existing Host/Origin map, listener, upload limits, auth routes and deny rule.
Do not open `/admin/` or `/api/admin/` as a prefix or expose worker APIs. GET
implicitly permits HEAD; POST/other methods on the added routes remain denied.

The host config is a file bind mount: replacing its inode can leave the
container reading the old file. Preserve the mounted file, validate with
`nginx -t`, then reload only this proxy. If validation/reload fails, restore the
backup into the same mounted file and validate/reload again. No app restart,
worker replacement, database or credential change is needed.

Verified against the loopback listener with Host `ben.vinticwatches.vn`:
lookup GET returns 307 to application login, preview GET returns 401 without
application auth, preview POST remains 403, `/admin/users` and internal worker
claim remain 404. The public hostname returns Cloudflare Access 302 without
Access credentials; this is not proof of an authenticated page render. Actual
browser acceptance requires the owner to retry after Access/app login.

For future Ben routes, verify both the app permission policy and this separate
ingress allowlist. Inspect the actual Ben hostname after deployment; do not
treat an admin-host health check as sufficient.
