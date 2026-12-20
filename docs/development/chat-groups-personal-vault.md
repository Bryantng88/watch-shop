# Groups and personal storage

Group management is an Admin-controlled per-user capability (`chatGroupManage`).
An active staff user with that capability can create groups and manage only groups
whose immutable `createdByUserId` is their own. Admin can manage all groups,
including the legacy Vintic group, without automatically acquiring message/file
access. Group membership and history floors remain independent of management.
Only Admin can grant FULL history. Removing the capability prevents further group
creation/management; it does not remove ordinary membership.

`personalStorageQuotaBytes` is Admin-controlled and defaults to zero (upload is
disabled until allocated). It is a logical quota for the private original files,
including incomplete reservations, not a NAS-wide physical-storage quota.
Reservations lock the user row, and quota changes update that same row. Lowering
quota never deletes or hides existing files. **No retention timer deletes personal
files.** The first UI supports upload, camera, download and resuming incomplete
uploads; manual deletion/organization is not included in this change.

Private originals use the existing MediaObject/MediaOperation and MediaStorage
pipeline under `media/work/personal-vault/<user>/<uuid>`. The existing private Work
namespace excludes public signing/browsing/website copying. Every file read
requires the active owner, including Admin (no implicit private-file access).
Chat sharing creates an independent conversation-authorized copy. Removing a
chat draft or leaving a group cannot delete an owner's private original.

## Ben tool: vault.transfer.prepare

- Intent: current explicit request to place attached images in a named Media
  source pool. Questions, negation, quoted commands and hypothetical examples
  must remain conversation, without a proposal.
- Input: strict JSON `sourceMessageId`, 1–4 `attachmentIds`, destination
  INLINE/EDIT/COVER, segment MEN/WOMEN/UNISEX. Missing segment/destination is asked
  in chat. No raw path or model URL is accepted.
- Trusted binding: active fenced assistant lease plus current user message ID;
  the originating internal-chat invocation, exact membership period and only
  that requester's uploaded attachments determine the usable private files.
- Current permissions: active internal staff plus MEDIA_VIEW and PRODUCT_UPDATE,
  or Admin. Worker credentials never supply these permissions.
- Side effects: preparing stores a review only. The originating requester sees
  one compact confirmation in the same room. Approval binds an immutable review
  key, so an old button cannot approve a changed target. Other members cannot
  approve it.
- Execution: durable APPROVED record consumed by the existing Ben worker. Each
  source copy uses a stable MediaOperation key; recovery/retry continues the same
  operation. Original remains private. Destination is an internal Media source
  pool, never website publication or assignment to a particular watch.
- States: PREPARED, APPROVED, SUCCEEDED, FAILED. FAILED means not fully completed;
  a multi-image transfer may have partially succeeded. Explicit retry reuses the
  same destination/keys and never adds duplicate copies. Permission and exact
  group membership are checked again before execution and completion.
- Browser: no automatic navigation. Only the originating requester's review polls
  its status, bounded to 30 reads; reload reads durable state and never approves.

Policy tests use isolated ports; browser tests use labelled sample data. The
PostgreSQL integration suite is guarded to disposable loopback test databases.
Real-model semantic acceptance still requires a configured staging worker: test
explicit upload, missing segment, cancellation, negation, quoted instruction,
capability question, stale source and revoked permission before approval.
