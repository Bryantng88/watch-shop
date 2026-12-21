# Chat readers and foreground activity

The latest outgoing message uses tiny recipient avatars, up to three followed by
+N, rather than an unexplained group read count. The quiet indicator opens the
existing receipt panel, which lists every send-time recipient and actual read
at timestamp. Unread recipients never appear as reader avatars. Private notes
retain their saved state without pretending that another person read them.
Recipient snapshots, membership guards and authorization are unchanged.

Previously, read acknowledgements updated recipient readAt while the profile's
lastActiveAt depended on a separate /api/admin/presence request. A working chat
therefore could confirm a read while its activity header remained empty.

Successful sends and read acknowledgements now update lastActiveAt inside their
own transaction. The shell foreground heartbeat also uses the already existing
/api/admin/internal-chat path with a strict owner-bound presence command. The
legacy presence route stays available for older clients. No client identity or
clock is accepted. The existing live staff check and one-write-per-minute server
throttle remain in force. Presence never acknowledges a message.

The client checks every 30 seconds only while visible and focused. Background
polling, hidden tabs and unfocused windows do not maintain activity. A heartbeat
failure permits retry after 10 seconds. 'Đang hoạt động' means a confirmed
observation less than 90 seconds ago, not a permanent online claim; it expires
into a relative last-activity label. The exact observed time remains on hover.
The header may also use this same person's confirmed read timestamp or human
message timestamp if the profile field has not yet refreshed. Another sender,
Ben, pending drafts and failed messages never supply this fallback.

Validation covers avatar aggregation/identity/details/read time, sender scoping,
foreground/background lifecycle and retries, and the owner-only presence input.
Existing PostgreSQL chat integration checks confirmed send/read writes. Existing
message/read tests cover stale status, request failures and no inheritance of an
older message's receipt state. No migration, historical timestamp backfill,
production operation or external message is performed by this change.
