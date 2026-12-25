# Workspace control contract

Simple's agreed header, navigation, hover and focus palettes stay unchanged.
Content links and action accents stay blue (`#1d4ed8` / `#2563eb`), as do primary
buttons in every Simple palette. Dark and mobile keep their existing theme paths.

The shared workspace control host reserves flexible width for search fields.
Adjacent commands and selectors use their intrinsic width; they do not divide
the available space equally with search. A child search cap must not leave a
gap before the trailing filter or refresh action. Narrow workspaces retain the
existing search popup.

Desktop work headings expose view, filter and merge as named icon buttons, with
tooltips and keyboard support. The summary retains the current view and count.
Watch audience is one shared selection menu; the duplicate-watch command lives
in the workspace overflow menu and keeps its original callback.

System notification badges use the same red UnreadBadge as work/chat. Read state
belongs to the recipient and is independent of incident resolution. The explicit
read action clears existing unread notifications through the displayed server
watermark, never newer arrivals. It uses the existing notification read flag and
the same owner/technical-source/admin-only visibility predicate as the overview.
It does not resolve incidents, delete history or touch the business inbox. No
schema change is needed. Incident rows fill the available content pane.

Validation:

- `node scripts/check-workspace-control-contract.cjs`: real shared search shapes,
  Watch audience/overflow, blue actions/links across all Simple palettes, System
  read UI and full-width rows, plus narrow-screen overflow.
- `node scripts/check-work-header.cjs`: desktop icon controls at multiple pane
  widths and unchanged mobile tools.
- `node scripts/check-system-health.cjs`: incident projection, scoped reads,
  read watermark/race protection and API validation.
- `node scripts/check-admin-simple-palettes.cjs` and
  `node scripts/check-chat-composer-focus.cjs`: agreed palette and composer
  focus regressions.

Browser checks support `CHROMIUM_EXECUTABLE` where their runner exposes it.
