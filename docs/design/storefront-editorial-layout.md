# Storefront editorial layout

The homepage and watch detail share the existing Vintic identity: white paper,
charcoal headings/buttons, neutral grey copy and rules, and a small oxblood
interaction accent (`#702d32`). Keep the existing Arial body/headings and serif
wordmark. The ivory, green/navy and copper palette of the exploratory prototype
is not the storefront palette. Header, footer, contact configuration, policies,
locale/currency handling and request flow remain the existing public components.

## Home

Use a spacious asymmetric opening: a large, balanced headline beside a prominent
photo, with an inset link to the first watch in the actual featured selection.
The link uses its public image/title/slug; it does not imply stock or a discounted
price. A three-part discovery strip follows the opening. On mobile, stack
readable copy, photo and the same watch link. Keep the opening bounded rather
than using a viewport-filling background. Both configured light and charcoal
variants remain supported. Preserve desktop/mobile image selection, focal points,
zoom and the live editor preview. No draft or publication is written by the
layout change.

The featured selection follows the opening in the default section order, with
a stronger heading, catalog navigation, product grid and an advice link. The
collection links enter the existing catalog; they are not client-side inventory
filters. Keep the
editor's section enabled/order settings, explicitly selected products/order,
eligible product lookup, per-watch image framing, crop and hover behavior.
About and journal use large photo/copy spreads. Collections become a compact
numbered index beside an introduction, with optional thumbnails instead of a
second large product grid. These blocks keep published CMS content and photo
fallbacks. The retired legacy closing block remains hidden; the shared footer
owns the actual contact information. Missing photos do not create public
placeholder sections.
The About photo and copy share the page's responsive content gutters rather
than the previous edge-to-edge photo. The shared website surface check verifies
both sides of those gutters and keeps the contact/policy and mobile overflow
assertions.

## Watch detail

The route owns public lookup, canonical redirect, metadata, analytics, currency
rate, server cart and related-watch loading. `ProductDetailView` only composes
the existing safe `PublicWatchDetail` DTO and request control. It does not fetch
private Watch/Media data, infer availability or introduce a new source of truth.

Use a separate heading and gallery: on desktop a vertical thumbnail rail sits
beside the large approved photo, with a large title and summary to the right.
On mobile introduce the watch title before the gallery, with a horizontal
thumbnail rail, then the visible price/contact, provided key specifications,
request/contact actions and confirmation note.
Split a multi-paragraph published summary between intro and story without
duplicating it. A single paragraph stays in the story. An optional story photo
comes from the same approved gallery; do not assume that a photo is on-wrist or
invent another view. Missing story, condition and specifications are not filled
with fabricated claims or measurements. The condition section offers questions
to confirm when no published condition exists.

Give story, condition, specifications and practical questions distinct numbered
chapters with larger headings, contrasting whitespace and fine rules. The
condition chapter separates the actual published condition from questions about
service, replaced components and applicable terms; generic guidance never claims
a completed inspection, warranty or water resistance. Specifications use clear
label/value rows. End with a non-transactional link to the configured contact.
Keep the existing related-watch recommendations and shared request controls
below the chapters. All
approved gallery images remain accessible, including beyond the previous first
six. The native-dialog photo viewer provides 100–200% zoom, scroll/pan, previous
and next, keyboard Escape, focus restoration, horizontal/vertical arrow-key
selection and Home/End navigation.

On narrow layouts, show a bottom price/request bar with safe-area and footer
spacing. It uses the same `AddToRequestButton`/cart provider as the main action.
`CONTACT` renders contact in both price locations even if a caller supplies an
amount label. HOLD/SOLD remain non-orderable; add-to-request is not reservation
or payment. No availability, price eligibility or server cart mutation policy
is changed.

## Review and verification

`scripts/check-storefront-editorial.cjs` renders real Home/Product/Header/Footer/
Cart components with isolated synthetic data and API ports. It supersedes
`check-fullscreen-hero.cjs` because bounded editorial composition is the
requirement; the existing real-editor framing, featured-image and draft/preview/publish
checks remain. Cover both hero themes, 320–1920px, long titles, all gallery
images, desktop thumbnail rails, mobile heading order, CMS section visibility,
zoom/keyboard/focus, missing fields, CONTACT, HOLD/SOLD, both locales,
one cart POST and synchronization across responsive actions. UI unit tests use
the same automatic JSX transform as Next via `tests/storefront/tsconfig.json`.

The private preview command is `node scripts/preview-storefront-editorial.cjs`
on `0.0.0.0:4076`. Optional `--photos-root` selects local illustrative preview
assets; those images/data never enter production content or the application
bundle. The visible preview banner identifies sample data. Preview APIs record
local sample interactions only. This server is a review fixture, not a staging
or production application, checkout or inventory integration.
