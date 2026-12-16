# Personal work expansion and storefront finish

## Linked work

The full-work owner/editor may turn an incomplete manual checklist entry into a new work item.
The inline review takes its title and schedule from the entry and offers the creator's categories.
Existing participants inherit their corresponding access on the new work; its creator owns it.
Operational media and purchase-request entries keep their existing workflows and cannot be detached.
Attachments, previous updates and source history remain on the original entry; no media is copied or moved.

The source entry holds one unique, restricted foreign key to the child work. A parent row lock makes
retries/concurrent requests idempotent. The source checkbox and delete action are locked while linked.
Titles and schedules may diverge after creation. Child completion, including checklist finalization,
completes the source entry in the same transaction and recalculates the parent's checklist progress.
Reopening reverses that completion and reopens an already-finalized parent; that reversal propagates
up a bounded chain. Parent completion itself still requires explicit confirmation. Canceling a child
never counts as completion. A canceled parent must be reopened before linked progress may change.
Existing permissions, notifications and durable calendar-sync delivery remain authoritative.
Every linked progress update rechecks current source-edit access; revoking that access also
blocks indirect writes through the detached work.

## Discussion and detail form

Full-work participants can discuss work independently of checklist progress, including shared viewers.
Entry-only recipients cannot read or post whole-work comments; admin observers cannot post unless
they participate. Canceled work stays read-only. UserComment stores the discussion and a transactional
activity/outbox entry notifies existing participants. Actor-scoped request IDs prevent duplicate sends.
Reads use bounded cursor pagination. Rendering is plain text; old attachment/update flows are unchanged.
Groups in the detail form use headings and spacing. Keep dividers on controls and the fixed action footer,
not around each disclosure, schedule, attachment group and history block.

## Storefront

The about photo spans half of a full-width desktop section; readable copy is bounded and inset.
Mobile stacks the photo and text with the established 6% gutter. Text-only about content remains centered.
The redundant closing CTA is retired from rendering and the editor; its stored fields remain compatible.
Footer navigation/contact are compact. Official Instagram and Facebook links are supplied as defaults,
existing configured channels take precedence, and Zalo is omitted until supplied. Social links have no arrows.
The white, noninteractive policy strip states the shop-approved authentic, one-year warranty and worldwide
shipping policies. Its bronze icons follow the approved preview. No published content or live data is rewritten.

Validation includes a real isolated PostgreSQL migration and command suite, plus browser failure/retry,
responsive and public-layout checks. Deployment and production migration execution are not authorized here.
