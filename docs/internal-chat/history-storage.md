# Conversation history, membership and storage

The conversation is an ordered durable log. Membership periods, read receipts and object lifecycle are separate records. Human chat does not enter Ben context automatically.

## Membership and history

- COMMON access comes from an active InternalChatMembership row, never the legacy memberIds array. That array is a compatibility projection only. DIRECT access retains the canonical fixed pair.
- Existing members keep their earlier full-history access during migration. A migration timestamp is explicitly labelled as an upgrade observation, not a historical join date.
- New and re-added members default to FROM_JOIN. The visible boundary is the group's latest committed sequence while its row is locked. Earlier messages, files, quotes, search results, previews and notification bodies are excluded.
- An ADMIN may explicitly choose FULL. Changing a policy closes the previous period and opens a new one, preserving who changed it and when. Returning from FULL to FROM_JOIN starts at the save boundary.
- Removing a member closes the active period and immediately blocks subsequent server reads/writes. Clients clear room caches/drafts when membership revision changes. Previously downloaded material cannot be remotely erased.
- Settings have their own version. Concurrent administrator edits conflict without treating new messages as settings edits.
- Each new message snapshots its recipients; readAt advances on those rows only after visible reading. Adding/removing people does not rewrite an old recipient list. Legacy messages with no snapshot are labelled unknown rather than inferred from today's roster.
- Group changes record actor, subject, action, timestamp and policy in an append-only application audit table. The browser receives the latest 50 events; all events remain in PostgreSQL.

## Retention and quotas

Sent messages and sent files are retained. There is no automatic deletion of sent business correspondence. Database and object retention must not be changed through a generic media cleanup.

Unsent ready files expire after 7 days; unfinished uploads after 24 hours, excluding an active upload lease. Each uploader has a 64 MiB pending-byte budget across rooms, including queued deletions. Draft text is account-scoped, retained locally for 7 days and bounded to 30 rooms. The browser keeps at most 150 messages per loaded room and a bounded room window; older messages remain available on the server.

Draft removal first queues a durable tombstone. Object deletion is retried with backoff; metadata is removed only after storage deletion succeeds. A room lock serializes expiry with message binding. The cleaner checks the exact private chat namespace and never deletes a sent file. Failures remain visible in queued counts. Object listing or unrelated NAS media is never a deletion authority.

## Maintenance activation

No scheduler or live deletion is activated by this PR. Run the first pass in dry-run mode:

    node --import tsx scripts/internal-chat/storage-maintenance.ts

After reviewing the target and counts, the existing operator/scheduler may run bounded batches with --apply. It requires INTERNAL_CHAT_MAINTENANCE_ENABLED=1 and INTERNAL_CHAT_MAINTENANCE_DATABASE equal to the current DATABASE_URL database name. Supply configuration privately; never place a database URL in command arguments. Run approximately every five minutes; each pass queues at most 100 expired drafts and processes at most 20 object deletions. Preserve the durable queue on restart. An empty pass is harmless.

Treat this scheduler as a database-writing producer during primary transfer: stop it before the transfer fence and resume only with the reviewed active configuration. Keep database/controller deployment permissions unchanged.

## Backup and restore acceptance

The existing database backup includes membership periods, audits, recipients and tombstones. It does not include NAS/S3 object bytes. Protect media/work/internal-chat/ with a separate private off-NAS object backup and retain its recovery points alongside the database dump inventory.

1. Produce and verify the existing consistent encrypted database backup through the established controller.
2. Restore it to an isolated disposable database with jobs, notifications and maintenance disabled.
3. Export the sent-file manifest from that restored database using verify-storage.ts --manifest followed by a new private JSONL output path. The file contains only keys, sizes and checksums, not file contents or credentials. Do not publish it.
4. Copy the corresponding immutable sent objects from the selected object backup into an isolated recovery bucket. Sent objects are never changed by the chat editor/cleaner; copying newer live data is not a substitute for validating the selected recovery point.
5. Point the isolated verifier at that database and bucket and run verify-storage.ts --checksums. Require zero missing objects and zero size/hash mismatches. Test member removal/re-addition, direct privacy and reading an attachment through the authenticated application.
6. Record both backup identifiers and the verification report. A database restore alone must not be reported as complete conversation recovery. Loss/corruption is reported; verification never repairs or deletes a file automatically.

The unit suite simulates missing/corrupt/restored objects. CI exercises real PostgreSQL migrations, history ACLs and draft cleanup against an in-memory object port. A real off-NAS full recovery drill remains a deployment acceptance task and has not been executed by local preview.

## Rollback

After restricting history, do not run a pre-membership/pre-history application: those releases cannot enforce these boundaries. Recover using a history-aware image and retain all additive tables and sent media. Do not rewind the database or delete user correspondence as an application rollback.
