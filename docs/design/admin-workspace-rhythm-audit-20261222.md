# Workspace spacing audit — 2026-12-22

This applies the existing UI contract, especially its one-owner spacing rule;
it does not introduce a new visual scale. Scope is page/workspace boundaries,
primary headers, first controls and the Work pane's disclosures. Record editors,
financial behavior, permissions and query semantics retain their own owners.

## Findings and corrections

| Boundary | Finding | Owner/correction |
| --- | --- | --- |
| Main shell → standalone page | The desktop shell width reduction and page padding could both contribute 24px. | Main uses full available frame width; the page owns its 24px inset. Topbar framing and intentional max widths remain separate. |
| Main shell → split workspace | Operations had used a legacy wrapper; nested title depth bypassed the shared header recipe. | The previous PR275 wrapper/primary-header fix remains; validate the actual Space wrapper and SpaceFilterBar, not a generic management section. |
| Split workspace gutters | Navigation and content have different roles, not arbitrary per-page offsets. | Shared rhythm variables retain sidebar16/content20, flush structural dividers and header64. Nested record workspaces do not inherit page-wide sizing. |
| Business-list header → search | 16px shell spacing plus 12px flat-filter padding produced 28px. | BusinessListShell owns 16px once; its flat filter slot removes the second top padding. Applies to its actual Acquisition, Order and Watch consumers. |
| Directory header → search | A 48px minimum toolbar centered 40px controls, adding 4px above them. | Plain management toolbars use the foundation control height; the parent still owns the 16px block gap. |
| Operations header → controls | The actual wrapper used mt-3 (12px), unlike the 16px contract. | Unified Operations uses 16px; non-unified legacy hosts retain their own layout. |
| Work primary header | Icon/title/stats/tools/views stacked into multiple rows with no shared header boundary. | A 64px desktop header with a bottom line, inline identity, active-view metadata and one Create action. Keep the approved mobile blue header. |
| Work filter surface | All views and category-management controls were permanently expanded. | Counted view menu, one scope/category filter disclosure and a separate merge action. Quick counts and category management remain accessible inside the filter. |
| Work floating filters | Independent 272px width, 4px anchor gap and z-index80 diverged from foundation. | Existing floating owner now uses foundation width288, gap8, viewport gutter16 and contextual layers; mobile keeps the shared panel. |
| Sidebar filter icons | A previous follow-up applied module identities to nested status filters. | Compact status/direction/period filters remain text/count only; top-level module identities remain colored. |

## Verification boundaries

- `check-workspace-spacing.cjs` mounts the actual AcquisitionListClient,
  OrderListClient and ContactDirectory, with isolated synthetic server data.
  Closed record editors are fixture ports, not replacement list/header markup.
  Measures shell joins, 64px primary headers, 16px header/search spacing,
  sidebar16/content20, standalone single24 and overflow at 320/390/768/1024/1440
  in both themes.
- `check-admin-workspace-seams.cjs` covers route, directory, all four Operations
  groups, the actual WebsiteMediaLibrary and the content-manager canvas family.
  Operations uses the real SpaceViewPage wrapper and SpaceFilterBar; checks
  keyboard resize/collapse/reopen and nested detail isolation.
- `check-workspace-work-chrome.cjs` mounts actual PersonalWorkClient and checks
  compact header/line, menu selection, filter persistence, Escape, mobile panel,
  both themes and viewport containment.
- Existing Work pagination, responsive, creation and mobile-business suites
  verify drafts, schedule/context disclosures, scroll ownership, filter races,
  list depth and original action payloads after changing presentation.
- Route-identity coverage checks the complete shared module registry. That is
  shared-header coverage, not authenticated end-to-end execution of every route.

Static consumer review covers the shared page/route/section owners and their
direct callers below. Browser fixtures use synthetic records; production account
flows and a physical-phone acceptance pass are not claimed by this audit.

The new `Admin workspace spacing contract` pull-request workflow runs the
spacing, Work chrome, workspace seams and module-identity checks. Existing Work
and mobile regressions passed locally after their view-selection interactions
were updated for the menu. The responsive runner now loads global CSS by default
instead of depending silently on an external CSS file. Source boundary audit
passed across 648 TSX files; scoped lint has no errors (four existing unused-name
warnings in Operations), and TypeScript passed. Full repository lint and an
authenticated visual sweep of every production URL are not claimed.

## Direct consumer inventory

- `src/domains/activity/ui/GlobalActivityPage.tsx`
- `src/domains/contacts/client/ContactDirectory.tsx`
- `src/domains/acquisition/client/AcquisitionListClient.tsx`
- `src/domains/report/ReportWorkspace.tsx`
- `src/domains/coordination/ui/OperationCoordinationWorkspace.tsx`
- `src/domains/order/client/OrderListClient.tsx`
- `src/domains/notification/ui/NotificationPolicyConsole.tsx`
- `src/domains/storefront/media/WebsiteMediaLibrary.tsx`
- `src/domains/notification/ui/NotificationCenter.tsx`
- `src/domains/storefront/content/StorefrontManager.tsx`
- `src/app/(admin)/admin/watches/page.tsx`
- `src/domains/trading/client/TradingWorkspace.tsx`
- `src/domains/watch/client/WatchListClient.tsx`
- `src/app/(admin)/admin/users/_client/RolePermissionManager.tsx`
- `src/domains/service/ui/vendor-portal/VendorTechnicalAccountPanel.tsx`
- `src/app/(admin)/admin/users/_client/ListUser.tsx`
- `src/domains/shared/ui/icons/SystemIconLibrary.tsx`
- `src/domains/system/client/SystemWorkspace.tsx`
- `src/domains/shared/ui/business-list/BusinessListShell.tsx`
- `src/domains/shared/ui/business-list/BusinessListPageHeader.tsx`
- `src/app/(admin)/admin/straps/page.tsx`
- `src/domains/shared/ui/admin-design-contract/AdminDetail.tsx`
- `src/domains/shared/ui/admin-design-contract/AdminManagement.tsx`
- `src/domains/shared/ui/admin-design-contract/AdminRouteWorkspace.tsx`
- `src/domains/shared/ui/admin-design-contract/AdminWorkspaceHeading.tsx`

Additional workspace owners reviewed: PersonalWorkWorkspace, WorkChatLayout, MobileBusinessWorkspace, DirectoryWorkspace, AdminWorkspaceFrame, AdminSplitWorkspace, SpaceViewShell and SpaceFilterBar.
