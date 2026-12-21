# User email and Ben access

The user record stores a real contact/login email (Gmail, Google Workspace or
another valid email). This release does not add Google OAuth, verify Google
ownership, reuse Calendar tokens or automatically link accounts. Account IDs,
passwords, roles, chat history, work and vault ownership stay on the existing user.

## Updating existing users

In **System → Users**, update each existing user with the email supplied by that
person. Placeholder addresses appear as **Chưa cập nhật email thật**. No address
is guessed, bulk-replaced, copied from chat or inferred from Calendar. Until an
actual email is entered, the old login remains stored; unrelated quota/role edits
can omit that email. After changing it, log in with the new email and the current
password, or the existing username. Email login ignores casing; ambiguous legacy
case duplicates fail closed. New staff users require a real email. Existing
vendor-specific account flows retain their own policy.

## Ben's access tool

An active ADMIN can use `users.search` to resolve an existing internal user.
`benAccess.prepare` accepts only `GRANT_BEN_ACCESS`, the current message ID and a
uniquely resolved user ID. It reads the current user email and the configured
Cloudflare application/template, then prepares a 15-minute review. It never
grants access during lookup. In the owner's vault, the review appears inline;
shared conversations keep all administration details and approval tokens private.

Each review targets one account. When several accounts are named, Ben asks which
account to prepare first rather than combining IDs or replacing a pending review.
Malformed proposals and unmet preparation requirements return bounded lookup
feedback so Ben can clarify in chat; they do not authorize a write.

The owner's vault displays the authorized answer for the original source turn,
including failures, directly in the chat. It never offers a private-result link
back to the legacy assistant panel. Later private turns cannot replace an older
answer, and current admin/business/record permissions are checked at read time.
Shared-room replies retain their separate audience checks and private handoff.

One explicit review approval queues durable work in the owned conversation JSON.
An index limits polling to pending deliveries. Next `after` starts delivery
without delaying the chat response; the existing authenticated Ben worker poll
also schedules recovery. Leased claims, immutable request IDs, write-time checks
and at most three attempts reconcile lost responses. A matching existing grant
is reused. Changed/mismatching grants are never overwritten. The conversation
retains the approver, target email, timestamps, request ID, status and policy ID.

The adapter creates one **application-exclusive Allow policy** for the configured
Ben app, copying Require/Exclude, MFA, approval, isolation, justification and
session constraints from its configured template. It does not alter another
policy, app, DNS, tunnel, internal role or login password. It rechecks the current
actor, target and processing lease immediately before the external write. A
changed configuration/email or lost authority requires a new review. A successful
result is shown only after reading back the matching policy.

This is access through Cloudflare only. Users must still authenticate to the
application with their existing password and hold the relevant internal rights.
Changing a user email does not silently revoke or rewrite an existing Cloudflare
policy. A mismatching managed grant must be inspected by an operator first.

## Operator setup (disabled by default)

Set these only in the **application server's protected runtime configuration**:

```text
BEN_ACCESS_ENABLED=1
BEN_ACCESS_ACCOUNT_ID=<Cloudflare account ID>
BEN_ACCESS_APPLICATION_ID=<existing self-hosted Ben application ID>
BEN_ACCESS_TEMPLATE_POLICY_ID=<existing application-exclusive Allow policy ID>
BEN_ACCESS_API_TOKEN=<protected secret, never pasted in chat or committed>
```

Use an account-scoped token with Access Apps/Policies write permission; no DNS,
Tunnel or global API key is needed. The server independently pins the hostname
to `ben.vinticwatches.vn`. Inspect the template's required protections before
enabling provisioning. No automatic setup or production permission change is
performed by the tests or by deploying unconfigured code.

The application-exclusive policy API is currently documented but deprecated by
Cloudflare in favor of reusable policies. This implementation intentionally does
not modify a reusable policy or rewrite an application's policy bindings, which
could affect other applications. Replacing that API requires a separately
reviewed provisioning adapter.

Official references: [Cloudflare application-exclusive policies](https://developers.cloudflare.com/api/zero-trust/access/applications/policies/methods/create/)
and [Google identity/account linking](https://developers.google.com/identity/openid-connect/openid-connect).

## Verification

- User service/repository tests exercise normalized real email creation/update,
  unchanged legacy quota edits, duplicate rejection and stable identity/rights.
- Cloudflare adapter tests use an in-memory HTTP port: no real grants or secrets.
- PostgreSQL acceptance is restricted to loopback `personal_codex_test`, with
  Cloudflare mocked; it exercises actual prepare/approve/delivery and vault scope.
- Real browser fixtures cover mobile/desktop user forms and compact access
  review, pending/result/error and immutable request isolation.
- The additive migration creates only the pending-delivery index; it neither
  changes existing user emails nor deletes data.
