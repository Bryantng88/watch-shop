# Admin notification inbox

Uses the existing admin UI contract: shared management heading, view tabs,
flat rows, quiet row actions and the standard read-only content dialog.

The bell opens `/admin/notifications`. Its unread count loads on mount, refreshes
every 30 seconds while visible and on focus, and synchronizes after read actions
across tabs. Count failures retain the last known count and expose an error label.

Opening the center, filtering, scrolling or loading a detail does not mutate read
state on the server. The UI marks a notification read only after its detail has
loaded, or on an explicit read action. Failed writes retain the previous state;
the user can retry. Users can restore unread state. Read state does not mean the
underlying work or business operation is complete. Read-all applies to the user's
whole inbox, not just the currently loaded page or filter.

List requests are bounded to 1–50 rows (20 by default), use a user-scoped cursor,
and order by updatedAt then ID. A fixed scrolling region loads additional pages;
read/unread filters and search run on the server. Summary requests count unread
notifications without loading the list. Source identities are resolved in batches.

Details reuse the rich Ben presentation and load the full activity body when
available. Only the recipient can read or change their notification. Current work
and entry sharing are checked again before returning details; full-work snapshots
are withheld after access is downgraded. Raw metadata is never sent to the browser.
Legacy Watch IDs are mapped to Product IDs. Unrecognized or unsafe destinations
have an explanation and no business action, rather than an unrelated fallback.

No production data backfill, notification replay, push permission change or
business-status mutation is part of this UI. No new schema is required.

## Source filters

Notification kinds and business groups are workspace destinations in the shared
secondary navigation: all, work/activity, business, system and unclassified. Business combines orders,
payments, stock, technical, media and other business notifications, including
work activity linked to these domains. Only the selected destination expands the
read-state submenu (all/unread/read), using the same nested presentation as the
product/contact workspaces. Selecting a destination resets read-state to all while
preserving search, severity and time. Narrow containers show labeled category and
status selects. The flat toolbar reuses the Contact Directory search recipe and
shared icon-select/refresh controls; it contains no duplicate category dropdowns.
Active severity/time values are shown as metadata with a clear-filters action.
The optional unread submenu count is global only under the all destination; header
counts explicitly say they cover the whole inbox.
Source descriptors are shared by database predicates and DTO labels. Reserved
system types take precedence, then work/task sources, then business sources;
unknown historical types remain unclassified. Titles and error prose never determine
classification. Error severity uses failure event codes and legacy urgent system-job
notifications; an urgent work assignment remains attention, not a system error.
Unread count remains global. Filters execute before cursor pagination. System-error
rows show a concise explanation; their full original diagnostic is returned only
by the detail endpoint, after recipient/access checks. No historical data is rewritten.

## Table and counts

Rows reuse the shared Operations table: notification (with unread dot), classification,
severity, read state, updated time and read/unread action. The bounded list scrolls
vertically and the table scrolls horizontally inside its container on narrow screens.

The counts endpoint returns category totals, all/unread/read totals for the active
category, and the exact filtered result total. Search, severity and time apply to
these counts; read state only selects the result total. Categories can overlap when
work activity is linked to business, so category totals are not additive. Aggregates
run as a repeatable-read database snapshot, load no notification bodies and are not
repeated by cursor loading. All category/read-state counts are returned together. Switching category or read
state reuses that snapshot; search/severity/time changes, read writes, refresh and
cross-tab changes invalidate it without resetting the list scroll. Count failures offer retry and
never masquerade as zero. The header bell retains the global unread count.
