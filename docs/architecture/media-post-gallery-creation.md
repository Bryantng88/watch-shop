# Media Post Gallery creation

The thematic create command preserves Gallery originals and copies selected images
into an independent post-owned path. It does not move or rebind Watch media.

NAS stat/copy/verification finishes before opening a database transaction. The old
flow performed several NAS operations per selected Watch inside Prisma's default
5-second interactive transaction; multiple selected images could expire that
transaction. Preparation allocates a post identity and unique destination keys;
these keys are tracked before copy so failed post-copy verification can be cleaned.

After preparation, the command rechecks Gallery membership inside its bounded
transaction. The post, source/copy metadata, bindings and business event/outbox
records commit atomically. The Media domain's server-only verified-metadata
registration boundary avoids another NAS HEAD inside that transaction. Its key
and privacy guards still apply. Stale selections, storage failures or DB rollback
clean only the newly allocated post destinations, never Gallery originals.

Post-commit projection delivery remains durable through the existing outbox. A
delivery error after commit does not delete media or report creation as failed,
which would invite a duplicate retry. No new migration or lifecycle is introduced.

Server Actions return expected create failures as a serializable discriminated
result. Only allowlisted domain errors expose Vietnamese guidance; other failures
use a generic message, not raw storage keys, SDK payloads or DB errors. Permission
redirects occur before the result handler. Both form consumers check `ok` before
closing/reloading. The form retains selected Watches on failure. Shared feedback
also filters Next's production Server Components diagnostic into a local fallback.

Validation includes seven simulated slow copies beyond the former transaction
budget, stale Gallery revalidation, partial-write cleanup, DB rollback, post-commit
delivery failure and browser create-error/retry feedback. These ports exercise real
service/form code without real NAS writes; they do not establish the exact error
from a production log. No production infrastructure or data was inspected/changed.
