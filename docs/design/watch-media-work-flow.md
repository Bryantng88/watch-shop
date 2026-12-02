# One Watch media work entrypoint

Updated 2026-12-01. New Watch media requests use the daily WatchShop command
`addDailyMediaWork` from both the media editor and Watch quick preview. The form
selects the work part, assignee, work day and request. Retire the separate
photoshoot RPC/form and the Media choice in generic personal-work creation.
New daily work has no additional Media tag.

Existing Media tasks retain IDs/CV numbers, ownership/shares, schedules,
checklists, completion state and activity. A read adapter presents the retired
category as WatchShop and constructs processing links from authorized current
Watch product IDs. No automatic regrouping, copying or production data rewrite
runs. Legacy work types remain an internal compatibility marker across edits;
the visible form uses the common work type. Saving these tasks retains their
Watch links and can replace the retired category tag with WatchShop.

The Media domain/type constants remain only for compatibility. They are not a
second selectable creation workflow. Non-media tasks, events and continuous work
retain their existing behavior. No production migration is required.

Checks: `media-work-policy.test.ts`, `media-daily.test.ts`,
`check-watch-quick-preview-ui.cjs` and `smoke-watch-media-ui.cjs`.
