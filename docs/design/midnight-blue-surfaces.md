# Midnight Blue surface follow-up

The admin appearance picker calls the existing `dark` profile **Midnight Blue**.
Its saved browser key, profile ID, provider and account scoping remain compatible.
This is an admin profile; public storefront images, previews and media keep their original colors.

## Surface rules

- Neutral alpha backgrounds use the same semantic canvas/soft-surface roles as opaque backgrounds.
- Dividers and neutral rings use foundation divider/control-border roles. Preserve domain and warning signals.
- Work sharing uses a semantic soft surface and a wrapping header; its select stays usable on a narrow drawer.
- Website management uses semantic borders, selected/hover states and message tones. Its public preview is unaffected.
- The approved overdue marker is a filled 10px amber triangle. Simple uses pale amber with a softer brown mark; Midnight Blue uses brighter amber with a stronger inner mark. Other task status markers keep their behavior.

## Calendar

Use a blue-black canvas with a low-contrast weekday strip and darker adjacent-month cells.
Dates outside the month are muted but readable. Today uses a slim inset focus outline and a compact blue date disk.
Event categories retain a subtle hue, with readable neutral text. Overdue uses the existing edge marker;
completed items keep their strike-through and subdued treatment. Event opening, creation, navigation,
Google sync and multi-day segment logic are unchanged. Multi-day edges follow responsive cell padding.

## Validation

`scripts/check-midnight-surfaces.cjs` loads the actual foundation, appearance, calendar, sharing and editor styles
into a synthetic browser fixture. It checks Simple/Midnight switching, neutral surface colors,
website hover/dividers, image preservation, today keyboard focus and horizontal overflow at
320/390/768/1440px. This fixture does not exercise authenticated server mutations.
The scoped workflow also runs full TypeScript, targeted ESLint and domain layering on the current PR tree.

The product row menu omits the redundant View action and labels the existing edit/detail destination **Chi tiết**, with a document icon. Quick preview on the product identity and existing permission/sold-item guards are preserved. Legacy toolbar alpha surfaces (`slate-50/60`) follow the same Midnight Blue soft-surface role; the browser fixture includes the checklist editor card.

Use `AdminOverdueIcon` for the same compact overdue signal in personal work and technical case rows. Place it next to the deadline, retain the accessible “Quá hạn” label/tooltip, and keep its Simple/Midnight palette in the shared component instead of domain CSS.
