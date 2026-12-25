# INLINE selection in Watch quick preview

The shared Watch quick preview exposes INLINE selection directly on the identity
photo. The empty photo opens selection; an existing photo keeps zoom and offers
a corner icon for replacement. The media section has no duplicate INLINE action. A watch with gallery or cover images can still
lack an INLINE binding, so the server returns that binding explicitly together
with product ID and audience segment. A fallback image URL never proves that an
INLINE binding exists.

The picker reuses MediaBrowserDialog's INLINE profile, audience-specific source
root and the existing PRODUCT_UPDATE-protected setWatchInlineImageAction. The
canonical ingest, bindings, cover fallback, thumbnail event and revalidation
behavior are unchanged. No alternate mutation or permission policy is added.

Selection is limited to one image with an explicit save. Clicking a new image
replaces the preselected image. During save, duplicate submission and dismissal
are blocked. A failed save leaves the selection available for retry. The nested
picker owns focus and Escape, while the parent quick preview stays open.

After success, the returned canonical key updates the quick-preview image
immediately and the existing preview/router refresh mechanisms reconcile server
data. Gallery review and media processing actions remain available separately.

Validation:

- `node scripts/check-watch-quick-inline-data.cjs` checks the actual preview read
  action with database/auth ports: product vs Watch identity, audience, explicit
  INLINE binding, fallback detection and edit permission.
- `node scripts/check-watch-quick-inline.cjs` renders the real quick-preview and
  library components with local browse/save transport, covering all three
  audience roots, desktop/mobile, pending state, retry, replacement, gallery
  fallback, image refresh, permission gating and nested Escape handling.

The browser check accepts `CHROMIUM_EXECUTABLE` for its Chromium installation.
