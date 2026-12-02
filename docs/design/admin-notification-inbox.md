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
