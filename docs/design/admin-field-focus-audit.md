# Admin field focus audit

Scope: PR #295, based on main `0d5d4457f6f4dc857fd16fe3a9b5d806e03fa247`.
This review changes presentation only, preserving field values, parsing,
validation, permissions, submit handlers and the approved appearance palettes.

`node scripts/audit-admin-fields.cjs` inventories every TSX source under `src`.
At this revision it finds 811 native field declarations in 206 files, across
745 TSX files: 472 inputs, 238 selects and 101 textareas. Repeated list rows
are one declaration; the inventory also includes public and demo sources.
The resulting `.generated/admin-field-inventory.json` records each source
location, attributes and up to four parent controls for ownership review.
Public storefront presentation remains outside the admin CSS scope.

| Field recipe | Focus owner and correction |
| --- | --- |
| Boxed input/select/textarea | Retain the field's native or component border/ring; the Simple bridge adds no second rectangle. Legacy outline-none controls retain a visible focus border. |
| Underline | Preserve the bottom-only shape, including Payment and quick service controls using `border-b` without `border-0`. Emphasize that bottom edge on focus. |
| Transparent inner editor | The form reset preserves its transparent surface, dimensions and original border geometry. Borderless editors inside bordered/ringed controls delegate focus to that outer control. |
| Money, entity/watch picker, price and quick task controls | Preserve the outer currency/search/action layout; keep the inner editor free of borders, outlines and focus shadows. |
| Mobile business search | The surrounding search form owns focus at both desktop and mobile widths, including search controls moved into a header. |
| Chat and Ben composer | Preserve compact auto-growing textareas and the outer composer indicator; standalone textarea resets cannot add an inner frame or minimum height. |
| CSS module fields and header search | Retain their existing component-owned focus recipe. Intentional field borders and the approved header recipe remain. |
| Checkbox/radio/range/file/action | Retain native controls and the existing shared keyboard indicator; do not apply text-editor resets. |

Browser regression uses real Watch/shared primitives, AcquisitionMoneyInput,
EntityLinkPicker and the real chat, Ben and mobile workspace styles. It covers
inside/outside forms, both stylesheet orders, pointer and keyboard focus, Tab
order, disabled controls, currency parsing and entity-search submission, at
1280px/390px in all three Simple palettes and Midnight. The previous composer
regression also exercises reply/plain, workspace/dock and native fallback focus.

This is a source-wide ownership audit with representative browser coverage.
It is not a claim that every authorized route, record or runtime field instance
has been manually opened against production data. Intentional standard form
borders remain; the correction removes unintended extra frames.
