# Ben internal-chat ingress

On 2026-12-19 the owner reproduced the mobile bootstrap failure on Ben while
admin worked with the same account. Read-only inspection found no internal-chat
locations in the live Ben proxy. GET /api/admin/internal-chat returned proxy 404
versus upstream 401 without cookies. The file collection and file-item paths
were also blocked. This is an ingress failure, not evidence of lost chat data.

The reference fragment ops/deployment/nginx-ben-internal-chat.inc.conf adds only
GET/POST on the chat endpoint, POST on its file collection (11 MB request limit),
and GET/DELETE on UUID file items. GET implicitly includes HEAD. The existing
Ben Origin map is used as for the assistant endpoint; arbitrary Origins and
cross-site requests remain rejected by application checks. Staff, membership,
history floor, file ownership and file retention checks remain authoritative.

This is not automatically installed by an app release. Applying it changes the
production access allowlist and requires explicit owner approval. Compare live
config with the reviewed hash, preserve maintenance gate and Host/Origin rules,
back up, write the candidate into the existing file inode, nginx -t, then reload
only the Ben proxy. Restore that same file on failure. Follow
ben-watch-lookup-ingress.md. Do not open broad /admin or /api/admin prefixes.

Acceptance must compare the Ben listener with the app: unauthenticated allowed
paths reach auth (401), unsupported methods stay denied, malformed/nested file
paths, users and internal worker routes stay 404. Then verify authenticated
roster, existing messages, avatar and attachment reads on Ben. Do not send real
messages or change group membership solely as a smoke test. Check notifications
and photo uploads through authorized disposable fixtures.

The live /admin/ben/media route was also absent during diagnosis (proxy 404,
upstream login redirect). It is outside this three-route chat repair and needs
its own route/dependency review before exposing it.

## Reviewed candidate

The candidate was built from live config SHA-256
09a19108120c7729b5c9f4a4dad67d1d24eda4e7e7b2070d71579dd248765780.
Nginx in the existing Ben proxy successfully validated the complete candidate
using a temporary config, removed afterwards. The live config was not written
and the proxy was not reloaded. Refresh the hash before an approved apply.
