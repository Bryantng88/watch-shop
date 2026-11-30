# Watch preview duplicate-media staging hotfix

Supersedes the admin runtime in `staging-pr181-pr182-20261130.md` while retaining
both PR181 and PR182. The owner reported duplicate gallery/scheduling blocks
during staging UI review.

## Fix and evidence

PR183 gives media, fallback gallery and work sections distinct stable sibling
keys. Media and work had both used the watch ID; inserting/removing the refresh
notice let React retain an orphaned media block. The real-modal browser
regression reproduced two image sections before the fix, then verified one
image/scheduling section and one work section through repeated pending/settled
refreshes at 320/390/768/1440px, with no duplicate-key console warnings. Lint,
current-schema TypeScript and all PR183 CI checks passed.

## Current staging runtime

- Image source: `404b980fac2bf3d010b914a62af8acb5dffbd00c`.
- Runtime image: `sha256:e9bc9aad0ebbd6ade376ed702c1377b692fb45663df81542c1cbae2ea5b3b2e0`.
- Admin container: `74f649132153e1fe546c1099ec4ce232a3ea7a182d5cbcd7dd28daf0ddb0ddf5`.
- Preserved previous app: `watch-shop-preview-dup-admin-rollback`, container
  `956ef37c742acc53958e80340cfa944b34426aa6501da559bb8d786d8421e741`,
  image `sha256:5ce95f0b1de14418fde53dd2a7fd869b6518e4d487a917859b02e02cfef02897`.
- Release record/logs: `/share/CACHEDEV1_DATA/homes/user/.staging-deploy/preview-dup-404b980f-20261130`.

The first NAS build hit a filesystem mkdir error; a bounded retry of unchanged
source succeeded. The compiled runtime JavaScript was inspected for both new
key prefixes before activation. No dependency, schema or API changes were
introduced relative to the prior staging source. No migration or data restore
was performed for this hotfix.

Admin Env/HostConfig/network settings were preserved and compared internally.
Both DB endpoints remained guarded to staging. The same Codex worker was
paused with empty queues and restarted without image/config/volume changes.
Only the two existing admin proxies were validated/reloaded. Storefront and
production were unchanged. The prior immutable ops image was reused for the
unchanged authenticated read acceptance.

Health, proxy login and authenticated directory/history/Media page/assets
checks passed. The internal worker route remains denied through ingress. The
synthetic acceptance account is deactivated after the check. Browser UI
regression is automated with synthetic ports; the live check is HTTP/API, not
a claim of clicking real Media approvals. Reload the staging page before
reviewing the corrected client bundle.

Rollback uses the retained previous app above and the same worker/proxy
sequence in the staging runbook; recheck live IDs and queues first. There is no
schema rollback to perform.
