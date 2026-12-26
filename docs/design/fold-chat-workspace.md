# Fold and tablet chat workspace

The chat/work workspace responds to its available content width. At 1000 CSS
pixels or wider it retains the desktop roster, conversation and Work panes.
Conversation content keeps at least 360 pixels and Work at least 400 pixels,
with a preferred Work width of 420 pixels. The shared split-resize primitive
clamps effective widths to the remaining space without overwriting saved widths
unless the user explicitly resizes.

Above the existing 760-pixel phone breakpoint and below 1000 pixels of available
workspace width, show the roster and one primary content pane. Selecting a
conversation reveals chat; its Work icon reveals Work in the same content area.
The explicit `section=work` entry opens Work. Hide resize handles in this compact
layout. The existing phone navigation, profile and header breakpoint remain
unchanged.

Keep both content panes mounted so conversation selection, unsent drafts, Work
view and filter state survive resizing and folding. A focused conversation
remains selected when the workspace narrows, and a focused Work surface remains
visible. The compact Work action moves keyboard focus to the revealed toolbar.
Hidden compact chat receives `active=false` through the existing chat-panel
contract so it does not mark hidden messages read or advertise active typing.

Run `node scripts/internal-chat/fold-layout.cjs` with Playwright/Chromium available.
It exercises the real workspace, shared resize/profile/chrome and Work header
components at 344–1440 CSS pixels, including touch at unfolded 853 pixels with
1.5 device scale, three Simple palettes and Midnight. Chat panel/store, framework
routing and business actions use isolated test ports; this is layout/state
regression coverage, not chat-transport acceptance. Screenshots use synthetic
data. Validate on physical Fold hardware after an authorized deployment.


The chat workspace has contiguous pane seams, so both shared resize hooks use
`gap: 0`. Other split layouts retain the foundation gap by default. This avoids
unnecessarily clamping the default roster at narrow desktop widths and shifting
it when Work is toggled. Remember actual content focus before a breakpoint can
hide and blur the editor; preserve that pane when the observer runs afterward.
