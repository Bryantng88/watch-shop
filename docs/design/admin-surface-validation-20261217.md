# Admin form/list validation — 2026-12-17

All 28 runners below passed locally using synthetic backend/action ports and the actual UI components. This validates the represented flows and responsive/theme states; it does not claim every authenticated data combination was visited.

Also passed: TypeScript (noEmit), domain layering, source audit (606 TSX files; 215 with classified form/list boundaries), shared adoption guard (11 table adapters / 12 form consumers), and the production build. Retained header/control/overlay/calendar/image/grid boundaries are documented in the audit and exceptions file.

The initial missing CSS/Windows fixture-path failures were resolved by supplying generated global CSS, an ESM file URL, and a portable OS temporary output directory. The broad Personal Work responsive runner now passes with the same CSS setup as CI. Scoped lint passes for the new shared components, adoption guard and browser runners. The 16 existing lint errors in acquisition, technical assessment and shipment editor files match the previous commit; they were checked against HEAD, not suppressed.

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

| `scripts/check-vendor-technical-ui.cjs` | PASS |
| `scripts/check-admin-data-table-ui.cjs` | PASS |
| `scripts/check-admin-queue-table-ui.cjs` | PASS |

The shared component follow-up is documented in [the adoption matrix](admin-shared-surface-adoption-20261217.md). Regression covers mixed/locked/off-page selection, busy/error/retry/empty states, stable row and expanded drafts, actual payment completion callbacks, shipment action portals, workflow popover dismissal, Light/Midnight sticky cells and 320–1440px layouts. The source audit remains a compatibility scan for legacy surfaces outside the migrated cohort.
