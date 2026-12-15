# Admin appearance profiles

Simple and Dark apply to the full admin workspace, including navigation, lists, forms, dialogs and portals. The existing per-user local preference remains unchanged.

- Simple keeps the light canvas and violet navigation selection.
- Dark uses a charcoal blue page, a slightly lighter canvas and raised input/section surfaces. Navigation uses pale blue selection and bright blue text.
- `ADMIN_UI_FOUNDATION.colors` resolves semantic CSS tokens with light fallbacks. `ADMIN_DARK_COLORS` defines the matching dark roles. Components must use these roles rather than hardcoded neutral colors.
- `AdminNavigationProfileProvider` applies the appearance boundary to the document while the admin shell is mounted, including body portals and native dialogs. It restores prior attributes and variables on unmount so storefront pages do not inherit admin Dark.
- `AdminAppearance.css` adapts existing neutral/status Tailwind utilities and native form fields. Primary actions keep blue/white; status colors retain their meaning with readable dark pairs.
- Product images, videos and editing canvases are never inverted or filtered. Explicit media surfaces may retain white where it represents actual output.
- Keep current sizing, navigation, callbacks, data, permission checks and keyboard behavior. Theme changes do not save business data.

Verify Simple/Dark live switching, reload, user isolation, storage synchronization, controls and dialogs. Check products, operations, directory, reports and work at desktop and phone widths before release.
