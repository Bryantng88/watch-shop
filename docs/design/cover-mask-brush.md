# Cover mask brush

The existing Cover processing dialog offers **Giữ lại**, **Xóa**, **Di chuyển**,
preview zoom (fit–800%), brush size and per-gesture Undo. Ctrl/Cmd Z undoes a
stroke; +/− and 0 change the inspection zoom. Pointer capture handles mouse,
pen and touch; cancellation rolls back an unfinished gesture.

Brush mode edits the unrotated source image so missing pixels remain reachable.
A faint original guide can be toggled. Zoom/pan/DPR do not change normalized
stroke coordinates. Choose **Kết quả** to inspect the normal Cover composition;
layout, tone, background and shadow controls resume there. Their existing values
are preserved. Painting is immediate and local; no request is sent per pointer
movement. Source/cutout images remain decoded while switching views and are
released on source change/close. Image preparation has a 60-second client timeout
with explicit Retry. Close discards unapplied strokes.

The brush requires the exact original source retained by the current rembg
editing session and its alpha cutout. It never guesses a source after reload:
when this context is absent, choose the original and remove background again.
Historical saved Cover/provenance recovery remains unchanged.

## Pixels and ownership

The same deterministic alpha rasterizer runs in browser and server. Keep/erase
use min/max coverage with a one-pixel antialiased edge. RGB always comes from the
canonical, EXIF-oriented, at-most-2048px original. The original and automatic
cutout are never overwritten.

The PRODUCT_UPDATE-protected same-origin mask endpoint supplies private no-store
PNGs, a read-only result preview and explicit Apply. It requires exact canonical
objects in the same root lineage, an allowed cutout variant and a live binding
to the target Watch. It does not ingest inbox paths, accept external image URLs,
call rembg or publish a Cover. POST accepts JSON only and rejects cross-site
browser requests.

Apply creates deterministic draft alpha/Cover derivatives through the existing
media boundary. The exact base cutout is retained for a safe same-input retry
after an uncertain response. The corrected alpha becomes the next Sharp editing
source. Published Cover selection remains the existing separate confirmation.
Preview and Apply use the existing Sharp layout/tone/shadow renderer.

Limits: 100 strokes, 512 points per stroke, 5000 points total, normalized finite
coordinates/radius, a 512 KiB JSON body, 4,194,304 working pixels and 80 million
bounded raster-cell visits. Empty final alpha is rejected. These bounds are
resource limits, not a production latency guarantee.

## Verification

Run `node scripts/check-cover-mask.cjs` for real rasterizer/Sharp, read-only media
guard and route checks with isolated database/storage/auth ports. It checks exact
source RGB, keep/erase, incremental/replay parity, limits, empty-mask protection,
same-root/live-binding access, deterministic pending outputs and retained retry
inputs.

Run `node scripts/check-rembg-availability-ui.cjs` with Playwright/Chromium for the
actual parent/dialog/brush. It covers desktop/phone DPR2, light/dark, source
failure/timeout retry, pointer/keyboard Undo and cancellation, pan/zoom mapping,
mode-switch resource reuse, save retry, malformed acknowledgements, subsequent
Sharp source and no automatic Cover publication. Fixtures use synthetic watch
pixels and controlled backend responses. Physical device/NAS execution and real
photo quality require post-review acceptance.
