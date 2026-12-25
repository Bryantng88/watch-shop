# Composed chat editor focus

PR #284 already marks the chat textarea with `data-admin-composed-editor` and
uses the shared `composerEditor` reset, exempting it from generic form borders.
The Simple palette's global `:focus-visible` adapter still applied an important
outline to that editor. This could draw a second rectangular focus frame inside
the rounded composer, including when replying.

Exclude the existing composed-editor marker from that generic outline rule and
explicitly reset the shared editor's focused border/outline/shadow. The enclosing
composer retains its existing `:focus-within` border indicator. Ordinary fields,
buttons, palette colors and reply behavior are unchanged. Update the adapter's
Python generator too, so regeneration preserves the exception.

`node scripts/check-chat-composer-focus.cjs` reproduces the old Simple outline,
then checks 128 cases using the actual shared/global CSS in Chromium: reply/plain,
inside/outside forms, workspace/dock, desktop/phone, three Simple palettes/Dark,
and both stylesheet orders. It verifies no inner frame or horizontal overflow,
visible outer focus, unchanged ordinary fields, and matching generator output
for the shared focus rule. Python compilation and script ESLint also pass. No
application TypeScript is changed by the focus reset; no full application build was run in this
isolated CSS regression workspace.

Release check: the GitHub production workflow for the PR #284 release commit
`e755961a4c080604f0b80e93c1b00d46624bb824` reports failure (run 51619508288).
The preceding PR #282–283 release reports success and lacks the composed-editor
reset. Workflow state is not a live attestation of the image running on the NAS;
this task did not access or deploy the NAS.

## Desktop work controls

The work view selector now occupies the desktop heading's secondary line,
replacing the duplicate summary. Filter and merge actions move into the same
heading through the shared `MobileBusinessToolbar desktopInHeader` slot. The
opt-in slot keeps one set of controls and uses the existing mobile panel below
761 px. Other workspaces retain their current placement.

Narrow desktop panes keep the filter and merge buttons as named icons; labels
return when the pane is wide enough. Actions retain their callbacks, floating
panels and keyboard focus. The heading stays 64 px high.

`node scripts/check-work-header.cjs` renders the actual work heading and tools,
checking 604, 360 and 260 px desktop panes plus a 390 px phone. It exercises view
selection, filters, the merge dialog, the creation menu and responsive placement.
The composer regression above covers ordinary chat and reply equally; disabling
reply does not restore the inner textarea border.
