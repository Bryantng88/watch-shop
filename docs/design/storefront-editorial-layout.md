# Storefront editorial layout

The homepage and watch detail share the existing Vintic identity: white paper,
charcoal headings/buttons, neutral grey copy and rules, and a small oxblood
interaction accent (`#702d32`). Keep the existing Arial body/headings and serif
wordmark. The ivory, green/navy and copper palette of the exploratory prototype
is not the storefront palette. Header, footer, contact configuration, policies,
locale/currency handling and request flow remain the existing public components.

## Home

Use a compact split hero: readable configured copy and actions beside the photo
on desktop, then stacked copy/photo on mobile. This intentionally replaces the
previous viewport-filling immersive hero contract. Keep both configured light
and charcoal variants. Preserve desktop/mobile image selection, focal points,
zoom and the live editor preview. No draft or publication is written by the
layout change.

The featured selection follows the hero in the default section order and gains
links to the configured style collections and contact. These links enter the
existing catalog; they are not pretend client-side inventory filters. Keep the
editor's section enabled/order settings, explicitly selected products/order,
eligible product lookup, per-watch image framing, crop and hover behavior.
About, collections and stories keep their published CMS content and photo
fallbacks. Missing photos do not create public placeholder sections.
The About photo and copy share the page's responsive content gutters rather
than the previous edge-to-edge photo. The shared website surface check verifies
both sides of those gutters and keeps the contact/policy and mobile overflow
assertions.

## Watch detail

The route owns public lookup, canonical redirect, metadata, analytics, currency
rate, server cart and related-watch loading. `ProductDetailView` only composes
the existing safe `PublicWatchDetail` DTO and request control. It does not fetch
private Watch/Media data, infer availability or introduce a new source of truth.

Present approved photos first, then the watch title, visible price or contact,
provided key specifications, request/contact actions and confirmation note.
Split a multi-paragraph published summary between intro and story without
duplicating it. A single paragraph stays in the story. An optional story photo
comes from the same approved gallery; do not assume that a photo is on-wrist or
invent another view. Missing story, condition and specifications are not filled
with fabricated claims or measurements. The condition section offers questions
to confirm when no published condition exists.

Group detailed specifications and practical pre-purchase questions below. Reuse
the current related-watch recommendations and shared request controls. All
approved gallery images remain accessible, including beyond the previous first
six. The native-dialog photo viewer provides 100–200% zoom, scroll/pan, previous
and next, keyboard Escape, focus restoration, and arrow-key thumbnail selection.

On narrow layouts, show a bottom price/request bar with safe-area and footer
spacing. It uses the same `AddToRequestButton`/cart provider as the main action.
`CONTACT` renders contact in both price locations even if a caller supplies an
amount label. HOLD/SOLD remain non-orderable; add-to-request is not reservation
or payment. No availability, price eligibility or server cart mutation policy
is changed.

## Review and verification

`scripts/check-storefront-editorial.cjs` renders real Home/Product/Header/Footer/
Cart components with isolated synthetic data and API ports. It supersedes
`check-fullscreen-hero.cjs` because compact composition is the new requirement;
the existing real-editor framing, featured-image and draft/preview/publish
checks remain. Cover both hero themes, 320–1920px, long titles, all gallery
images, zoom/keyboard/focus, missing fields, CONTACT, HOLD/SOLD, both locales,
one cart POST and synchronization across responsive actions. UI unit tests use
the same automatic JSX transform as Next via `tests/storefront/tsconfig.json`.

The private preview command is `node scripts/preview-storefront-editorial.cjs`
on `0.0.0.0:4076`. Optional `--photos-root` selects local illustrative preview
assets; those images/data never enter production content or the application
bundle. The visible preview banner identifies sample data. Preview APIs record
local sample interactions only. This server is a review fixture, not a staging
or production application, checkout or inventory integration.
