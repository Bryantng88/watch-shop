# Admin navigation profiles

Simple and Dark are navigation preferences, not business-content themes. Both use ADMIN_UI_FOUNDATION.navigationProfiles as the palette source.

- Simple: white navigation, violet active text/icons/underline (#7c3aed), pale violet selected surface (#f5f3ff).
- Dark: dark navigation (#11191f), ice-blue active text/icons/underline (#93c5fd), muted blue selected surface (#1e3044).
- The top-level underline overlays the header divider. Sidebar route links, in-place filters, counts, icons, native compact selections, hover and keyboard focus follow the same selected profile.
- AdminNavigationProfileProvider reads the existing user-scoped local preference once for workspace consumers. The personal appearance picker continues to use the existing hook, storage key, same-tab event and cross-tab storage synchronization. Blocked localStorage retains the session fallback. Switching profile never changes the selected route/filter or permissions.
- Shared split workspaces theme only their navigation pane; forms, tables and business status colors retain their existing semantics. Nested parent entries with child navigation keep their transparent surface.

Verify by changing Simple/Dark on the personal appearance screen, navigating between products, operations, directory, reports and work, and checking native selections on narrow screens. Reload and a second browser tab should retain/synchronize the preference for the same user; another user retains their own preference.
