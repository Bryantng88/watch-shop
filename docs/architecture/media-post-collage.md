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
light/white backgrounds and the existing Vintic brand mark. At 1080px width,
the outer margin is 56px and the gap between tiles is 32px, leaving slightly
smaller photos and more breathing room across all layouts. Sharp auto-orients
sources before applying deterministic crops; it does not retouch watch details.

The authenticated endpoint requires the same PRODUCT_UPDATE capability as the
existing Media Post Sharp endpoint. The shared strict recipe rejects external,
work-private and traversal keys. Sources are limited to 20 MB each, 90 MB total
and 25 million decoded pixels per image; rendering is sequential per collage
with at most two active compositions per process. No remote URL fetching.

Preview and download only read source files. Preview is a 540px downsample of
the export, uses private/no-store and creates no NAS files or DB records. A
superseded preview request is aborted and its browser object URL released.

Add to post writes a content-addressed JPEG using existing postDerivative path
policy under media/posts/{postId}/objects/.../derivatives/. It registers the
result through Media Core, leaving originals and their bindings untouched.
Multiple inputs are not misrepresented as one sourceMediaObjectId. Repeated
creation reuses identical bytes/path. The result enters the editor selection;
the existing Save images action alone selects/binds/reorders it for the post.
Leaving without saving follows the existing unbound Media Object lifecycle;
there is no custom move/delete/cleanup policy or automatic publishing.

No schema, permission, workflow, work-attachment or Watch image-role changes.
Renderer pixel/geometry tests, isolated service ports and actual browser checks
cover crop/order, limits, read-only preview, retry/save and phone layouts.
