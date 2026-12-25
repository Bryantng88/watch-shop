# Personal work entry

The route previously awaited the authorized work index and the first row page
before returning any chat/navigation UI. A slow work query therefore left the
entire Management of Work route at the global loading screen.

After the same login/TASK_VIEW checks, the normal route now returns the existing
shared frame and streams Work into its right-hand pane through Suspense. Chat can
initialize while index/row reads are still pending. The common frame is extracted
without changing its markup, header, split panes or mobile navigation. The work
client renders only its body when embedded, avoiding a second chat layout. Compact
`view=list` keeps its existing standalone layout.

Only Work shows the shared loading skeleton. An index failure stays in that pane
with retry; a first-row failure retains the authorized index and the existing list
retry flow. Successful first rows remain server-seeded, avoiding an extra initial
list request. No user data or permission result is cached across requests/users.

Default visits and list pagination also skip merged-work redirect graph lookup.
That graph is only consumed by the UI when opening a linked item. Item/work deep
links still request the original lookup. Other callers retain the default behavior;
owner/share filtering and context-user validation are unchanged.

## Validation

- `node scripts/check-personal-work-entry.cjs` executes actual page and service
  modules. A real React HTML stream is observed while index/rows are deliberately
  unresolved: the authorized frame is present before either completes. It also
  checks isolated work failures, seeded rows, compact/deep-link behavior, no nested
  frame, TASK_VIEW/login gates, and removal of the graph read with unchanged ACL.
- Changed-file ESLint, domain layering and personal-work boundary checks.
- Work list query and row presentation tests.
- Full TypeScript/build validation is limited by existing snapshot/dependency
  issues. No full production build or live latency improvement is claimed.

Staging access from this environment returns CONNECT tunnel 503, so no reliable
before/after NAS timing can be measured. The streaming/read-budget tests establish
which work is removed from entry's critical path; authentication and network RTT
still affect the time before the authorized frame can appear.
