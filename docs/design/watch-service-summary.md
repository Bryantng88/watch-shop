# Watch service summary and on-demand history

The complete Watch Detail view has one Service summary in “Tình trạng đồng hồ”.
The summary opens the existing shared AdminContentDialog with all service requests
and technical issues. Request and issue previews retain their original callbacks;
completed requests remain available in history. No service list is permanently
rendered below “Cần chú ý”, including when there are no requests.

Open requests add individual actions to “Cần chú ý”. The terminal request statuses
match the watch-detail read projection (COMPLETED, DELIVERED, CANCELED). This is a
presentation filter only; summary counts, permissions and service truth remain
server-owned and are not inferred from workflow progress or financial totals.

The Watch tools menu retains create-request, service-history and service-board
entry points. Creation retains the existing service intake validation, request
payload, feedback and navigation. The existing API remains the authorization
boundary. This change does not grant new permissions or change service state.

ServiceCard defaults remain unchanged for workbench and other consumers. The
complete detail view keeps a single invisible intake controller mounted, so the
existing watch:create-service event still works. Its dialog-rendered history
instance delegates creation back to that controller and does not subscribe to
the global event; this avoids duplicate modals/commands. The shared history
dialog closes before opening a request, technical issue or intake form.

Acceptance: empty, active and history-only states; request/issue IDs; complete
history; service-board route; create from tools and history; one intake request
per confirmation; cancelling/closing without mutation; keyboard and narrow panes.
Preview fixtures use synthetic data and mocked API/navigation boundaries.
