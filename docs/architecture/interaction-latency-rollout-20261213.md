# Interaction latency rollout — 2026-12-13

## Work packages implemented together

| Package | Implementation | Verification |
| --- | --- | --- |
| Shared delivery default | No implicit synchronous drain; explicit worker/CLI policy; scheduler failure preserves committed outcome | Policy behavior tests and AST gate |
| Recovery | Authenticated existing notification cycle schedules bounded consumers/projection/Calendar recovery; system maintenance remains available | Existing auth unchanged; CI source/build checks |
| Work read | Detail mode omits discarded user list/connection/manage-default/Codex context; existing permission-filtered serializer retained | Type/build checks; staging comparative read profile required |
| Work receipt | HTTP batches by work + read/mark mode, max30, focused visibility retained; read no parent lock, mark keeps lock/recheck | Batch/failure tests, live-access tests |
| Work save | Diff fields/targets/tags/category subtype/shares; remove automatic duplicate route refresh; admin notification expansion once | Diff/no-op tests; existing authorization guards retained |
| Calendar | Atomic coalescing outbox + revision/lease/timeout/retry/dead accounting; QUEUED acknowledgement | Unit tests; CI isolated PostgreSQL rollback/concurrency/lease/migration tests |
| Other exceptions | Watch duplicate actions pass after(); Consignment and gallery Media Post stop manually awaiting captured consumer callbacks | Type/build + existing domain checks |
| Legacy transaction producers | Order post/cancel/verify, Assistant and Sales Intake use managed runner; directly recorded event handles are tracked; request adapters forward schedulers where available | Existing after-commit gate passes without adding legacy exceptions; Order compatibility waits only required projection barriers |
| Existing worker callers | Media content, standalone expense, internal purchase request, work merge/followup and inline repair explicitly declare worker policy | AST gate inventories all direct managed calls |
| Architecture | Contracts28/35 updated; shared contract36 and CI gate added | Architecture checks; bounded enforcement documented |

## Existing compliant references preserved

Acquisition create/edit/post adapters, Service Request actions and vendor Technical
update routes already forward after(). Watch workbench, cover/inline form actions
and ad-hoc Task commands already forward schedulers. Their business behavior and
access policy are not changed to conform to Personal Work; Personal Work adopts
the shared request behavior instead.

The audit found another class of synchronous drain: a service captures the deferred
callback and then awaits it manually. Consignment and gallery Media Post did this;
using the managed wrapper alone had not prevented blocking. They are migrated in
this change. Consignment's bounded source projection rebuild remains its explicit
list-consistency step, and its pending warning reflects projection failure rather
than unrelated notification completion. Gallery copy verification is still required
for the requested creation and is not silently acknowledged before file verification.

The existing after-commit gate initially also flagged three unchanged main files:
Order posting, Assistant and Sales Intake. They are migrated rather than added to
an exemption list. Retry/isolation behavior and command bodies remain; direct
recorded event handles are tracked by the managed boundary. Assistant's optional
work-event callback no longer falls back to awaiting consumers. Explicit Ben
Calendar approval/integration behavior remains a separate provider interaction.

## Measurement baseline and honest limits

Read-only production profile before changes, representative CV-58: 2 checklist
entries,5 activities,0 shares, no linked Calendar. Detail 2.6–2.9s /34 SELECTs;
summary+list ~4.25–4.53s sequential service reads. Single receipt read ~666ms,
3-update batch ~654ms (diagnostic omitted parent lock and performed no view writes).
Diagnostic pool was2, app pool5; these are not browser click/save timings.
SELECT1 through Prisma/pooler ~137–150ms versus PostgreSQL execution ~0.02–0.03ms.
This implicates round-trip amplification, not proof that every screen is equally
slow or that database execution/provider infrastructure alone caused the incident.

Post-change performance must be measured on staging with realistic visible rows,
sharing, Google linked/unlinked tasks and a browser trace. No new production timing,
production write, provider sync, migration, merge or deployment is implied by the
code/unit test results. Do not claim a speedup percentage before that measurement.

## Rollout acceptance

1. CI: guards, unit tests, PostgreSQL outbox suite, type check and production build.
2. Staging: additive migration; verify notification worker tick and recovery after
   deliberately skipping a request callback. Test provider failure and task edits
   while a delivery is running. Check backlog/dead counters and retry schedule.
3. Browser: open/save/add/toggle with history visible; verify <=30 batching,
   no receipt Server Action queue, correct sharing/redaction and one route refresh.
   Compare warm/cold latency and query counts under the same network/pool/fixture.
4. Review/merge, then separately authorize an exact production release commit.
   Apply migration before app. Rolling back app does not drop the outbox table.

## Continuing audit, not a blanket completion claim

The gate rejects explicit inline application policy and bare managed calls; it does
not prove every legacy emitter, custom callback collector, poller or provider wait
is safe. Existing architecture28 legacy exceptions remain listed for migration.
PersonalCodexPanel still refreshes the route while a Codex job is active; other
AI/queue panels also poll. They need scoped status endpoints only when measured
and deliberately migrated. This change does not redesign their execution protocols.
Initial Work summary/list projection design remains a separate measurement target;
removing unused detail context does not imply the entire list refresh is now cheap.
