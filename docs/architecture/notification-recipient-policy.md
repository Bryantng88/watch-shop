# Notification recipients

Business inbox notifications use an explicit milestone catalog in `business-inbox-policy.ts`. Active ADMIN accounts always receive them, including their own actions. Other active users receive the event when their effective permissions grant access to its business area. Payment audiences are selected by the payment type, not by a generic finance or sales role. Every default notification records the required permission and the inbox rechecks it before exposing content or a destination. Ordinary field saves do not broadcast.

The existing Zalo rules remain independent. Web inbox delivery does not require a Zalo rule or recipient group. Default web notifications are deduplicated by business event ID and user ID, inside the business event consumer transaction. Failed/retried deliveries do not reset read state. No historical notifications are replayed automatically.

Work notifications retain owner, assignee, whole-work share and entry-share recipients. Active ADMIN recipients are added and deduplicated; entry-only recipients keep their scoped presentation. ADMIN has read-only observation of an explicitly opened work item, checked against current active role membership; it does not grant edit rights, persist shares, or add all private work to the default personal list. Removing the ADMIN role removes observation immediately. The ordinary work ACL continues to control edits.

The contract does not broadcast private work updates to everyone with TASK_VIEW. That permission is not a substitute for sharing a personal work item. Existing web push delivery remains scoped to live work access; ordinary self-actions stay quiet except for ADMIN.

No production database rules or Zalo configuration are changed by this implementation. It takes effect for future events after the application is released.

## Storefront availability

The existing notification worker may submit bounded public availability samples
through its existing internal-job authenticated endpoint. Two consecutive bad
observations create a system incident; two healthy ones create recovery. A locked
`SystemJobControl` record persists the transition and web inbox/Ben push outbox
atomically. Recipients are active ADMIN only, rechecked on inbox reads and before
push delivery. Continued failure and duplicate reports do not reset read state or
create repeated alerts. Device push still requires an existing Ben subscription.
This on-NAS monitor does not promise immediate alerts if NAS/DB itself is down;
see `docs/deployment/storefront-overload-protection.md` for the bounded buffer and
independent monitoring requirement.

## Per-update viewing

Opening a work item once (`firstViewedAt` on shares), reading an inbox notification, and viewing a specific activity are three independent signals. `PersonalWorkUpdateView` records the authenticated recipient and first actual visibility of that activity content. A content hash prevents a view of an old body/title from being credited after edits. New activity IDs never inherit old views. There is no historical backfill or guessed viewing time.

The shared activity card records only after at least 24px of content is visible for 800ms on a focused, visible page, respecting scroll clipping. Hidden/collapsed/offscreen history is not marked. It polls visible cards every 15 seconds for other participants’ receipts. This signals content exposure, not proof of comprehension. Failures show a retry state rather than a fabricated unread state.

Receipts are authorized against the current work/entry share under the same parent lock as share changes; authors are excluded from recipient counts, inactive users are omitted, and scoped entry recipients can see only their own receipt. Whole-work viewers can see current owner/share recipients for the relevant update. ADMIN observers do not become persisted recipients. The receipt table is additive and backward compatible with the previous application; no business history, notification read state, task progress or calendar is changed.
