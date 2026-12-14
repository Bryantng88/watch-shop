# rembg cover processing

The normal `runtime` image includes local Python CPU/rembg dependencies and the
U2NET model. Production and staging use the same implementation. No separate
service, port, media store, database migration or PhotoRoom fallback is added.

## User flow (unchanged)

Watch → Cover → choose an existing media source → **Xử lý ảnh** → remove
background and adjust the preview in the same editor → **Áp dụng ảnh** →
**Xác nhận Cover**.
Processing does not select or publish the cover. Source ingest, media ownership,
alpha `cover-cutout` and Sharp `cover-edit` derivatives, cache recipes and
confirmation remain the existing flow. Model digest remains part of the recipe,
so repeated requests reuse an identical result; changing the model cannot reuse
another model's result. Failed processing never falls back to a paid provider.

## Packaging and availability

- The existing Compose app still builds `--target runtime`; it now inherits the
  `rembg-deps` layer. Builder, operational/migration targets and deploy approvals
  are unchanged. The `rembg-trial` target remains a compatibility alias.
- The model downloads once during image build using rembg's upstream checksum
  validation. The image records SHA256 in `/opt/rembg/models/u2net.sha256`.
  Missing/corrupt downloads fail the build; requests never download models.
- The runtime image sets `WATCH_REMBG_ENABLED=1`. No database hostname/name and
  no `NEXT_PUBLIC_*` build flag are needed for the normal runtime.
- Set `WATCH_REMBG_ENABLED=0` in the application's runtime environment to disable
  rembg. It takes precedence over legacy settings. Existing staging deployments
  can still use `WATCH_REMBG_TRIAL_ENABLED=1` with the previous staging DB guard.
  The old `NEXT_PUBLIC_WATCH_REMBG_TRIAL_ENABLED` flag is no longer used.
- `WATCH_REMBG_MODEL_SHA256` is an optional explicit digest override; omit it to
  use the packaged digest. Invalid overrides fail closed. The Python subprocess
  hashes the actual model against this digest before every segmentation.
- The existing authenticated Cover route exposes no-store GET capability
  metadata, protected by PRODUCT_UPDATE. It checks the enable flag, digest,
  Python executable, model and script availability. The UI only shows the action
  when that runtime is ready; rebuilding the frontend to toggle it is unnecessary.
  Capability errors leave the existing Cover/Sharp controls intact.

The subprocess receives image bytes on stdin and emits transparent PNG on
stdout. Its environment excludes app/DB/NAS credentials. CPU threads remain one,
execution is limited to 90 seconds, output to 30 MB and one segmentation at a
time per app process. Application permissions are checked again on POST.

## Release and rollback

This code does not deploy anything. Use the existing protected production release
procedure in docs/deployment/github-actions-nas-runner.md after review and exact
release authorization. Preserve all existing environment, storage and worker
settings. No new credential, database setting or public ingress is needed.

The runtime image is larger and its build needs package/model download access.
At request time it needs CPU/RAM for one model process. Record cold latency and
peak memory on representative photos before broad use; CI's 2 GiB test limit is
a test setting, not a claim about the NAS's required memory budget. Staging
acceptance remains useful for bracelets, crowns, reflective edges and halos.
Model execution success on a synthetic image does not establish watch quality.

Disabling the runtime flag stops new rembg requests and hides the button on the
next Cover mount. Existing pending previews and all media remain unchanged. An
old standard-runtime image may lack Python/model and reports rembg unavailable;
roll back through the existing deployment process, without media/DB cleanup.

## Checks

`node scripts/check-rembg-cover-trial.cjs` verifies production/staging enablement,
legacy compatibility, missing-package readiness, permission-gated no-store
capabilities, the unchanged provider default, subprocess isolation/concurrency,
derivative reuse and failure behavior using explicit mocks.

CI builds `rembg-deps`, then runs `ops/rembg/smoke.py --installed-model` as UID
1001 in a read-only, network-disabled container with one CPU and 2 GiB RAM. It
verifies the installed digest, real CPU segmentation protocol and corrupt-input
rejection. It uses no NAS image or production credentials. Real-photo quality
and actual production execution require separate acceptance.

## CPU startup and Sharp source (2026-12-14)

The isolated subprocess sets `NUMBA_DISABLE_JIT=1`; segmentation explicitly uses
`alpha_matting=False` and `post_process_mask=False`. The normal U2NET ONNX model
and mask inference are unchanged. This avoids eagerly compiling the unused
pymatting/Numba functions on every request; do not enable matting without reviewing
this contract. Python remains a bounded, single-image process, without a new service,
port, credential or persistent model process. Model checksum validation is unchanged.
The application reuses canonical source bytes returned by media preparation rather
than downloading the same source twice.

An isolated NAS test with one CPU, a read-only filesystem, no network and a
512px synthetic fixture measured 79.4s reference versus 6.7s with JIT disabled.
PNG SHA256 was identical. This measures the CPU path, not production storage,
cover rendering, or real-watch segmentation quality; those times vary by photo.

In the active Cover editor, a new rembg result replaces any prior
Sharp source with its alpha cutout. The initial 80% subject fit matches basic
composition. Repeated Sharp edits retain that cutout and absolute adjustments,
so switching white/transparent backgrounds does not reuse a flattened intermediate.
Selecting another Cover clears the editing source. Existing opaque-source canvas
behavior is preserved. This does not add persisted alpha-source recovery after a
full editor/page reload; saved covers remain editable via their rendered canvas.

Cover composition uses `sharp-adjustable-soft-v1`, expressed at 2048px export width. At the 320px preview size, soft is 3px/5px offset, 6px blur, 17.5% opacity to sit closer and slightly darker; hard is 7px/9px, 5px, 28%; floating is 14px/18px, 15px, 20%. All use RGB(30,34,36) and no contact shadow. Reprocessing an older Cover reuses its alpha cutout while rendering the new shadow recipe; existing published covers change only after normal confirmation.

## Unified Cover editor

Cover has one **Xử lý ảnh** entry point. The shared media dialog presents a large
preview and grouped background/shadow, zoom, alignment, rotation, flip and fine
position controls. Local rembg runs inside that editor through the authenticated
`/api/admin/watches/<id>/storefront-image/rembg` capability/processing route.
Sharp preview and Apply use the same renderer and alpha-shadow settings. Applying
creates a pending Cover; publication/confirmation remains a separate action.

The paid PhotoRoom Cover/Gallery integration, endpoints, provider dispatch and
API-key reads have been removed. Historical storage-key recognition is retained
only to keep already-created images editable; it does not call the retired service.

Shadow alpha is materialized before opacity scaling, avoiding Sharp pipeline
ordering applying opacity to RGB instead. Shadows are rebuilt from the transformed
cutout with bounded overlays; no new shadow is added to flattened covers. The
`sharp-adjustable-soft-v1` and Sharp renderer-v6 recipes prevent reuse of older compositions.

Rotation/layout continuity: rembg accepts the validated current Cover adjustment and
includes it in the composition recipe, while the segmentation cache stays independent
of layout. Its returned rendered Cover and subsequent Sharp preview use the same
transform. Opaque Sharp edits retain their canonical source plus absolute controls in
the current editor session; after reload the saved rendered canvas is the baseline.
Segment that canvas instead of an unrotated ancestor so an existing orientation is
preserved. Draft recovery does not invent historical adjustment/provenance metadata.

Cover shadow controls use bounded 320px-preview units: distance 0–24px, blur 1–20px, opacity 0–40%, in 0.5 increments. Preview, rembg composition and full-size export share parsing and rendering. Presets reset custom overrides; None disables the controls. Existing opaque Covers retain their existing shadow until a cutout is available.
