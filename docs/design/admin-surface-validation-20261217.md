# Admin form/list validation — 2026-12-17

All 25 runners below passed locally using synthetic backend/action ports and the actual UI components. This validates the represented flows and responsive/theme states; it does not claim every authenticated data combination was visited.

Also passed: TypeScript (noEmit), domain layering, source audit (604 TSX files; 219 with classified form/list boundaries), and presentation-only AST comparison of the domain/app edits. Retained header/control/overlay/calendar/image/grid boundaries are documented in the audit and exceptions file.

The initial missing CSS/Windows fixture-path failures were resolved by supplying generated global CSS, an ESM file URL, and a portable OS temporary output directory. The broad Personal Work responsive runner now passes with the same CSS setup as CI. Existing lint errors in legacy acquisition files are on untouched business lines; new audit/shared code passes scoped lint.

| Runner | Result |
| --- | --- |
| `scripts/check-admin-detail-ui.cjs` | PASS |
| `scripts/check-acquisition-detail-ui.cjs` | PASS |
| `scripts/check-consignment-ui.cjs` | PASS |
| `scripts/check-order-service-follow-up-ui.cjs` | PASS |
| `scripts/check-contact-directory-status-ui.cjs` | PASS |
| `scripts/check-customer-orders-ui.cjs` | PASS |
| `scripts/check-vendor-reconciliation-ui.cjs` | PASS |
| `scripts/check-strap-list-ui.cjs` | PASS |
| `scripts/check-technical-cases-ui.cjs` | PASS |
| `scripts/check-vendor-profile-ui.cjs` | PASS |
| `scripts/check-vendor-technical-surface.cjs` | PASS |
| `scripts/check-database-recovery-ui.cjs` | PASS |
| `scripts/check-sharp-media-editor-ui.cjs` | PASS |
| `scripts/check-notification-inbox-ui.cjs` | PASS |
| `scripts/check-work-settings-ui.cjs` | PASS |
| `scripts/check-watch-quick-preview-ui.cjs` | PASS |
| `scripts/check-watch-technical-history-ui.cjs` | PASS |
| `scripts/check-admin-management-ui.mjs` | PASS |
| `scripts/smoke-operations-compact-ui.cjs` | PASS |
| `scripts/check-dark-interaction-surfaces.cjs` | PASS |
| `scripts/check-midnight-surfaces.cjs` | PASS |
| `scripts/check-work-update-views-ui.cjs` | PASS |
| `scripts/smoke-work-responsive-ui.cjs` | PASS |
| `scripts/check-admin-surface-rhythm.cjs` | PASS |
| `scripts/check-storefront-visibility-ui.cjs` | PASS |
