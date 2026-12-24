# Admin section navigation read budget

The default Operation entry is the technical flow. Its actual list/board is loaded
through its authorized paginated API, yet the page also awaited workspace summary
projection validation/repair and queue aggregation. That work was not used by the
initial technical list.

The page now disables workspace summaries only for that technical entry. The
existing dashboard reader uses one bounded source read of sharing notes instead
of hydrating summaries/queue counts, preserving space/core-flow sharing metadata,
cycle identity and configuration. Other flow entry flags and all page/API
permission checks are unchanged. No cross-user data caching is introduced.

Top navigation resolves section index redirects using the same permission-filtered
catalogs as their server destinations. Products/Trading behavior is retained;
Directory, Reports and System also point directly to their first permitted page.
The section identity is retained separately so the System attention dot and labels
continue to refer to System after its destination becomes `/admin/system/health`.

Validation:

- `node scripts/check-operation-entry-performance.cjs` executes the real dashboard
  and page code with observable ports. It verifies that technical entry drops the
  summary/queue read paths, keeps a bounded note-only read and sharing metadata,
  preserves TASK_VIEW denial, retains other flow flags and uses permission-filtered
  direct destinations. It asserts query behavior, not synthetic timing targets.
- `node scripts/system-health/browser.cjs` verifies actual top-navigation/System
  components at390/1440 in Simple/Dark, including the System dot/counter after the
  destination change.
- Changed-file ESLint and domain-layering checks are required.

Production latency is not measured by these fixtures. Direct staging access in
the task environment failed with HTTP CONNECT503 and a reported VPN enrollment
failure. The reported2–3seconds is the user's observation; no before/after
production time is claimed. Full application checks depend on the complete
checkout/dependencies and their existing unrelated errors.
