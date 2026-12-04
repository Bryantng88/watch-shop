# rembg cover trial (staging only)

This opt-in image runs one local Python CPU subprocess per segmentation. It is
not a new network service, storage backend, automatic job or PhotoRoom fallback.
The existing authenticated Cover endpoint accepts `provider: "rembg"`; existing
requests continue to call PhotoRoom unchanged. Only PRODUCT_UPDATE can call it.
The server also requires the existing staging DB host/name and an explicit flag.

The subprocess receives a resized image on stdin and emits transparent PNG on
stdout. It has no media mounts, NAS key, DB URL or app credentials in its env.
Only its model directory, model digest and one-thread CPU settings are passed.
The model is installed at build time. Missing/mismatched models fail closed;
there are no runtime downloads. The web process limits execution to one active
segmentation per instance, 90 seconds and 30 MB output. Use a staging container
memory limit appropriate for the model and observe peak RSS during acceptance.

## Build and enable

Follow docs/deployment/staging-deployment-runbook.md; verify the live staging
configuration first. Preserve existing app/worker environment, volumes, ingress
and rollback. No schema migration, new public port or worker change is needed.

1. Add NEXT_PUBLIC_WATCH_REMBG_TRIAL_ENABLED=1 to the staging **build** env only.
2. Build the existing Dockerfile with `--target rembg-trial`, the existing build
   secret, and a unique staging tag/revision label. The existing runtime and ops
   targets are unchanged. Python requirements are isolated under /opt/rembg.
   The image downloads the U2NET model once during build; rembg verifies its
   upstream download checksum. Record the model's SHA256 from the built image:

   ```sh
   docker run --rm --entrypoint sha256sum <candidate-image> /opt/rembg/models/u2net.onnx
   ```

3. On the replacement **staging** app set WATCH_REMBG_TRIAL_ENABLED=1 and
   WATCH_REMBG_MODEL_SHA256 to that exact digest. Keep DATABASE_URL unchanged;
   the guard accepts only host watch-shop-staging-db and database
   watch_shop_storefront_staging. Start using the controlled staging runbook.
4. Keep the standard runtime image for rollback. Disabling the server flag stops
   rembg calls immediately; rebuilding without the public flag hides the button.
   No source/derivative cleanup is required to roll back.

## Acceptance: 3–5 representative staging images

Choose a steel bracelet, a leather strap, a dark dial/light background, and a
reflective watch on a cluttered background. Use staging media only. Open Watch
→ Cover → select source → “Xóa phông rembg · Thử nghiệm”. Inspect the pending
preview before confirming anything. Use the existing Sharp adjustment editor to
review placement/scale; confirm Cover only for the intended test watches.

Check bracelet gaps, lugs/crown, glass edge, reflections, strap outline and a
white-background halo. Compare the same source against the existing cover. Record
cold request time, peak container memory, source/model hash and visual decision.
Both source and output stay linked through existing media derivatives; the alpha
cutout uses cover-cutout and the Sharp result uses cover-edit. The original
remains available. The recipe includes model digest and max input dimension,
so changing models cannot silently reuse another model's output. Repeating an
unchanged request should reuse derivatives without launching Python.

Verify disabled/production guard, unauthorized call, corrupt source, no model,
concurrent request and processing failure all leave the selected storefront
cover unchanged. There is no automatic PhotoRoom fallback or charge.

## Current validation limit

The implementation can be checked with mocked subprocess/media tests without a
model. Actual segmentation quality and NAS CPU/memory are not established until
this image is built and representative photos are accepted on staging. A cold
Python/model startup per click is intentional for this small trial; do not add a
persistent model worker or general media automation before measuring it.
