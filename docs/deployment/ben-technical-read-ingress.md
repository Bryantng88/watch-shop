# Ben grouped Technical reads

The grouped phone Technical workspace reads list/detail data from GET
`/api/admin/service-operation?mode=technical-cases` and `mode=technical-case`.
The previous workspace loaded its initial data on the server. Its page route
being allowed through Ben is not proof that these API reads are allowed.

Read-only inspection on 2026-12-29 confirmed the current Ben proxy omitted this
endpoint: list and detail reads returned nginx 404 text/html at the loopback
listener, while the same unauthenticated requests to the app returned 401 JSON.
Android exposed an HTML-to-JSON parser error and iOS an expected-pattern error.
The safe client response reader prevents raw diagnostics, but does not repair
the proxy route. An application deployment alone does not install this fragment.

`ops/deployment/nginx-ben-technical-read.inc.conf` adds one exact endpoint,
GET/implicit HEAD only, and only the two grouped Technical read modes. No broad
admin prefix, write methods, login bypass or Cloudflare policy change is needed.
Application staff authentication and SERVICE_VIEW checks remain in place.

For an owner-approved repair, recheck the actual container, mount, live config
hash, listener and upstream described in `ben-watch-lookup-ingress.md`. Compare
the whole candidate and validate nginx syntax before applying. Back up the exact
live file, preserve the bound file inode, and reload only the Ben access proxy.
Restore the same file and reload if validation or acceptance fails. No app or
database restart is required.

After apply, unauthenticated list/detail GETs through Ben should return the app's
401 application/json. POST must remain denied; missing/unrelated modes and
`/admin/users` must remain 404. Test at the loopback listener using the Ben Host
header. Public Cloudflare login redirects are not authenticated acceptance;
verify the list and detail from the user's signed-in phone without mutations.
