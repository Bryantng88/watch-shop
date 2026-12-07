# Notification recipients

Business inbox notifications use an explicit milestone catalog in `business-inbox-policy.ts`. Active ADMIN accounts always receive them, including their own actions. Other active users receive the event when their effective permissions grant access to its business area. Payment audiences are selected by the payment type, not by a generic finance or sales role. Every default notification records the required permission and the inbox rechecks it before exposing content or a destination. Ordinary field saves do not broadcast.

The existing Zalo rules remain independent. Web inbox delivery does not require a Zalo rule or recipient group. Default web notifications are deduplicated by business event ID and user ID, inside the business event consumer transaction. Failed/retried deliveries do not reset read state. No historical notifications are replayed automatically.

Work notifications retain owner, assignee, whole-work share and entry-share recipients. Active ADMIN recipients are added and deduplicated; entry-only recipients keep their scoped presentation. ADMIN has read-only observation of an explicitly opened work item, checked against current active role membership; it does not grant edit rights, persist shares, or add all private work to the default personal list. Removing the ADMIN role removes observation immediately. The ordinary work ACL continues to control edits.

The contract does not broadcast private work updates to everyone with TASK_VIEW. That permission is not a substitute for sharing a personal work item. Existing web push delivery remains scoped to live work access; ordinary self-actions stay quiet except for ADMIN.

No production database rules or Zalo configuration are changed by this implementation. It takes effect for future events after the application is released.
