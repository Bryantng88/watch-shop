# Android notification badge

The Android status-bar identity is independent of conversation avatars, launcher
and colored domain icons. public/ben-sw.js always uses the fixed URL
/ben/notification-badge-v1.png as showNotification badge, including generic/chat
push. Payload image URLs cannot override it. The full icon keeps the PWA logo.

Asset: 96x96 PNG, white-only visible pixels, alpha transparency, no backdrop and
transparent padding. Editable source: public/ben/notification-badge-v1.svg.
Rasterize using the existing sharp dependency without flattening. Version the URL
for future changes. tests/pwa/ben-service-worker.test.mjs verifies dimensions,
alpha padding, monochrome pixels and generic/detailed notification options.
The catalogue previews the shipped PNG on contrasting backgrounds; this is a
simulation, not Android acceptance evidence.

Reference: https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/showNotification#badge

## Real Android acceptance: pending

No connected Android device was available in this session. Browser emulation and
unit tests cannot establish physical status-bar rendering.

1. On an authorized staging/release deployment, check the PNG URL on the Ben host
   returns image/png, not login HTML or default deny. If its asset allowlist is
   exact, use ops/deployment/nginx-ben-android-badge.inc.conf. Preserve other rules.
2. Update the Ben PWA/service worker on a real phone. Record model, Android and
   browser versions, release and date. Keep notification permissions enabled.
3. Send a synthetic test through the existing Ben notification settings while Ben
   is backgrounded; also verify a chat push with authorized test accounts.
4. Check beside the time, collapsed/expanded shade and lock screen in light/dark
   modes: recognizable silhouette, transparent edges, no white square. Android
   and the OEM choose the final tint and placement.
5. Tap it to verify the existing destination. Check launcher icons and conversation
   avatars remain unchanged. Save screenshots without private chat content.
6. Record pass/fail per surface and attach evidence before marking this complete.

No production change was made during development.
