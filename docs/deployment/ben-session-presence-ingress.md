# Ben session refresh and activity ingress

PR262 adds POST `/api/admin/presence`; PR263 adds POST `/api/auth/session`.
The production Ben proxy currently allows neither exact route. App deployment
alone cannot expose them. Ordinary protected requests already renew remembered
sessions in middleware; the new refresh route also supports foreground renewal
when the app has no other request to make. Activity needs its own exact route.

`ops/deployment/nginx-ben-session-presence.inc.conf` is a reference fragment,
not an automatically installed proxy configuration. It reuses the existing Host,
forwarded-protocol and `$ben_origin` handling from the exact chat location, and
permits only POST on these two paths. It opens no API/page prefix. Application
origin checks, staff authentication and live account checks remain authoritative.
No Cloudflare Access policy is changed by this fragment.

Before an owner-approved apply, recheck the live file and hash at
`/share/WatchShop/ben-access-proxy/nginx.conf`, the read-only file bind, listener
`127.0.0.1:18466`, and upstream `127.0.0.1:3000`. Build a complete candidate and
run nginx syntax validation without writing or reloading the live configuration.
Keep an exact backup. Preserve the mounted file inode on apply and restore that
same file on validation/reload failure. Reload only `watch-shop-ben-access-proxy`.

After app deployment and approved proxy reload, unauthenticated POST should
reach application authentication (401); GET and other unsupported methods must
remain denied. `/admin/users`, arbitrary `/api/admin` paths and internal worker
routes must remain blocked. Test the listener with Host `ben.vinticwatches.vn`;
Cloudflare's public login redirect is not proof of an app response. Validate
actual session renewal/activity through the signed-in phone without creating
business data. Do not perform test logouts or write activity for another user.
