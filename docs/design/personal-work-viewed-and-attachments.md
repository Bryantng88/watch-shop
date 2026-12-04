# Work detail opening, mobile create and attachment indicators

The compact Ben create form uses fixed rows on mobile: title, category/date,
all-day/time range, then options/submit. Event date spans the category/date row;
continuous work has no schedule. Controls retain native labels and touch targets.
The form grows with its content instead of centering within a full-height region.

## Recipient view receipt

`PersonalTaskShare.firstViewedAt` and `PersonalChecklistShare.firstViewedAt`
record the first visible detail opening by that recipient for the current grant.
List/calendar loads, the owner opening work, and reading a notification do not
acknowledge other recipients. An entry-only recipient acknowledges only grants
on entries actually included in their authorized work detail.

The client submits only after detail is loaded and the document is visible.
The server derives the recipient from auth, rechecks current owner/share scope,
and serializes with sharing changes using the same parent row lock. The write is
idempotent and never updates task status, task updatedAt, activity/reporting,
notification read state or Google Calendar. Failure is visible with a retry.

Existing grants retain their receipt when sharing settings change. Removing and
re-adding a grant creates an unviewed grant. Existing historical grants start
without a receipt: this means no recorded opening since tracking was introduced,
not proof that the user never opened the work before this release. There is no
backfill or per-update read receipt. Only the owner receives other recipients'
timestamps. The owner sees a compact “Đã xem x/y” panel and statuses in sharing.

## Attachment indicator

List rows show a small paperclip with an accessible count/tooltip when at least
one available attached work image/document exists. Removed, pending and failed
uploads are excluded. The Work Media read helper aggregates a bounded row page
in one query, returning counts only. An entry-only recipient's count excludes
root attachments and unshared entries. Upload/remove signals refresh the visible
list page without fetching a gallery or adding per-row attachment HTTP requests.

## Deployment

Apply `20261203050000_personal_work_share_viewed` before the new application.
It adds two nullable columns; it changes no existing grant or task state.

Ben document loading was diagnosed read-only on 2026-12-03: the dedicated NAS
ingress returned 404 for `/api/admin/personal-work/files`, while its image route
reached application authentication (401). The application document route exists.
The reviewed reference is `ops/deployment/nginx-ben-work-documents.inc.conf`:
only list/upload on the collection and read/remove on one binding ID, with the
existing 11 MB request limit. Keep Host/Origin forwarding, authentication and
default deny intact. Do not open `/api/admin/` generally.

Activation is a separate production ingress change. Back up the current mounted
config, preserve its inode, validate with `nginx -t`, reload only the Ben proxy,
and verify both document collection/item unauthenticated 401 and disallowed
methods/private routes remain denied. Roll back the config if checks fail.
Application health on the admin hostname is not proof of Ben ingress readiness.

## Verification

- `check-work-mobile-create.cjs`: exact mobile rows, submit no-wrap, focus,
  error/retry and task/event/continuous payloads.
- `check-work-viewed-ui.cjs`: no list acknowledgement, owner seen/unseen panel,
  recipient detail acknowledgement, paperclip and responsive overflow.
- `check-work-viewed-db.ts`: isolated PostgreSQL grants, first-view idempotency,
  revocation/re-grant, unchanged task/activity and entry-only attachment privacy.
- Existing work list pagination and checklist mobile checks remain required.
