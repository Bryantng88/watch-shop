# Media Post collage

Only theme posts with at least two distinct live Watch links expose the automatic collage composer.
The page and endpoint share the same eligibility rule based on contentJson.theme
and MediaPostWatch, not the editable title or stale watchSnapshot. Non-theme and
single-Watch posts cannot preview, download or save a collage; the endpoint
rejects them before any storage access. The eligible Media Post image toolbar
opens the composer using the existing NAS picker.
Select 4, 6 or 9 JPEG/PNG/WebP sources: 4 uses 2 columns × 2 rows, 6 uses
3 columns × 2 rows, and 9 uses 3 columns × 3 rows. Other counts show an explicit
selection hint and cannot export. The source count selects the layout in both
preview and export; there is no separate layout state. Reorder sources and
adjust zoom and the crop position per tile. Portrait 1080×1350 and square 1080×1080 exports share fixed gutters,
light/white backgrounds and the Vintic wordmark. The wordmark is shared outlined SVG data, embedded
directly in the browser and rasterized from the same bytes by Sharp. It requires
no public URL, font file or external resource. At 1080px width,
the outer margin is 56px and the gap between tiles is 32px, leaving slightly
smaller photos and more breathing room across all layouts. Sharp auto-orients
sources before applying deterministic crops; it does not retouch watch details.

The authenticated endpoint requires the same PRODUCT_UPDATE capability as the
existing Media Post Sharp endpoint. The shared strict recipe rejects external,
work-private and traversal keys. Sources are limited to 20 MB each, 90 MB total
and 25 million decoded pixels per image; rendering is sequential per collage
with at most two active compositions per process. No remote URL fetching.

The browser preview loads originals once per selection, one at a time, applies
browser EXIF orientation, flattens transparency to white and keeps bounded 768px
JPEG object URLs. Original oriented dimensions remain in memory for the exact
shared collageCrop calculation. Source images are not reloaded on reorder,
zoom, pan, format or background edits. Removed images and dialog close release
object URLs; failed sources have an explicit retry without discarding healthy
previews. Only initial source loads can show loading, inside their own tiles.

The visible preview uses the shared pixel geometry scaled to CSS coordinates.
The existing dnd-kit stack handles mouse sorting and delayed touch sorting directly on preview tiles.
Quiet arrow buttons retain explicit keyboard sorting, with matching screen
reader instructions. Normal touch swipes can scroll.
Crop mode disables sorting and enables pointer-captured pan within the selected
image; zoom and position sliders remain available. Arrow actions remain a
keyboard-friendly fallback. No repeated thumbnail strip or server-render wait.

Sharp only runs from this UI for Download or Add to post. Download remains
read-only. The old preview endpoint mode remains compatible but is no longer
called by the interactive editor. The server still applies the same crop,
geometry, logo, source limits and eligibility checks to final output. Browser
fixtures compare image interiors against actual Sharp exports, including EXIF,
and check no server render or source reload during edits at phone/desktop sizes.

Add to post writes a content-addressed JPEG using existing postDerivative path
policy under media/posts/{postId}/objects/.../derivatives/. It registers the
result through Media Core, leaving originals and their bindings untouched.
Multiple inputs are not misrepresented as one sourceMediaObjectId. Repeated
creation reuses identical bytes/path. The result enters the editor selection;
the existing Save images action selects/binds/reorders the composite and its
individual source photos for the post. The composite leads the carousel; source
photos follow in tile order, then any other previously selected assets. Keys are
deduplicated. Selection reserves space under the existing 20-photo limit,
including new source photos, and never silently drops current assets.
Leaving without saving follows the existing unbound Media Object lifecycle;
there is no custom move/delete/cleanup policy or automatic publishing.

No schema, permission, workflow, work-attachment or Watch image-role changes.
Renderer pixel/geometry tests, isolated service ports and actual browser checks
cover crop/order, limits, read-only preview, retry/save and phone layouts.
