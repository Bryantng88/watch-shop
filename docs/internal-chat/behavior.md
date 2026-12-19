# Shared internal conversations

Work management uses a chat-first workspace: the named team group, individual avatar/name conversations and Ben in the left navigation, the larger conversation pane beside it, and work on the right. Work views are compact horizontal filters; Tạo việc reveals the existing create form. On phones, switch between chat and work without mounting a second dock. The Ben tab embeds the existing assistant with the same permissions and approval flows. The launcher and `/admin/ben` retain the shared account-scoped store. Category tags follow work titles; metadata starts with creation date. Existing work scheduling and explicit Google Calendar mutations remain available in work forms.

There is one `COMMON` room and canonical two-person `DIRECT` conversations. No group creation command exists. Active internal staff may use chat even when the AI assistant feature is disabled. Customer and vendor technical accounts cannot use these APIs. Administrator permissions never bypass direct conversation membership.

Messages, replies, references, files, notification delivery and read cursors persist on the server. Visible clients poll messages every three seconds and room counters every ten seconds; closed launchers refresh counters every twenty seconds. Same-page hosts share immediate optimistic updates, selected conversation, draft and send lock. Other tabs receive invalidation signals; other devices receive updates on their next poll. This version uses bounded polling, not WebSockets or presence indicators.

Each send has a stable UUID and payload hash. Retry after a lost response returns the original message; reusing the UUID for different content returns 409. A conversation row lock serializes sequence assignment and attachment binding. Reads only advance when a focused, visible panel has displayed the bottom of a message. Opening or fetching a room alone never marks it read. Read cursors are monotonic, and the receipt list distinguishes seen/unseen recipients without claiming current online presence.

Mentions notify selected internal participants. Direct messages notify only their recipient; common messages notify current active members, subject to per-room mute. Chat notifications use the existing durable push outbox without the work notification administrator fan-out. Inbox and push delivery recheck current account/conversation access. A notification opens `/admin/ben?chat=…&chatMessage=…` with a strict service-worker route allowlist. Push requires the existing Ben subscription and configured VAPID keys.

Business references are server-resolved and permission-checked independently for every viewer. A reference does not grant access or perform a business mutation. Unavailable references expose only a generic label. Human conversations do not automatically send their history to the AI. A newly sent `@Ben` command creates one durable invocation bound to its authenticated sender, source message and current membership period. Ben replies in that same group or direct conversation. No history is scanned for old mentions, and private Ben history is never implicitly copied. The existing Ben worker runs under the caller’s live authority. Replies store only an inert reference in chat; permitted prose is projected at read time after checking every current participant. Repository, account-profile and business-review results remain private to the caller. The exact original assistant reply is frozen, so later private follow-ups cannot appear in the group. Missing audience permission hides the prose for everyone and offers only the caller an owned private result; existing explicit business approvals remain unchanged. Search snippets, quoted server messages and notifications keep the inert summary. Shared audiences over 50 use the conservative private-result path.

Attachments accept validated JPEG/PNG/WebP or PDF/DOCX/XLSX, up to 10 MiB each and four per message. Images retain their original bytes. Files use a separate private `media/work/internal-chat/` namespace, never operational watch media bindings or the website library. Every download rechecks conversation membership; unbound draft files are visible only to their uploader. Removing a draft attachment never deletes a sent attachment. Drafts are stored per account in browser storage; message history is not cached by the service worker. Unsent abandoned uploads count toward a bounded pending-upload quota; automatic retention cleanup is deferred.

The migration only adds chat tables, indexes, constraints and foreign keys. It does not alter existing media, work, AI, notification or user data. Roll back the application independently; retain the additive tables. The identity CHECK plus unique key enforces exactly one common room and one canonical pair, with no self-DMs.

Validation commands:

- `node scripts/internal-chat/policy.cjs`
- `node scripts/internal-chat/browser.cjs` (Playwright/Chromium)
- `node --import tsx scripts/internal-chat/integration.ts` (disposable loopback database with `test` in its name)
- `npm run lint`, `npx tsc --noEmit`, `npm run build`

The PR workflow first constructs the pre-chat schema in disposable PostgreSQL, applies the exact additive SQL migration, then verifies concurrent sends, room identity, private access, mentions, notification recipients, read monotonicity, muting, attachment binding, pagination and revoked accounts. Browser acceptance mounts the production components with HTTP fixture data and checks Work/Ben sharing, drafts, private switching, lost-response retries, receipt UI and responsive layouts. Its assistant slot is a fixture; existing Ben business checks remain necessary when changing assistant behavior.

Message bubbles show conversation content without repeated sender names, timestamps or read-count footers. Own messages align right, others left. Avatars retain accessible names and hover titles. Contextual reply/details controls appear on hover or keyboard focus and remain available on touch. Message details contain the send time and current permission-checked read receipts; pending/error feedback stays visible.

## Team membership

The common group defaults to **Vintic**. Its first bootstrap after the additive group migration snapshots current active internal staff once; new accounts are not automatically added later. Active internal staff remain discoverable for direct messaging. Only a currently active ADMIN can rename the group and add/remove active staff; the managing administrator remains a member. The server checks live role membership and uses a locked, versioned update to reject stale edits. Removing someone revokes group reads, sends, files, mentions, notifications and push presentation. Admin access does not bypass membership for reading messages. Clients remove revoked room data on the next bootstrap refresh. Group settings do not create new groups or delete message history.

Apply both chat migrations before starting this version. Do not roll back to a pre-membership application after restricting the group: that older code treated common-room access as open to all staff. Preserve the additive schema and use a membership-aware release for recovery.

The history-aware membership and storage contract supersedes the earlier array-membership details above: see [history-storage.md](history-storage.md). New/re-added members default to their latest join boundary, administrators may explicitly grant full history, recipient snapshots remain stable, and draft storage uses durable cleanup/recovery verification.

## Installed mobile entry and initial loading

The installed app retains its Ben manifest identity and `/admin/` scope. The
existing `/admin/ben` entry forwards accounts with TASK_VIEW to the canonical
Personal Work chat roster, preserving validated chat/message deep links. Other
accounts retain their existing Ben entry; this does not grant Work access. The
canonical Work page also links the protected manifest with browser credentials.

Loading, bootstrap errors, retry, session expiry and a genuinely empty roster
belong in the conversation navigation itself. They must remain visible while the
mobile thread is hidden. Successful retry clears the error without requiring the
user to open a conversation. Never infer an empty dataset from a failed request.

## Local Ben preview

The browser fixture labels Ben as simulated and offers shared/private-result/requester-denied scenarios. It does not run a model or mutate business data. The additive `20261218150000_chat_ben_mentions` migration and PostgreSQL worker integration must be verified before rollout; the current local task does not authorize deployment.
