# Notification policy console

`/admin/system/channels` is the Admin console for event/channel policies. It uses
AdminManagementPage, AdminViewTabs, AdminDataTable (stacked on mobile), AdminButton
and the shared guarded dialog with AdminPanelFooter feedback. No KPI cards, new palette, font, or page-local
button variants are introduced. Existing Zalo connection/group/template editing
is preserved at `/admin/system/channels/zalo`; that advanced legacy page is an
explicit unchanged adapter, not a new v2 design reference.

Only a fresh active internal ADMIN can change global policies or the archive
boundary. The server validates the event registry, supported transports, current
roles/active staff IDs, and optimistic versions; mutations and their audit entry
commit together. A user can mute their own enabled inbox/push events, never choose
another user, turn on an Admin-disabled channel or obtain recipient lists. The
authenticated preferences response contains only personal controls and labels.
Zalo remains a group channel controlled by its existing enabled groups/templates;
personal mute and the in-app custom recipient filter do not change Zalo groups.

Quiet defaults select assignments, reminders, review requests, exceptions and
system incidents. Ordinary field/status milestones stay off in the inbox unless
enabled. An event without an implemented inbox/push producer is labelled as
unsupported, rather than showing a nonfunctional toggle. Existing configured Zalo
rules remain active unless its policy explicitly disables that event. New inbox
events use current business permissions as well as the optional custom audience.
Enabling a role/user filter never widens business or record access. Ordinary chat
continues using its existing recipient, mute, membership and history controls.

List queries, pagination and unread counts apply the same server predicate before
loading rows: current notification version, event policy, custom audience and
personal inbox mute. Push independently checks current policy, personal push
mute, archive boundary and the existing record/permission/subscription fences at
delivery time. The existing durable WorkPushDelivery outbox carries business
pushes, with the existing notification/user/endpoint dedupe; opening one routes to
the system notification conversation. No browser or network send occurs inside
the business mutation transaction. Muted/archived queued deliveries are drained
without sending and are not replayed after enabling a channel later.

## Old backlog

The additive migration inserts one fixed archive boundary at rollout. Existing
Notification rows and actual isRead values are retained; records last updated
before that boundary leave the active feed, bell/unread badges and push delivery.
Inbox read acknowledgements do not change updatedAt. A later genuine semantic
update can become current again. Historical pending business events are skipped
using the persisted BusinessEventLog creation time, preventing old event retries
from manufacturing fresh alerts after rollout.

Admin can move the boundary forward after an explicit review naming all users.
The command uses a version check and records an audit; it never deletes rows,
marks them read or alters chat message/read state. Archive history is available
in `/admin/notifications?archive=1` and the mobile conversation filter. Reading
archived cards does not auto-acknowledge them. New events after the boundary are
handled normally. A rollback to an old application ignores the boundary and may
display the backlog again; no data rollback is needed.

## Operator handoff and verification

Application deployment does not install the Ben ingress allowlist. Add the exact
GET/POST `/api/admin/notification-preferences` fragment with the existing Origin
map; retain list/read notification routes and default deny. Do not expose the
Admin policy API through Ben or replace the allowlist with `/api/admin/*`.
Verify unauthenticated preferences GET/POST reaches 401, wrong methods are denied,
and unrelated admin/internal routes stay blocked. No live ingress change or
production archive operation is performed by preparing this PR.

Unit tests cover defaults, recipient filters, personal narrowing and the fixed
boundary. Disposable PostgreSQL acceptance covers Admin/user isolation, no recipient
DTO leak, CAS conflicts/audit, 120 archived unread rows, no fabricated reads,
queued-push suppression and unchanged chat data. Local UI preview uses real shared
components and synthetic data only; save/failure/retry and mobile controls can be
tested without contacting production, Zalo, or push services.
