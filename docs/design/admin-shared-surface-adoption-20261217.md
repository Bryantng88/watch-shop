# Shared table/form adoption — 2026-12-17

This follows the repository-wide boundary audit with component-level adoption.
The registry `admin-shared-surface-adoption.json` is the enforced cohort, not a
claim that every legacy table in the repository has been rewritten.

| Surface | Shared composition | Domain keeps |
| --- | --- | --- |
| Workflow templates | AdminDataTable | Conditions, strategy, edit/delete actions |
| Vendor reconciliation | AdminDataTable, mobile stack | Watch identities, currencies, debt state, access revocation and query pagination |
| Media assets | AdminDataTable, mobile stack | Asset status/profile/links, existing query/filter/page state |
| Payments | AdminDataTable, expanded row, AdminFormFields | Completion/cancel eligibility, reference/note draft and command callbacks |
| Watch product list | AdminTableFrame + hook-owning row/cell adapter | Inventory/sale/media signals, costs and row actions |
| Shipments | AdminTableFrame + row/cell adapter | Address/carrier/fee/status presentation and portaled row actions |
| Operations queue | AdminTableFrame + conditional row/cell adapter | Workflow/payment/business transitions, per-item eligibility, progress and activity actions |
| Technical cases | AdminDataTable with controlled selection, mobile stack | Filters/counts, bulk vendor assignment, case modal and classify/start/complete commands |
| NCC technical portal | AdminDataTable + AdminFormFields in report editor | Shop proposal, item edit/price/completion controls and save/submit/report permissions |
| Acquisition cards / shared AdminCard | AdminFormSection compatibility adapter | Native form owner, validation, draft and submit handling |
| Technical assessment cards | AdminFormSection compatibility adapter | Assessment fields, business state and commands |
| Shared and Watch SectionCard | Controlled AdminFormSection | Existing async before-open and collapse state |
| Work detail/calendar fields | AdminFormFields | Work kind/category/tags and sharing/save behavior |
| Shipment editor | AdminFormFields + AdminFormActions | Recipient validation, fee/delivery/return behavior and dismissal guards |

The duplicate legacy `payment/payment/ui/PaymentTable` is now a compatibility
re-export of the canonical component, whose existing `allowComplete` default
preserves the legacy behavior. No separate implementation remains there.

Shared table responsibilities are structural: native table/colgroup/header,
selection checkbox presentation, row state, spacing, sticky cell background,
empty/loading/error/retry, expanded colspan and responsive stack/scroll. There is
no shared fetch/service layer or extra state store. Data remains paginated by
existing callers; sorting, permissions and mutation ownership remain outside UI.
No blanket memoization or virtualization was introduced without a measured need.

Existing hook-owning rows use the compound API to preserve component identity.
Simple declarative tables use stable record keys and render functions; the
functions return content rather than inventing component types during render.
Browser regression verifies both ordinary and expanded drafts survive parent
updates and row reorder (no remount). Select-page skips locked rows and retains
unrelated selected keys; callers retain their explicit clear-on-filter policy.

Operations secondary workflow actions use the existing AdminAnchoredPopover so
scrolling tables cannot clip their menu. Existing OpenTargetAction content and
transition handlers remain in the domain; Escape closes and returns focus.

Forms deliberately do not become a generic schema-driven business form builder.
The shared section/header/actions/field grid replaces layout duplication while
specialized content (NCC item/detail/cost/remove, image editor, calendar) remains
owned by its domain. Async open guards, dirty state, submit targets and permission
checks are preserved.

Run `node scripts/check-admin-table-adoption.cjs` alongside the broader boundary
and domain-layering guards. CI `Shared admin table and form contract` exercises the
actual shared UI, Payments, Shipment menus, four Operations column variants,
NCC report flows, reconciliation and technical case commands using synthetic ports.
