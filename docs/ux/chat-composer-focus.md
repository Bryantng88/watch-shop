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
application TypeScript is changed; no full application build was run in this
isolated CSS regression workspace.

Release check: the GitHub production workflow for the PR #284 release commit
`e755961a4c080604f0b80e93c1b00d46624bb824` reports failure (run 51619508288).
The preceding PR #282–283 release reports success and lacks the composed-editor
reset. Workflow state is not a live attestation of the image running on the NAS;
this task did not access or deploy the NAS.
