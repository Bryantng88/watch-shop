# Ben push reliability review

## Report and finding

The reported iOS symptom is the notification control switching off without an
explicit user action; manually enabling it restores delivery. No device-side
revocation log was available, so this review does not claim a confirmed cause
for a particular phone.

The shipped worker did contain two silent-delivery paths: an acknowledged visible
chat returned before `showNotification`, and a repeated grouping key also returned
early. These violate the subscription's `userVisibleOnly` promise. WebKit states
that push handlers must display a notification and that silent deliveries can
cause subscription revocation: [Meet Web Push](https://webkit.org/blog/12945/meet-web-push/)
and [Meet Declarative Web Push](https://webkit.org/blog/16535/).
This provides a concrete mechanism consistent with the reported iOS behavior.

## Correction

Every received push now reaches `showNotification`, including foreground chat
and duplicate delivery. Those cases quietly refresh the same notification tag
with `silent: true` and `renotify: false`; duplicates keep the same grouping count.
Other notification text, grouping, Android badge and internal route validation
remain in the existing worker. Nothing is cached or persisted beyond the
existing displayed notification.

Settings refresh on visible resume, focus, reconnect and controller changes.
A temporary HTTP failure stays an unknown/error state; it never unsubscribes or
asserts that the device is off. Browser permission denial is shown separately.
An existing device subscription missing from the current account is labelled
"Cần kết nối lại" rather than a generic off state. Repair requires an explicit
click and reuses an existing device subscription. It does not request permission
again when already granted. In-flight status checks cannot overwrite an explicit
enable/disable operation.

## Other existing causes retained intentionally

- Signing out removes the current device endpoint from the signed-out account.
  Revoking the current device session does the same. This prevents notifications
  for an account that no longer owns the authenticated session.
- Push-provider 404/410 responses remove expired endpoints. Deletion remains
  guarded by user and subscription version to preserve a newer registration.
- OS/browser permission changes, clearing site storage, or reinstalling the PWA
  can leave no usable browser subscription. The UI rechecks these states; it does
  not silently re-enable notifications or bypass a denied permission.
- A missing server push configuration and an offline/status failure have their
  own states. Neither is presented as a successful disable operation.

No auth policy, subscription ownership, server removal rule, schema, push keys,
notification recipient policy or delivery retries are changed by this fix.

## Verification and device acceptance

Node worker tests and the mobile-chat push fixture cover visible notification
delivery, quiet foreground/replay refresh, grouping counts and guarded links.
The actual React settings component is tested in Chromium with synthetic Push
APIs for permission denial, server/device mismatch, network loss and recovery,
explicit repair, lost device registration, enable/test/disable and no automatic
permission prompts or registration writes. These tests do not emulate iOS's
real notification service or OS permission revocation.

After an authorized release, reopen the installed Ben app on an actual iPhone
so its network-only service worker updates. A device already revoked may require
one explicit enable/reconnect action. With a consenting pilot user, verify normal
background delivery, foreground chat, grouping/repeated delivery and app resume;
then confirm the control remains enabled. Also verify explicit disable, sign-out
and OS permission denial are respected. Do not send a real test push without the
recipient's consent.
