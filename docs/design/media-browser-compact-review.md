# Compact media library picker

On narrow screens (up to 767px) and short screens (up to 600px high), dialog presentation fills the available dynamic viewport. The fixed header, compact count/selection line, folder actions and confirmation footer surround one scrolling image grid. Landscape viewports at least 640px wide place counts and folder actions in the same row. Grid minimum height becomes zero so it can shrink inside short screens instead of forcing a second page scrollbar. Body scrolling is locked while the dialog is open and restored on close.

Repeated profile/subtitle, instructions and long folder paths move to a collapsed Information disclosure in compact mode. Context watch title, selected count, loaded count, navigation/reload/close and confirmation stay accessible. Thumbnails show filenames instead of repeating their full folder prefix. Shared AdminButton semantics remain in use. The bounded image-grid scroll is an intentional media-picker exception to natural mobile document scrolling, keeping selection and confirmation reachable.

No NAS endpoints, signing, pagination cursor, selection ordering/limits, disabled-image rules or recycle operations change. The test serves only synthetic files and thumbnails; no real media/data is modified.

Responsive regression checks exercise 320×568 and 390×844 portrait, 844×390 and 1024×540 landscape, and 1440×900 desktop. Assertions cover usable grid height, horizontal/vertical bounds, disabled images, selection cap/order, confirmation payload, information disclosure, infinite pagination, scroll isolation and restored scrolling on close. The shared responsive workflow runs this check.
