# Ben purchase-request work

## Diagnosis (2026-12-05)

CV-59 through CV-68 are durable purchase-request work items, owned by the active
SALE_ADMIN. They have no checklist entries and their source requests are still
WAITING/PROCESSING, without a terminal outcome or an order. The owner has
TASK_VIEW and ORDER_VIEW/ORDER_CREATE/ORDER_UPDATE. The source lifecycle guard
correctly prevents generic work completion until the request has a result.
The Ben proxy did not allow the request APIs used by PurchaseRequestWorkPanel,
so the owner could not load the source or use its resolution controls on Ben.
No source/work statuses were changed during investigation.

## Default recipients

The intake consumer keeps SALE_ADMIN as owner/assignee and adds normal EDITOR
shares for active ADMIN accounts (currently Long). This uses the existing work
ACL, inbox, attachments and notification delivery. It does not grant general
admin access to private personal work. Existing explicit shares are preserved.
New shares produce an audit activity and a deduplicated SHARED notification;
transaction retries neither create duplicate work nor duplicate shares.

The existing backfill-purchase-request-work.ts release step replays all open
source requests. Existing work now reconciles admin recipients on replay,
without replacing its owner, progress, checklist, source or history. Run its
normal guarded dry run before an authorized apply. This change does not itself
authorize a production data apply or release.

## Ben ingress

Use ops/deployment/nginx-ben-purchase-request-work.inc.conf inside the existing
Ben server. This is an explicit reference, not an auto-installed configuration.
Preserve the Host/Origin map, application auth and permission checks and default
deny. Compare live config before apply, back up, write into the existing bound
file (do not replace its inode), nginx -t, then reload only this proxy. Restore
into that same file if validation fails. Follow ben-watch-lookup-ingress.md.

Acceptance: without cookies, allowed request reads reach application auth
(401); mutation routes reject unsupported methods; unrelated admin paths stay
404. Authenticated acceptance requires opening the work on Ben, choosing a real
request outcome/reason or deliberately creating an order. Do not complete real
customer requests just to test. Request resolution updates the same work and
preserves history; generic completion must not bypass the source guard.

## Approved live ingress repair

The owner separately approved the request APIs and the existing order form's
catalog GETs (products/customers/trade-in-watches) and order collection POST.
No order item edit/delete or broad /api/admin prefix is exposed. Keep source
and order command authorization in place; proxy forwarding does not replace it.
The initial request-only repair was validated and reloaded on 2026-12-05.
Anonymous request GET and complete POST returned 401, wrong-method start GET
403, unrelated admin and worker paths 404. The full repair also passed nginx -t and was reloaded. Anonymous catalog GETs
and create POST return 401; order collection GET/DELETE remain 403, arbitrary
order item and unrelated admin/worker paths remain 404. No app restart or
business-record update was performed. Real order creation is not a smoke test.
