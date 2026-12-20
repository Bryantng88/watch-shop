# Mobile panel contract

Applies to admin and Ben at widths up to 760px, in Simple and Midnight Blue. Public storefront UI is outside this contract.

## Two presentations

- **Sheet:** short actions, search/pickers, group creation, managed groups, sharing and scheduling. Open against the bottom edge, full width, rounded top corners (20px), with a quiet handle. Content determines height, capped by the visible viewport minus 16px.
- **Screen:** long work/technical details, watch previews and media workspaces. Fill the visible phone viewport with square corners and a persistent header. Do not place a small desktop dialog in the top-left of the phone.
- Desktop: centered dialog, 32px outer clearance, existing content/workspace/media maximum widths. Tooltips remain anchored and non-modal.

## Shared structure and tokens

Use `AdminPanel` from `AdminPanel.tsx`; `AdminContentDialog` and `AdminFormDialog` delegate to it. Use semantic `--admin-color-*` tokens throughout. Sheets use the page surface, not a separate white-only or gray card palette.

- Header: title 16px/24px, medium weight; close target 44×44px, 22px icon, right aligned. Supporting description 12px/18px. No ornamental separator lines.
- Body: 16px horizontal padding, 16px between form sections, one scrolling content area. Avoid stacking multiple outer scroll regions.
- Fields: persistent labels, 16px input text on phones, minimum 44px control height, 8px corners, semantic soft surface and border. Checkboxes/radio controls are 20px, inside rows at least 48px high. Clicking the entire member label toggles it.
- Lists: avatar/icon, primary name, optional quiet second line and disclosure; minimum row height 52px. Managed groups use this recipe instead of an unstyled text button.
- Actions: one primary action. Supporting actions are quiet. Footer/actions use the same surface; respect bottom safe-area padding. Avoid a different action style in every tab.
- Busy forms pass `busy` to the shared panel, disable duplicate submits and prevent dismissal until the request finishes. Errors remain next to their form; retry keeps entered values.

## Interaction and accessibility

Native dialogs own modal focus, Escape and background inertness. Restore focus to the opener after closing; lock background scrolling while open. Read-only panels may dismiss on backdrop; editable forms opt in explicitly. Accessible names must identify each panel and close action. The visible-viewport height and bottom offset update when the keyboard opens; content remains scrollable. Respect reduced motion.

## Adopted surfaces

- Chat action, member, group, storage, history and reference panels: `AdminPanel`.
- Create group: shared field/action styles, 48px member rows, primary submit and busy dismissal guard.
- Standard content/form dialogs, including media editors: shared wrappers.
- Mobile work schedule/filter/share popovers: sheet; informational tooltips stay anchored.
- Existing work/technical detail forms and business previews: shared `ADMIN_PANEL.businessScreen` geometry while retaining their existing mutation/focus/dismissal handlers. New detail flows should use the full shared component rather than duplicating geometry.

Do not add one-off mobile top/left offsets, separate palettes, or a new modal primitive for another business tab. Preserve domain permissions and request semantics when migrating a surface.
