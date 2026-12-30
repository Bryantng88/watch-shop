# Admin UI language contract — v2

Work list rows use the category's existing shared line icon (level 3), 24px in
its established category identity color, as their sole leading identity on desktop and phones.
Use SystemIdentityIcon iconLevel={3}; no colored disc, avatar or new glyph set.
This shared level lightens the category color in Midnight for legibility and
uses CanvasText in forced-colors mode. Other line icons keep their muted default.
Do not repeat a creator avatar or overlay a second
category badge there. Keep the title about the work; responsible person is quiet
metadata (assignee name, falling back to creator). Creator/sharing avatars remain
in contextual details and share panels. Preserve accessible creator identity and
context triggers. Work detail footer groups quiet cancel/close and primary Save
together at the trailing edge, aligned centrally; avoid isolated icons at opposite
ends. Expanded lifecycle forms may take the full available width.

Compact Work rows keep title first and responsible person plus schedule in the
secondary band at 11/16px. Tighten that band toward the title with a 20px visual
height, retaining row separation and the 44px touch target for schedule actions.
Checklist progress is one trailing bar + completed/total group;
the percentage remains in its accessible progress value and descriptive title.
Code, actual creation timestamp, update details, attachment count and sharing
remain available from the category/context trigger instead of extra list columns
or repeated metadata icons. Preserve schedule controls, meaningful lifecycle or
event state, unread/overdue signals, permissions and 44px touch targets. Do not
remove the underlying metadata or change sorting when simplifying presentation.

Active Work items with priority URGENT show the shared 16px AdminUrgentIcon
after the title: an orange-gold SVG lightning bolt with a restrained static glow,
no background, circle or animation, and an accessible “Gấp” parent label. Its small
gold artwork is an intentional priority accent; outline/glow use semantic attention
tokens and forced-colors retains a readable plain silhouette. It replaces the
ordinary open marker instead of adding another signal. HIGH is not URGENT;
completed/cancelled items and announcements do not show this active priority mark.
An overdue urgent item retains that information in the marker title and schedule.
Work list overdue markers use the shared AdminOverdueIcon at 16px to match the
urgent marker; other callers keep their existing size unless explicitly migrated.

### Icon levels

Use these three explicit levels consistently; numeric levels describe use and
chrome, not the older identity artwork variants (`line`, `soft`, `color`).

| Level | Appearance | Use |
| --- | --- | --- |
| 1 | Neutral line icon with a quiet circular surface | Workspace/list toolbar actions |
| 2 | Neutral line icon, transparent at rest, no circle or permanent border | Form/detail/section actions and overflow menus |
| 3 | Category-colored line icon, transparent at rest, no circle or permanent border | Classification identities in Work and Notification rows |

`AdminButton` quiet + iconOnly accepts `iconLevel={1}`, `iconLevel={2}` or `iconLevel={3}`. A level-3
interactive identity pairs that button with `SystemIdentityIcon iconLevel={3}`;
passive identities use only the latter. Level 3 always renders the existing line
glyph in its shared foundation identity color, regardless of an artwork variant.
Midnight lightens its stroke for legibility; forced-colors uses CanvasText.
Other line icons keep their neutral default.

Work uses 24px category glyphs; Notification rows use 20px group glyphs and the
same category/color mapping. Real notification photos stay visible; missing or
failed photos fall back to the level-3 group icon. Notification header/conversation
identities keep their existing module artwork. Read/unread marks, action icons,
priority and lifecycle signals retain their own semantics rather than acquiring
category colors. The icon catalogue registers these rows as `classified-row`.

Interactive levels retain shared hover/pressed/disabled/focus feedback, accessible
names, title/tooltip and 32px desktop / at least 44px touch targets. A passive
level-3 glyph is not a button and does not gain a hit area. `AdminRowActionMenu`
uses levels 1 or 2 for its action trigger. Ordinary primary Save/Complete buttons
retain their meaning and appearance. Legacy `shape` remains compatible; an
explicit icon level takes precedence. Public storefront buttons retain their UI.

### Floating UI component map

Existing section 14 and [mobile-panel-contract.md](mobile-panel-contract.md)
remain the floating UI contract; “popup” is only a general term.

| Surface | Shared implementation | Purpose |
| --- | --- | --- |
| Tooltip | AdminTooltip, or native title for a short label | Read-only hover/focus explanation; no form actions |
| Popover | AdminAnchoredPopover | Small interactive content anchored to a trigger |
| Action menu | AdminRowActionMenu | Short icon + label commands, keyboard navigation, Escape and focus return |
| Modal / bottom sheet | AdminPanel via AdminContentDialog / AdminFormDialog | Modal content, focus containment, backdrop and busy/draft dismissal policy |
| Work responsive panel | PersonalWorkFloatingPanel delegates mobile to AdminPanel | Anchored desktop content becomes a short sheet on phones |

Use the existing semantic tokens, viewport collision rules and layer hierarchy.
Form-local floating triggers use level 2. Their contents do not inherit circular
button styling. Do not add another overlay recipe to a domain. Older local
implementations are migration work, not proof that every popup already conforms.

Work detail on phones (up to 760px) uses a compact scrolling header, inline title
category and shared status Badge. Source-work links live under additional details;
history starts collapsed and expands into the page's main scroll rather than a
second scroll area. Save appears only for editable changed drafts; lifecycle actions
use the shared overflow menu. Desktop keeps its header/footer layout and expanded
history. Checklist rows put sharing, detach and delete into one shared
AdminRowActionMenu with icons and short labels; retain permissions, share editor,
confirmation and mutation feedback.

Native field focus correction: the Simple interaction bridge must not force an
extra rectangular outline on text inputs, textareas or selects. Their native or
component focus treatment owns the indicator; checkbox/radio/action keyboard
outlines remain. Existing underline controls keep their bottom-only shape, even
inside a legacy form, and emphasize that line on focus using the shared focus
color. Boxed fields retain their border/ring recipe. Composed search/chat controls
continue to delegate focus to their outer surface. This corrects focus ownership;
it does not migrate all forms to underline inputs or remove intentional borders.
The legacy form reset must also preserve bottom-only controls declared with
`border-b` (without a full `border`) and transparent editors. A transparent,
borderless input inside a bordered/ringed control delegates focus to that outer
surface; keep its dimensions, padding and business callbacks. Mobile business
search forms likewise own the focus indicator instead of their inner input.
Standalone outline-none fields retain a visible focus border.

Composed chat editors use `data-admin-composed-editor` with the shared
`AdminChatSurface.composerEditor` variant. Their outer composer owns the surface,
border and focus feedback; legacy standalone form textarea rules must not add a
second border, focus shadow or110px minimum height. Ordinary form fields retain
their current styling. Reply context is a compact, at-most-two-line quote with
readable sender/body text and an accessible cancel control, above the input on
desktop and mobile. Preserve reply identity, draft, send and keyboard behavior.
The draft reply preview has no accent stripe. On mobile, shared row press feedback
uses a subtle neutral background only: no blue left stripe, inset selection line
or outlined flash card. Preserve keyboard focus indication and existing selection
semantics. Chat rows never paint their old bounds over the newly opened thread.

Sent chat replies show a muted reply label and a readable, at-most-two-line neutral
excerpt above the answer bubble, capped at 280px and the available message width.
Textless originals show authorized business type/title or image/file names instead
of a generic placeholder. Include a small 32px lazy thumbnail when available; the
excerpt text remains readable if the image fails. Build previews only from the
original message's currently authorized references and ready, nondeleted files.
Keep the existing same-conversation and visible-history boundaries.
Multiple business references in a sent message stack vertically within the bubble.
Watch search results pair their title/code with a 40px Inline thumbnail, using the
existing authorized product display-image fallback and an icon for missing or
failed images. Keep the bounded search and existing keyboard/selection behavior.
The excerpt has no accent stripe or nested bordered card; it never stretches the
colored answer bubble. Incoming avatars align with the answer, not the excerpt.
Use this same presentation for workspace, dock, phone, both appearance themes and
both own-bubble styles. Image replies retain their unframed image silhouette.
Keep full quote text available on hover, the existing reply snapshot/send payload,
and the separate composer cancellation/draft behavior unchanged.
Opening or reopening a normal chat follows the latest message, including cached
threads and content that grows after images or asynchronous cards load. Keep
following while the user stays at the end; deliberate upward scrolling by wheel,
touch, keyboard or scrollbar pauses following. Explicit history/search jumps keep
their selected anchor until the user returns to the latest messages.

Direct-chat recent activity has a small static success-green dot and soft halo
beside the existing activity label. It uses the same90-second observed-activity
policy as the label; never show it for inactive accounts, unknown/older activity,
groups or personal storage. Keep the text label and timestamp tooltip; do not
substitute an online connectivity claim or a blinking animation.
Notification feed items use one flat 56px row within the existing 760px column.
Use the shared level-3 colored line icon at20px in a32px identity slot, retaining real
32px photos. The update message is the primary14/20 text, followed by a muted
object title in the same ellipsized line; full text remains in the DOM and tooltip.
Read messages use normal body weight; unread messages use semibold text and the
existing blue read-action dot. Both use the canvas, without persistent gray/blue
blocks, borders or shadows. Hover/focus retain the shared focus surface and ring.
Keep the existing stretched destination link, fixed trailing12/16 time,44px touch
read controls, centered day labels and accessible high-priority marker. The time
tooltip retains group/actor/full timestamp; unavailable reasons stay in the line.
Unread rows use semibold for the entire text line, including object title and time;
read rows use regular, quieter text. Viewport visibility or dwell never marks a
notice read. Only a positioned, visible full-content tooltip (mouse hover or
keyboard focus), opening its destination, or an explicit read control does so.
Hover intent only delays showing the tooltip, never writes before it is visible.
Use shared AdminTooltip with a scrollable full-text body; preserve hover into the
preview and Escape dismissal. Failed writes keep the unread styling and offer
explicit retry. Touch opens details without synthetic hover. In the Unread filter,
keep a previewed row present until its preview closes, then remove the now-read row.
Keep owner/active-tab/history guards. Do not parse titles to invent categories or
merge events. Notification delivery and authorization are unchanged.

Parent Work scheduling uses two date fields (start/end). Only a same-day range
shows start time and duration in hours; leaving time empty preserves an all-day
schedule. New explicit multi-day selections use the existing all-day/date-count
encoding. Existing timed or start-only schedules remain unchanged until edited.
Validate the inclusive date range (maximum365 days), positive duration and
same-day end time before submission. New/unspecified reminders default to60 minutes;
retain existing explicit reminder/off choices. Checklist-derived schedules keep
following their children and the dedicated event flow keeps its own behavior.
Task status/owner, sharing and read receipts share one compact wrapping header row.
Task update history uses the shared `AdminGroupedPanel` rows/disclosure variant:
one controlBorder frame with surface radius, a canvas header, readable 14px section
title, quiet count and softSurface body. Activities are flat rows separated by
semantic dividers, without nested cards or per-entry backgrounds. Actor/time stays
readable in muted metadata. Preserve native disclosure keyboard behavior and keep
activity children mounted while collapsed so receipt handling retains its state.
Desktop retains the keyboard-scrollable region up to half the viewport height
(capped at 24rem). Mobile starts collapsed and expands into the dialog's main
scroll. Keep the footer reachable and activity permissions/read receipts intact.
Stacked business headers mark their content with `data-heading-body` so the shared
mobile header variant keeps code/title above that metadata row.
Completion/finalization uses the shared blue primary action. Expected unresolved
purchase-request source-state failures cross the action as a bounded typed result;
the existing transactional guard remains authoritative. Unknown failures retain
outcome-unknown recovery text and must not trigger automatic mutation replay.

Mobile daily-work refinement: Work filter fields (status, scope and category) share
one compact three-column row with 44px controls and accessible labels. Counts stay
in list summaries/desktop controls. Work row identity, responsible metadata and
progress follow the compact Work and level-3 rules above. Creator/sharing photos,
creation time and supplementary metadata belong to their existing context panels.
Interactive controls retain their 44px touch targets.
The `color` artwork variant keeps its compact 88% foreground inside its colored
circle for module/conversation identities and catalogue samples. Level-3 Work and
Notification classification glyphs use their separate colored-line recipe;
action icons, mobile tab glyphs and Android monochrome badges retain their own
placement rules.
Work and Technical use the shared `MobileQuickCreate` 48px icon-only `+` action
above bottom navigation, with descriptive accessible names and existing permission
checks. Technical intake reuses the same service-owned command flow in `AdminPanel`.
The mobile Messages header `…` has no painted circular background; desktop keeps
its existing circle. Preserve focus indication and the menu's behavior.
PR283 scope: only system identity artwork sizing applies globally. All other
visual refinements are limited to widths up to 760px. The existing desktop
technical-intake dialog and coordination workspace remain unchanged; the new
MobileTechnicalIntake is reachable only from the mobile quick-create action and
closes on a transition to desktop width. Desktop creator identities, sharing icons and work controls
retain their original presentation.

Chi tiết đối chiếu NCC theo chứng từ và từng lần thanh toán theo recipe
[vendor-reconciliation-detail.md](vendor-reconciliation-detail.md): giữ tổng thu/chi ở cấp
chứng từ, giá từng chiếc lấy từ dòng giao dịch và trạng thái receipt thực; dùng chung
table, dialog, thumbnail, badge và footer, không tạo công nợ giả cho từng watch.

Trạng thái: chuẩn đích cho UI admin mới và các phần được hiện đại hóa.
Cập nhật: 2026-11-19. Phạm vi: toàn bộ admin, gồm danh sách, báo cáo,
trang chi tiết, form, modal, popover và drawer. Không áp dụng hình thức admin
cho storefront. Contract này không thay đổi quyền, dữ liệu hoặc nghiệp vụ.

## 1. Cách sử dụng và nguồn chuẩn

Watch storefront controls: the Cover section uses a compact transparent visibility
row, without a surrounding card. Enabling requires the saved Thông tin/profile
completion receipt plus existing storefront eligibility, and one shared confirmation
dialog before mutation. The price visibility switch belongs beside Giá bán in the
Thông tin section, saves independently and never publishes the product. Publication
preserves the saved price preference rather than overwriting it from a stale tab.


Workspace chrome correction (2026-12-23): each area has one circular `…` command
menu containing both creation and management commands, retaining the caller's
permission conditions. Do not render an adjacent standalone `+` for the same area.
The chat roster and Work pane own separate command/control contexts. On desktop, Work view, scope/type filters and merge tools stay visible below its header. On mobile Work, use Search and Filter in the header, matching the other business tabs; quick creation has a separate bottom action above navigation. Desktop retains its command menu. The roster/chat
and chat/Work separators support independent pointer/keyboard resizing and saved
widths; mobile renders a single pane without resize controls. On mobile business
headers, retain the blue surface and plain title, without the decorative desktop
module tile. Descriptive headings center their complete title/subtitle stack;
subtitles participate in layout instead of overflowing an absolute text slot.
Relocating a query into a header must remove its empty old wrapper, preserving
exactly the shared 16px header-to-content gap rather than two accumulated gaps.

The `…` action popup is an action menu, not a tooltip. Workspace menus and row
menus share `AdminOperationList.actionMenu` and its foundation tokens:4px surface
padding,8px corners,288px preferred width bounded by16px viewport gutters,
12px/16px labels and32px rows (44px for coarse pointers). Existing primary
commands become neutral left-aligned menu rows with the same subtle hover/focus
surface, never a primary button/card nested inside the popup. Keep callbacks,
disabled states, permissions, native links and focus restoration unchanged.
List content inherits the outer workspace gutter once; the external Technical
list must not add another12/16px horizontal inset inside that content pane.

Hai mẫu tham chiếu về tinh thần và thứ bậc thông tin:

- **Công việc** `/admin/personal-work`: thao tác nhanh, hàng phẳng, metadata
  gọn, lịch và danh sách phối hợp, sửa chi tiết mà không mất ngữ cảnh.
- **Trung tâm điều hành** `/admin`: tổng quan có thể hành động, cảnh báo gọn,
  nội dung làm việc trên nền trắng, biểu đồ trọng tâm trên nền xanh nhạt.

Không sao chép nguyên mọi class từ hai trang: chúng vẫn có phần legacy.
Các giá trị chuẩn hóa dưới đây là quyết định thiết kế để xử lý những chỗ lệch.

| Nguồn | Trách nhiệm |
| --- | --- |
| Tài liệu này | Concept, ý nghĩa, thứ tự nội dung, recipe, hành vi và tiêu chí nghiệm thu |
| [`ADMIN_UI_FOUNDATION`](../../src/domains/shared/ui/admin-design-contract/admin-ui.foundation.ts) | Một nguồn giá trị số, font stack, màu semantic, khoảng cách, kích thước và lớp nổi |
| [`admin-ui.tokens.ts`](../../src/domains/shared/ui/admin-design-contract/admin-ui.tokens.ts) | Adapter class `ADMIN_UI`, `ADMIN_DOMAIN_TONE`, selector `ADMIN_VIEW_TABS` |
| [`AdminPage.tsx`](../../src/domains/shared/ui/admin-design-contract/AdminPage.tsx) | `AdminPageCanvas`, `AdminPageHeader`, `AdminFlatToolbar` |
| [`AdminViewTabs.tsx`](../../src/domains/shared/ui/admin-design-contract/AdminViewTabs.tsx) | View switch, keyboard, indicator, fallback select |
| [`AdminUserAvatar.tsx`](../../src/domains/shared/ui/admin-design-contract/AdminUserAvatar.tsx) | Avatar, avatar stack và danh sách tên người |
| [`33-ui-interaction-feedback-contract.md`](../architecture/33-ui-interaction-feedback-contract.md) | Kết quả thao tác, pending và phản hồi nghiệp vụ |
| [`ai-assistant-interaction-contract.md`](ai-assistant-interaction-contract.md) | Chat, làm rõ thông tin và duyệt hành động của assistant |

**Quy tắc một nguồn:** domain cung cấp dữ liệu và callback; shared UI quyết định
cách trình bày. Dùng export từ `@/domains/shared/ui/admin-design-contract`.
Không khai báo lại palette domain, font, bộ spacing hay biến thể nút trong từng trang.
Khi một giá trị cần đổi, sửa foundation, adapter/component liên quan và tài liệu
trong cùng PR. Tìm các consumer trước khi đổi default dùng chung.

**Phân biệt chuẩn và mức áp dụng:** foundation là specification có thể import,
không phải stylesheet tự động áp lên mọi trang. Các adapter cũ chưa được chuyển
hết sang foundation. Mục 23 ghi rõ phần đã có và phần cần thực hiện; không coi
việc có tài liệu là đã hoàn tất migration. Khi chưa có primitive phù hợp, bổ sung
ở shared UI trước khi tạo thêm nhiều bản cục bộ.

## 2. Concept tổng thể

UI là một **không gian làm việc tập trung**, thông tin dày vừa đủ nhưng yên tĩnh.
Thứ bậc được tạo bằng vị trí, khoảng cách, cỡ chữ và độ đậm trước khi dùng màu.
Người dùng phải trả lời được: đang ở đâu, mục nào cần chú ý, và làm gì tiếp theo.

1. Nền trắng là mặt làm việc mặc định; phần nội dung chính không nằm trong card lớn.
2. Một màn hình có một vùng làm việc chính; thông tin phụ không tranh ưu tiên.
3. Nền xanh nhạt là điểm dừng thị giác có mục đích; không phải màu trang trí chung.
4. Hàng dữ liệu phẳng; không biến từng dòng thành một thẻ bo góc có bóng.
5. Màu domain nhận diện khu vực; màu trạng thái giải thích tình trạng.
6. Dữ liệu và thao tác giống nhau phải giữ ý nghĩa khi chuyển trang, modal hay drawer.
7. Gọn bằng cách bỏ lặp, thu gọn công cụ ít dùng và căn thẳng hàng; không bằng chữ nhỏ.
8. Màn hình nhỏ ưu tiên đọc và hoàn thành công việc theo luồng tự nhiên.

Không có hero trang trí, gradient mặc định, icon phóng to, đường accent trang trí
trên heading, hover nâng card, hoặc KPI không dẫn đến quyết định.

## 3. Foundation: đơn vị, font và typography

Giá trị trong foundation dùng CSS px ở mức zoom 100%; không phụ thuộc độ phân giải
ảnh chụp. Code có thể dùng rem tương đương. Luôn kiểm tra browser zoom 200%.

Font duy nhất cho admin: `var(--font-geist-sans), Arial, Helvetica, sans-serif`.
Heading, nút, input, select, bảng và dialog đều kế thừa font này. Không dùng serif
hay một font heading riêng. Mã tham chiếu vẫn dùng sans; chỉ đoạn code kỹ thuật
thực sự mới dùng monospace. Giữ chữ tiếng Việt có dấu đầy đủ.

| Vai trò | Size / line-height | Weight | Màu / cách dùng |
| --- | --- | --- | --- |
| Tiêu đề trang desktop | 24 / 32 | 700 | slate-950; một h1, mô tả workspace hoặc record |
| Tiêu đề trang mobile | 20 / 28 | 700 | Không ép một dòng làm mất tên |
| Tiêu đề modal/drawer | 18 / 28 | 700 | Tên đối tượng hoặc hành động |
| Tiêu đề trong card trọng tâm | 16 / 24 | 600 | Tóm tắt record; biểu đồ dùng section title |
| Tiêu đề section | 14 / 20 | 700 | slate-950 |
| Tiêu đề hàng | 14 / 20 | 600 | slate-900/950 |
| Nội dung, giá trị field | 14 / 20 | 400 | slate-700; giá trị quan trọng slate-950 |
| Label field | 12 / 16 | 500 | slate-600; sentence case |
| Metadata, mô tả section | 12 / 16 | 400 | slate-500 |
| Eyebrow | 12 / 16 | 600 | blue-600; tracking 0.08em, uppercase ngắn |
| Badge chuẩn | 12 / 16 | 600 | Màu theo ý nghĩa |
| Micro badge | 10 / 14 | 600 | Chỉ tag phân loại ngắn, không chứa cảnh báo quan trọng |
| Chú thích biểu đồ | 11 / 16 | 400 | Không áp cho body hoặc control |
| Metric header | 20 / 28 | 600 | tabular-nums, đơn vị ở metadata 12px |

Nút mặc định: 14px/20px, weight 600; compact 12px/16px, weight 600.
Không in hoa toàn bộ label/form/body. Không dùng tracking cho đoạn văn.
Tiêu đề dài được xuống dòng trong header/chi tiết. Ở danh sách có thể truncate
một dòng nếu có cách mở tên đầy đủ bằng keyboard và touch.

Số đếm, tiền, ngày giờ, tiến độ dùng `tabular-nums`. Dùng formatter `vi-VN`.
Tiền phải có đơn vị tiền tệ. Ngày `dd/MM/yyyy`, giờ 24h `HH:mm`; mốc ngắn `dd/MM`
chỉ khi ngữ cảnh đã rõ năm. Dùng formatter/timezone sản phẩm tập trung; không lấy
timezone máy người dùng. Với sản phẩm hiện tại là UTC+07 (`Asia/Ho_Chi_Minh`);
không đổi ý nghĩa date-only khi định dạng. Relative time có cách xem mốc đầy đủ.

## 4. Spacing, kích thước và đường line

Thang chuẩn: **2, 4, 6, 8, 12, 16, 20, 24, 28, 32px**.
2/4 cho căn chỉnh nhỏ; 6/8 trong một control; 12 giữa thành phần liên quan;
16 giữa block nhỏ; 20 padding panel; 24 giữa section; 28 giữa hai pane;
32 khi đổi nhóm nội dung lớn. Không chọn 13/17/23px để sửa cảm giác từng trang.

| Quan hệ | Khoảng cách chuẩn |
| --- | --- |
| Eyebrow → title; title → description | 4px |
| Header → toolbar/nội dung đầu | 16px |
| Label → input | 6px |
| Input → helper/error | 4px |
| Các field cùng nhóm | 16px cả hai chiều |
| Section heading → nội dung | 12px |
| Hai section ngang cấp | 24px; nhóm lớn khác mục đích 32px |
| Icon → text trong nút | 8px |
| Metadata cùng dòng | 6px; nhóm metadata khác nghĩa 12px |
| Hai nút cùng action group | 8px |
| Hai pane độc lập | 28px desktop, 24px khi stack |

Mỗi khoảng cách có một chủ sở hữu: dùng gap của cha **hoặc** margin của con;
không cộng cả hai. Empty content không để lại padding/card rỗng.

**Line:** 1px solid, không gradient/dashed để phân vùng thông thường.

| Loại | Màu | Vị trí |
| --- | --- | --- |
| Divider nội dung/hàng | slate-100 `#f1f5f9` | Giữa vùng, không đóng hộp cả vùng |
| Viền control/popover | slate-200 `#e2e8f0` | Bao input/nhóm điều khiển hoặc lớp nổi |
| Line bên trong vùng xanh | blue-100 `#dbeafe` | Chỉ khi cần tách thông tin phụ |
| Gạch tab đang chọn | 2px, màu text active | Dưới toàn hit area của tab |
| Focus | 2px blue-400 `#60a5fa` | Focus-visible, offset 2px; inset khi có overflow |

Nếu dùng divider tách hai section, khoảng cách từ nội dung đến line là 24px
mỗi phía; không cộng thêm một section gap 24px vào cùng biên. Hàng danh sách
dùng padding riêng, line không thêm margin. Không có line đậm màu navy,
double border, hoặc bóng để thay line phân vùng.

Bo góc: 2px mark/bar; 6px badge chữ nhật; 8px input/nút/icon tile/thumbnail;
12px panel; 16px floating dialog; pill 9999px chỉ cho chip/avatar/badge phù hợp.
Biểu đồ xanh là một vùng phẳng radius 0; card tóm tắt record radius 12px.

## 5. Màu và semantic

| Vai trò | Màu chuẩn |
| --- | --- |
| Canvas / layer nổi | white `#ffffff` |
| Text chính | slate-950 `#020617` |
| Body | slate-700 `#334155` |
| Metadata | slate-500 `#64748b` |
| Tertiary | slate-400 `#94a3b8`; không dùng cho nội dung thiết yếu |
| Primary action | blue-600; hover blue-700; pressed blue-800 |
| Link | blue-700 `#1d4ed8`, underline khi hover/focus |
| Neutral grouped surface | slate-50 `#f8fafc` |
| Focus surface | blue-50 `#eff6ff` |
| Success | emerald-700, nền emerald-50, dot emerald-500 |
| Cần chú ý | orange-700, nền orange-50; marker amber-500 |
| Critical/destructive | rose-700, nền rose-50, dot rose-500 |
| Trạng thái chưa xác nhận | amber-700, nền amber-50; có text rõ |

`ADMIN_DOMAIN_TONE` là nguồn domain duy nhất:

| Key | Ý nghĩa | Soft / dot |
| --- | --- | --- |
| GENERAL | Tổng quát, công việc cá nhân | slate-100/slate-700; slate-500 |
| WORK | Nhóm Work đã dùng key riêng | indigo-50/indigo-700; indigo-500 |
| MEDIA | Media | violet-50/violet-700; violet-500 |
| TECHNICAL | Kỹ thuật | blue-50/blue-700; blue-500 |
| SALES | Bán hàng/thanh toán theo mapping nghiệp vụ hiện tại | emerald-50/emerald-700; emerald-500 |
| ORDER | Đơn hàng | amber-50/amber-700; amber-500 |
| ACQUISITION | Yêu cầu mua hàng | rose-50/rose-700; rose-500 |

Không phân loại lại nghiệp vụ chỉ vì muốn một màu. Category do người dùng chọn
có thể dùng màu category hiện hữu nhưng không thay palette domain. Warning nằm
cạnh identity bằng text/icon nhỏ; không đổi cả hàng Media từ violet thành đỏ.
Đồng bộ hoặc nguồn dữ liệu là marker phụ, không thay identity.

Admin dùng light canvas có chủ đích; không tự đảo màu theo OS khi chưa có bộ token
dark và kiểm thử đầy đủ. Không thêm dark mode riêng cho một modal.

## 6. Các loại surface và card xanh tập trung

| Surface | Dùng khi | Không dùng khi |
| --- | --- | --- |
| White flat | Danh sách, section, nội dung chi tiết | Không bọc thêm card trắng quanh cả trang |
| Neutral toolbar | Input/filter có liên hệ | Không làm nền từng row |
| Focus blue | Tóm tắt quyết định, kết quả tổng hợp, biểu đồ trọng tâm | Không tô mọi section hoặc dùng thay cảnh báo |
| Soft neutral | Nhóm input/helper thực sự cần phân biệt | Không lồng nhiều tầng card |
| Raised white | Popover/modal hoặc metric summary cần tách nền | Không tạo bóng cho từng task |

### 6.1. Ý nghĩa của nền xanh

`ADMIN_UI.insightSurface` là adapter cho `foundation.colors.focusSurface`.
Màu xanh có nghĩa **hãy tập trung vào kết quả/tổng hợp này**, không có nghĩa
Technical, đã lưu, đã xong, đang chọn, hay an toàn. Domain của dữ liệu bên trong
vẫn giữ màu domain. Nền xanh không đồng nghĩa toàn vùng có thể click.

Mặc định chỉ một vùng xanh nổi bật trong một working context đang nhìn thấy.
Một trang dài có thể có vùng thứ hai ở section độc lập khi có lý do cụ thể;
không trải nhiều card xanh ngang hàng để tất cả cùng tranh sự chú ý.

Không gradient, outline xanh quanh card, shadow, hover-lift hoặc accent stripe.
Text chính slate-950, metadata slate-500/600; chỉ eyebrow ngắn dùng blue-600.

### 6.2. Recipe A — card tóm tắt record / realtime summary

```text
padding 20 (mobile 16), radius 12, nền blue-50
eyebrow 12/16 semibold
  4px
title 16/24 semibold, wrap tên đầy đủ
  8px
chip row: wrap, gap 6px, chip nền trắng
  8px
metadata/spec line 12/16
  16px
action row: căn trái, gap 8px, wrap trên mobile
```

Chip là thuộc tính/từ khóa, không phải nút: padding 4px 10px, radius pill,
12px, weight 500, không shadow/outline. Không sinh chip rỗng/trùng nghĩa.
Spec line xuống dòng khi cần; dùng dấu `·` hoặc formatter thống nhất.
Actions mặc định là secondary trắng viền slate-200, cao 40px; coarse pointer
ít nhất 44px. Không dùng mọi action thành primary. AI chỉ là công cụ phụ.

Ưu tiên actions dưới nội dung như mẫu đã duyệt; không đẩy chúng lên một cột làm
title/chips bị bóp hẹp. Nếu một tác vụ bắt buộc bố cục khác, tạo variant shared
có tên và mô tả lý do. Không tự đổi mỗi trang.

Thông báo nguồn/kết quả AI nằm sau actions, cách 12px, có thể dùng line blue-100
và padding-top 12px; không lồng thêm card xanh. Summary cập nhật theo field không
được tự lưu hoặc xác nhận hoàn tất. Trạng thái lưu hiển thị ở section action bar.

### 6.3. Recipe B — vùng biểu đồ cần chú ý

Nền blue-50, padding 20px, radius 0, không border/shadow. Thứ tự:
section title 14px bold → mô tả/đơn vị 12px cách 4px → filter tabs cách 12px
→ plot cách 16px. Chart tick/đơn vị trung tính; thanh giữ màu domain.
Chừa chỗ cho nhãn dài và giá trị cuối bar. Grid 1px blue-100, axis blue-200;
không phủ lưới lên text. Label domain 12px, tick tối thiểu 11px, value 12px
tabular. Không cắt dataset để vừa hộp; stack/reflow hoặc cung cấp drill-down.

Đây là trường hợp chuẩn của “Khối lượng đang mở”. “Điểm tập trung” bên dưới
vẫn nằm trên nền trắng. Không bắt cả cột insight thành một card xanh lớn.

### 6.4. Phân biệt với warning và số liệu

Warning ngắn ưu tiên inline marker + text; critical dùng rose. Không đổi warning
thành card xanh. Metric trong header không cần một card riêng. Summary tile dashboard
có thể dùng một ambient shadow rất nhẹ, không đồng thời có outline và hover-lift.
Card nhịp hoàn tất 7 ngày có thể dùng white + slate-200 outline, radius 12,
padding 16, không shadow; đây là container dữ liệu độc lập có lý do rõ ràng.

## 7. Page shell và các template trang

Canvas full available width sau sidebar. Padding desktop 24px ngang/20px dọc;
mobile dưới 640px là 16px ngang/12px dọc. Shell không thêm padding lần hai.
Giữ `min-width: 0` cho pane/grid child. Không dùng một max-width chung cho dashboard.

Header: breadcrumb nếu cần → eyebrow nếu có ích → title → mô tả một dòng ngắn.
Title không chứa số record. Metrics/actions đặt cạnh phải khi đủ rộng và stack
dưới identity trên mobile. Header đến nội dung 16px. Có thể bỏ mô tả khi title
đã rõ như trang Công việc; không tạo text chỉ để lấp chỗ.

| Template | Thứ tự vùng | Layout |
| --- | --- | --- |
| Danh sách | Header → tổng quan/cần chú ý → toolbar → list/table → pagination | Trắng phẳng, filter gần kết quả |
| Công việc | Header/count → tạo nhanh + lịch → view/filter → rows | Pane theo nội dung, không đổi task thành KPI |
| Điều hành | Header → reminder links → work + insight → updated time | Wide từ 1280px: 2fr:1fr, gap 28px; hẹp stack |
| Chi tiết | Breadcrumb/back → record identity/actions → section tabs → nội dung → activity | Main linh hoạt + sidebar 320px khi đủ rộng |
| Form dài | Header → nhóm field → action footer | Nội dung form tối đa 960px; không bọc page card |
| Báo cáo | Header/time scope → filter → kết quả/biểu đồ → chi tiết | Metric giúp quyết định; drill-down giữ filter |

Trong điều hành, danh sách can thiệp nằm ngay dưới danh sách khu vực ở cột trái,
không đợi hết chiều cao cột insight. Khi pane khu vực đủ 640px, dùng cột
identity / Cần chú ý / Đang mở; hẹp hơn thì warning xuống dưới identity, count
giữ bên phải. Nhắc nhở là các link domain riêng, không cộng thành một KPI severity.

Danh sách và lịch có thể scroll độc lập trên desktop nếu cạnh tranh chiều cao;
mobile dùng document scroll. Không đặt min-height trang trí khiến phần làm việc
bị đẩy dưới fold. Sticky chỉ giữ thứ cần thao tác; ghi rõ top offset theo shell,
không để sticky tab và summary cùng top 0 che nhau.

## 8. Tab và view switch: thứ tự, dot, khoảng cách

Mọi view filter dùng `AdminViewTabs`. Không copy HTML tab cục bộ.
Hai density được định nghĩa ở foundation; **comfortable là chuẩn đích cho
tab section chính**, compact cho filter phụ/biểu đồ/tạo Work–Event.
PR #120 đang đề xuất adapter comfortable; không mặc định coi đã có trên main.

| Thuộc tính | Compact | Comfortable |
| --- | --- | --- |
| Text | 12px, weight 400; active 600 | 14px, weight 400; active 600 |
| Chiều cao tối thiểu | 36px; coarse pointer 44px | 44px |
| Padding top / bottom / ngang | 8 / 10 / 0px | 12 / 14 / 12px |
| Gap giữa các hit area | 16px | 12px |
| Active | text slate-900 và underline 2px | Cùng quy tắc |
| Inactive | slate-500; hover slate-900 | Cùng quy tắc |

Chiều cao là **min-height**, không cố định: comfortable với line-height 20px
và padding trên/dưới sẽ cao hơn 44px. Không ép text bị cắt để giữ chiều cao.

**Thứ tự trong một tab:** `[icon tùy chọn] → label → [count tùy chọn] →
[completion dot tùy chọn]`. Không có số thứ tự nằm trong ô màu.

- Dot completion **sau text**, sau count nếu có; đường kính 6px, gap 6px,
  căn giữa theo hàng, `flex-shrink: 0`; không ring bao quanh.
- Complete emerald-500; incomplete slate-300; unknown amber-500 và text
  “Chưa xác nhận trạng thái” trong accessible label.
- Dot không biểu thị tab đang active và không thay cho bước xác nhận hoàn tất.
- Count cách label 6px, font-size kế thừa tab, tabular; không luôn bọc pill.
- Icon nếu giúp nhận biết: 16px trước label, gap 8px. Bốn tab media dùng text
  ngắn và dot, không cần icon lặp ý nghĩa. Không trộn icon-only với text tab.
- Không có dot trên filter đơn giản “Tất cả / Chờ xử lý / Đang xử lý”.

**Khác biệt có chủ đích:** warning marker trong “Cần chú ý trước” nằm **trước**
text, 4px, gap 6px. Đây là tín hiệu cảnh báo mở đầu một link, không phải completion.
Badge có status dot đặt dot trước label. Không đổi quy tắc theo sở thích từng trang.

Active underline theo chiều ngang hit area, bottom 0, radius 2px; không background
filled/pill, domain selection, shadow, border-box hoặc bold cả dãy tab.
Strip có divider slate-100 1px. Không thêm line thứ hai phía dưới từ wrapper.

Nhóm tối đa bốn option giữ một hàng, cuộn ngang nội bộ khi cần; không wrap,
không giảm font. Hơn bốn option và **container** dưới 520px dùng native select
cùng label/value/options. Không dùng viewport width để quyết định thay container.
Select coarse pointer dùng chữ 16px. Giữ selected item trong vùng nhìn thấy mà
không scroll cả trang. Đổi tab không làm mất draft, filter hoặc completion baseline.

View filter dùng labeled group và `aria-pressed`; không gắn tablist giả.
Nếu thực sự là panel tabs thì dùng tablist/tab/tabpanel đầy đủ. Giữ Tab/Enter/Space,
Arrow Left/Right, Home/End, skip disabled, focus visible và disabled state.
Tên truy cập phải gồm label và trạng thái dot; chấm màu `aria-hidden`.

## 9. Icon, avatar, ảnh nhận diện và badge

### 9.1. Icon

Lucide là nguồn icon admin; dùng wrapper/shared presentation khi đã có.
Stroke chuẩn đích 1.75, không pha icon filled, emoji hoặc nét dày khác bộ.
Size: metadata 14px; icon inline/nút 16px; section heading 20px.
Icon tile domain 32×32px, radius 8, icon 16px, soft tone domain, không shadow.
Không bọc mọi icon bằng một ô màu; chỉ bọc khi đại diện domain/đối tượng.

Icon dẫn nghĩa trước text, chevron điều hướng sau text. Gap 8px trong nút,
6px metadata. Icon trang trí `aria-hidden`; icon-only action có accessible name
mô tả động từ và đối tượng. Hit area tối thiểu 32px desktop, 44px coarse pointer;
icon nhìn thấy vẫn 14–16px. Không dùng chevron có nền tròn navy riêng.

### 9.2. Avatar và thumbnail

`AdminUserAvatar`: xs 20px, sm 28px, md 32px; stored avatar → initials,
label đầy đủ và tooltip. Không dùng ảnh giả hoặc tự sinh người dùng để lấp UI.
`AdminUserAvatarStack`: tối đa ba người, overlap 4px, phần dư `+n`.
`AdminUserInlineList`: tối đa hai tên, avatar → tên gap 4px, giữa người gap 8px;
dùng khi người xem phải biết ai chịu trách nhiệm/được chia sẻ.
Initial chữ 8px chỉ trong avatar xs đã có accessible name, không áp cho text.

Thumbnail đối tượng dùng `WorkObjectThumbnail` nếu phù hợp: ảnh thật gắn đúng
record, fallback icon domain. Chuẩn đích row 48px, detail 64px, radius 8px;
photo gallery riêng theo tỷ lệ ảnh. Không kéo méo ảnh. Thumbnail không thay title.
Ảnh lỗi có fallback; xem ảnh lớn là action có tên và focus riêng.

### 9.3. Badge và chip

Badge báo identity/state, không là nút. Chuẩn 12/16px weight 600,
padding 4px 8px, min-height 24px, radius 6px; pill chỉ cho chip/tag ngắn.
Dense badge phân loại có thể 10/14px, cao tối thiểu 20px. Warning, quyền truy cập
và trạng thái chưa biết không thu xuống 10px để ép vừa.

Trong badge: `[dot/icon tùy chọn] → label`, gap 4px, dot 6px trước label.
Không dùng cả icon và dot cùng một nghĩa. State phải có text; icon đơn độc không đủ.
Domain dùng `ADMIN_DOMAIN_TONE`; trạng thái dùng success/attention/danger/neutral.
Không có shadow, viền đậm hoặc pulse vô hạn.

Record chia sẻ hiển thị một badge `Chỉ xem` / `Có thể sửa` cạnh title; không thêm
card quyền hay lặp tên owner ở mọi metadata. Tag bấm được là filter button,
phải có states/button semantics; không giả badge tĩnh có onClick.

## 10. Hàng dữ liệu, table và filter

Row mặc định: padding 12px dọc, 0 ngang, gap 12px; min-height 56px;
row có thumbnail/2 tầng metadata min-height 64px. Dense work row cho phép padding
10px như Công việc. Min-height không giới hạn chiều cao khi text cần wrap.

Thứ tự đọc: identity/title → domain/status → trạng thái cần xử lý/hạn → reference,
source và metadata. Title→metadata 4px, metadata cùng nhóm 6px.
Count/amount ở cột cuối căn phải; title không bị count đẩy mất khả năng đọc.
Hover/focus-within nền slate-50, không dịch vị trí. Phần có link/button riêng không
kích hoạt action row hai lần; không lồng button trong button hoặc link trong link.
Action hiếm có thể hiện khi hover **và** keyboard focus; trên touch có menu rõ.

Table: header 36px tối thiểu, 12px/16px weight 500 slate-500; cell padding
12px cả hai chiều; row ít nhất 44px. Cột checkbox 40px; số căn phải, ngày không
đổi format theo hàng. Dùng divider ngang slate-100, không mặc định kẻ dọc/zebra.
Nội dung thiếu là `—`, zero là `0`, lỗi tải là lỗi; ba trường hợp không thay nhau.

Toolbar nhóm control dùng surface slate-50/60, outline slate-200/80,
radius 12px, padding 8px, gap 8px. Chỉ thanh filter text đơn giản có thể phẳng,
cao tối thiểu 48px như Công việc. Search có accessible label và nút xóa khi có giá trị.
Thứ tự: view/scope → search → filter → secondary actions → create nếu thuộc ngữ cảnh.
Không tạo một primary Create lặp cả header và toolbar.

Scope theo thứ tự `Của tôi / Được chia sẻ / Tất cả`; Tất cả chỉ gồm record
được phép truy cập. Kết quả/count phải theo filter hiện tại. Pagination giữ search,
filter và return URL; thay search/filter đưa về trang đầu có chủ đích.
Table quá rộng có scroll ngang riêng; không làm cả body tràn ngang.

## 11. Nút, link và action bar

Một primary action trong một **ngữ cảnh thao tác**, không phải bắt mọi section
độc lập trên trang dùng chung một nút. Default cao 40px, padding ngang 16px,
radius 8px; compact cao 32px padding 12px. Coarse pointer mọi target ít nhất 44px.

| Loại | Hình thức | Ví dụ |
| --- | --- | --- |
| Primary | slate-950/white; hover slate-800 | Lưu thay đổi, xác nhận bước chính |
| Secondary | White + slate-200 outline, slate-700 | Apply title, chọn ảnh |
| Tertiary | Không viền/nền; hover slate-100 | Hủy, công cụ ít dùng |
| Success auxiliary | Quiet emerald tint | Đồng bộ đã có semantics phù hợp |
| Destructive | Rose text/soft; confirmation cuối có thể solid rose | Xóa, hủy có tác động |
| Link | blue-700, hover/focus underline | Mở đối tượng/nguồn, không submit |

Nút icon+text không tạo icon tile bên trong. Nhãn động từ cụ thể; không dùng “OK”
cho thao tác có hậu quả. Nút route là link; nút mutation là button.

Pending dùng spinner + nhãn `Đang lưu…`, giữ chiều rộng hợp lý và chặn submit lặp.
Disabled opacity 0.5, không hover, nguyên nhân cần biết có text ngoài tooltip.
Không tắt cả UI lâu vô cớ; chỉ khóa các action có thể xung đột.
Save, save draft, mark complete và approve là các hành động khác nhau; không nhập
chúng vì muốn ít nút. Không thay label “Lưu” thành “Hoàn tất” nếu backend không làm vậy.

Action footer: destructive ở trái, Hủy/Đóng và primary bên phải, gap 8px.
Mobile wrap theo thứ tự đọc, primary rộng khi cần; không đè body/keyboard.
Sticky footer nền trắng và line slate-100, dành chiều cao trong content và safe-area.


### 11.1. Bố cục trang có nhiều thao tác

Áp dụng cho mọi trang admin, trang chi tiết, editor, modal và drawer. Phân cấp
bằng phạm vi tác động và thứ tự sử dụng trước khi chọn kiểu nút; không gom tất
cả nút vào một cụm cạnh tiêu đề rồi để chúng tự xuống hàng.

| Phạm vi | Vị trí | Cách trình bày |
| --- | --- | --- |
| Điều hướng | Cạnh breadcrumb/back hoặc nhóm riêng trước thao tác nghiệp vụ | Link hoặc quiet; không cạnh tranh với thao tác chính |
| Toàn trang / toàn hồ sơ | Một action bar của record; form dài/editor tài liệu theo footer của template | Một primary cho bước chính, secondary cho thao tác thường dùng còn lại |
| Từng section | Cùng heading của section tương ứng | Nhóm riêng, nhãn rõ phạm vi; không trộn với duyệt/lưu toàn bộ |
| Các hàng/ảnh đang chọn | Toolbar sát danh sách chịu tác động | Chỉ hiện khi có lựa chọn, có số lượng và “Bỏ chọn” |

**Phân cấp và thu gọn**

- Trong cùng luồng đang làm, chỉ một nút có mức nhấn primary. Nếu đã có primary
  toàn màn, lưu/hoàn tất các mục con dùng secondary hoặc quiet. Section độc lập
  thực sự vẫn theo quy tắc một primary của ngữ cảnh riêng ở mục 11.
- Giữ trực tiếp các thao tác thường dùng và cần cho bước tiếp theo; thường là
  2–3 thao tác. Đưa công cụ ít dùng, trả về, mở lại hoặc rời quy trình vào menu
  phụ khi phù hợp với domain. Không ẩn bước chính hoặc lỗi cần xử lý trong menu.
- Không nhập “Lưu”, “Lưu nháp”, “Hoàn tất mục” và “Duyệt toàn bộ” thành một nút
  nếu tác động nghiệp vụ khác nhau. Dùng nhãn, nhóm và vị trí để phân biệt.
- Thao tác phá hủy tách khỏi primary; giữ tone danger và xác nhận theo contract
  feedback. Chuyển vào menu không thay thế bước xác nhận, quyền hay pending lock.

**Bố cục và surface**

- Khi nhiều thao tác làm title bị bóp hẹp, cho identity một hàng riêng; action
  bar phẳng đặt bên dưới. Desktop tách nhóm điều hướng/công cụ và nhóm lệnh record,
  ưu tiên primary ở cuối nhóm lệnh theo thứ tự đọc.
- Form dài và editor tài liệu tiếp tục dùng action footer của template; không
  lặp cùng cụm lưu/duyệt ở cả header, từng section và footer. Thao tác vận hành
  theo khu vực không cần thêm footer giả.
- Các nhóm cùng cấp dùng cùng surface, cỡ control và khoảng cách. Toolbar mặc
  định nền trắng, không card màu, gradient, shadow hoặc khung lồng nhau chỉ để
  chứa nút. Card chỉ dùng khi nội dung có vai trò surface độc lập theo mục 6.
- Công cụ liên quan như chọn ảnh và xử lý ảnh ở chung toolbar; số đếm/trạng thái
  là metadata gần nhóm chịu tác động, không trang trí thành các nút giả.
  Toolbar hàng loạt không hiện cả dãy nút disabled khi chưa chọn hàng/ảnh.

**Responsive, accessibility và triển khai**

- Mobile xuống hàng theo cả nhóm: điều hướng → lệnh record → công cụ của nội dung.
  Không để các nút của hai nhóm xen kẽ, không ép title một dòng hoặc thu chữ để
  vừa nút. Giữ thứ tự DOM/focus thống nhất với thứ tự nhìn thấy; primary có thể
  rộng cả hàng khi cần. Target coarse pointer tối thiểu 44px.
- Menu và icon-only có accessible name rõ động từ/đối tượng; menu dùng shared
  keyboard/focus/restore-focus behavior. Không đổi thao tác quan trọng sang icon
  không nhãn chỉ để tiết kiệm diện tích.
- Tái sử dụng `AdminButton`, `AdminRowActionMenu`, `AdminFlatToolbar` và
  `AdminDocumentFooter` khi phù hợp; thêm variant/slot ở shared trước khi tạo
  nhiều kiểu bố cục riêng. Domain giữ callback, quyền, điều kiện disabled,
  xác nhận và dữ liệu chưa lưu.
- Nghiệm thu tại 320/390/768px, desktop và zoom/chữ 200%: không tràn ngang hoặc
  đè field; nhóm vẫn rõ khi nhãn dài, pending, chỉ xem, chưa chọn và đã chọn.
  Xác nhận đúng phạm vi lưu/hoàn tất, không gửi mutation khi chỉ mở menu hoặc hủy.


## 12. Form và nội dung chỉ đọc

Form chia theo mục đích với heading 14px, mô tả 12px; section gap 24px.
Desktop hai cột mặc định, ba cột chỉ cho thông số ngắn độc lập; mobile một cột.
Không chuyển thứ tự DOM để đặt label/control khác nhau trên mobile.

Control mặc định cao 40px, padding ngang 12px, chữ 14px, border slate-200,
radius 8px, nền trắng. Touch cao ít nhất 44px; editable input trên mobile có thể
16px để tránh browser zoom, không kéo theo heading/table phóng to.
Textarea tối thiểu 112px, padding 12px, resize/auto-grow có giới hạn phù hợp.
Checkbox/radio mark 16px trong hit area 32/44px; label bấm được.

Label luôn hiện, không dùng placeholder làm label. Dấu bắt buộc theo một convention
chung, giải thích một lần; required/error có semantics thật. Helper cách 4px;
lỗi ở ngay field, rose-700, `aria-invalid`/`aria-describedby`, focus field lỗi đầu
sau submit. Form error tổng hợp không xóa giá trị đã nhập.

Watch profile completion uses the shared `AdminRequiredMark` (`*`, rose-700,
aria-hidden) beside each required label. Explain the mark once above the form:
required to complete Thông tin; incomplete drafts can still be saved. The eight
required fields are Brand, Model, Năm sản xuất, Phong cách, Loại máy, Đường kính
vỏ (mm), Dáng vỏ and at least one Trang đăng / xuất bản. Reference, nickname,
prices and other specifications remain optional for this completion rule.
Labels target their controls; native controls expose aria-required, invalid
controls reference inline errors, and the custom Brand picker announces its
completion requirement through an associated description. Do not add native
required constraints that block Lưu tạm. Hoàn tất mục validates before sending
save/progress commands, preserves entered values, and focuses the first invalid
control. Reuse the same pure requirements on persisted data in the Watch domain
before recording profile completion and before completing the Media workspace;
a saved completion flag alone does not authorize incomplete profile data. Case
diameter must be a finite positive number; approximate years such as 1980s are
accepted. These checks do not change permissions, prices or storefront switches.

Read-only là giá trị văn bản có label, không input disabled giả form. Nếu cần giữ
control để so sánh, dùng readonly đúng semantics. Dữ liệu nhạy cảm/không đủ quyền
không được đưa vào DOM rồi che bằng CSS. Computed field ghi rõ nguồn/tự tính.

Không đóng hộp từng field group bằng card. Không dùng underline-only input tùy
hứng: chỉ read-only key-value dùng divider. Input chỉnh sửa dùng viền chuẩn.
Chi tiết quyền chia sẻ nằm trong modal/detail đang mở, không tạo modal lồng ngắn.

### Editor mở tại chỗ trong danh sách

Khi mở một vùng sửa nhiều field ngay dưới row, gom toàn bộ editor vào một bề mặt
nhóm trung tính bằng `ADMIN_UI.toolbar`: nền slate-50/60, viền slate-200/80,
radius 12px, padding 8px. Dùng `ADMIN_UI.input` cho các ô nhập nền trắng và focus
chuẩn. Giữ label, khoảng cách field và cụm Lưu/Bỏ qua trong cùng khung; giữ grid
responsive hiện có, mobile một cột.

Bề mặt này chỉ xuất hiện cùng editor đang mở; danh sách và các field group bên
ngoài vẫn theo bố cục phẳng. Giữ nền nhẹ, không shadow, không tạo màu/gradient
riêng hoặc thêm card lồng nhau. Giữ nguyên phạm vi quyền, validation, trạng thái
pending/lỗi, dữ liệu chưa lưu và hành vi Lưu/Bỏ qua. Reference:
`src/domains/personal-work/ui/PersonalChecklistEditor.tsx`.

## 13. Trang chi tiết

Header giữ ảnh nhận diện, tên đầy đủ, mã/SKU, badge trạng thái/quyền, actions.
Ảnh detail 64px, gap identity 12px. ID kỹ thuật thứ cấp có thể thu vào disclosure;
không lấy ID làm title nếu đã có tên. Breadcrumb/back giữ bộ lọc và scroll trước đó.

Trình tự: identity header → section navigation nếu có nhiều phần → focus summary
nếu giúp đối chiếu → các section nghiệp vụ → lịch sử/ghi chú. Không lặp cùng một
summary ở header, sidebar và từng section. Main:sidebar khoảng 2:1 khi đủ rộng;
sidebar target 320px, xuống dưới main khi không đủ chỗ.

Key-value: label 12px, value 14px, cách 6px; item gap 16px; list quan hệ dùng row.
Activity: actor/avatar + hành động + thời gian 12px; nội dung 14px; line nhẹ chỉ
nối chuỗi nếu có ích. Ghi chú có preserve line breaks, không tạo card cho mọi note.

Section action bar tách title/description khỏi saved state + actions, gap 12px;
mobile stack. Đang chỉnh/saved/completed/unknown phải được phân biệt bằng text.
Full page và bản mở trong modal/drawer dùng cùng body/section primitive,
không copy một UI chi tiết khác; wrapper chỉ đổi kích thước và điều hướng.

## 14. Chọn đúng popup, modal, drawer và inline card

“Popup” phải được gọi đúng loại khi triển khai, tránh mọi lớp nổi dùng cùng hành vi.
“Drawcard” trong trao đổi được chuẩn hóa thành **drawer/side sheet** nếu trượt từ
cạnh phải; nếu nằm trong luồng trang thì là inline expansion.

| Loại | Dùng khi | Kích thước đích | Focus/đóng |
| --- | --- | --- | --- |
| Tooltip | Mô tả bổ sung rất ngắn | Theo text, không form | Hover + focus; Escape; không giữ nội dung thiết yếu |
| Popover | Lịch, context, filter nhỏ cạnh trigger | 288px, max available width | Non-modal, Escape/outside, trả focus |
| Small modal | Xác nhận một việc | Max 400px | Modal semantics, focus trap |
| Edit/detail modal | Tác vụ tập trung ngắn | Max 560px; rộng 800px khi có lý do | Modal semantics, focus trap |
| Workspace modal | Editor thật sự nhiều phần | Max 1200px | Có Full page nếu route tồn tại |
| Drawer | Xem/sửa record trong khi giữ ngữ cảnh danh sách | 480px; rộng 640px có lý do | Modal side sheet mặc định |
| Inline expansion | Thông tin liên quan ngay row | Theo pane | Không overlay/trap; giữ trigger |

Không dùng popover cho form dài hay thao tác cần scroll nhiều. Không dùng modal
lớn để tránh tạo route cho workspace dài. Drawer modal giữ ngữ cảnh bằng phần nền
nhìn thấy; nền không tương tác. Nếu cần vừa sửa vừa chọn nền, phải thiết kế variant
non-modal riêng với focus/selection rõ ràng.

### 14.1. Khung floating thống nhất

Overlay slate-950 opacity 25%, blur tối đa 1px, không làm nền tối đen.
Surface trắng, radius 16px, một `shadow-2xl shadow-slate-950/15` từ adapter modal;
không thêm shadow lồng hoặc outline màu. Popover radius 8px, slate-200 1px,
bóng nhẹ như mẫu Công việc; padding 12px; cách trigger 8px, collision flip/shift.

Modal margin desktop 16px mỗi phía, max-height `calc(100dvh - 32px)`.
Header/body/footer padding 20px; các section body gap 20px. Không cộng padding
20px outer wrapper và 20px body vào cùng một cạnh. Header gồm optional eyebrow,
title, description trái; close 32/44px phải. Footer theo mục 11.

Header/footer giữ ổn định khi body dài; chỉ một vùng scroll body. Trên mobile dùng
gutter 8px, padding 16px; modal lớn/drawer có thể full-screen với safe-area,
close và save vẫn truy cập được khi keyboard mở. Không dùng 100vh cố định bỏ qua
browser chrome; ưu tiên dvh và max-height.

Drawer mở bên phải, cao viewport, góc 16px phía trái desktop, cạnh phải sát màn
hình; mobile full-width, không bo góc khi full-screen. Chỉ một divider bên cạnh
nếu cần, không shadow thứ hai. Header 20px, body 20px, footer 20px như modal.
Full page action là secondary cạnh close, chỉ xuất hiện khi có route thật;
chuyển route phải xử lý draft trước, không âm thầm mất dữ liệu.

### 14.2. Hành vi bắt buộc

Modal/drawer modal dùng `role=dialog`, `aria-modal=true`, title liên kết,
focus trap, khóa scroll nền, restore focus về trigger. Focus đầu vào title hoặc
field thích hợp; destructive confirmation ưu tiên action an toàn.
Popover không tự dùng aria-modal/focus trap; trigger có expanded/controls.

Đóng bằng nút, Escape hoặc backdrop click theo cùng một `requestClose` path.
Form có thay đổi chưa lưu phải được bảo vệ trên **mọi** đường đóng/Full page/
đổi record; click backdrop không được bypass. Pending mutation có thể chặn đóng
trong lúc commit, phải hiển thị lý do và không khóa người dùng vĩnh viễn.
Lỗi chưa biết giữ input, không lặp mutation để “thử lại” nếu có thể đã commit.
Đọc lại/reconcile và trình bày trạng thái theo feedback contract.

Mặc định một modal/drawer chính. Menu/datepicker của nó được portal ở layer cao
hơn, nằm trong phạm vi quản lý focus. Destructive confirmation dùng app dialog
có quản lý stack nếu cần, không tự tạo nhiều overlay z-index 99999.
Sharing ít người là subsection trong dialog hiện tại.

## 15. Cảnh báo, phản hồi và trạng thái UI

### Watch sale-menu counts (2026-11-29)

Tất cả / Chưa bán / Giữ hàng / Đã bán / Đang ký gửi show sale-facet counts,
distinct from workflow/readiness counts. Aggregate the full active Watch list
projection with the same sale predicates as list filtering. Retain audience,
search and other applied filters; exclude the menu's own sale selection and
legacy workflow view/subfilter. Counts are independent of pagination and arrive
with both initial and subsequent lite list responses, without another HTTP
dashboard request. Real zero is 0; unavailable legacy/fallback data is —. Desktop
counts align at the right edge using the shared navigation count style; narrow
native selects include the same counts.

### Hero image framing (2026-11-28)

Hero desktop/mobile images support focal position and optional zoom 0.5–3;
missing legacy zoom means 1. An explicit mobile image has its own zoom (default
1); an omitted mobile image inherits desktop framing. Position/zoom and reset
belong in the existing image adjustment disclosure. Reset changes framing only.

Show an inline live preview using the public `HomeHero`/`EditorialPhoto`
components and public CSS in a real desktop/mobile iframe viewport. Preview
controls do not save, upload or publish. Draft saving and publication retain the
existing revision/permission gates. Explain that automatic catalogue fallback
requires the full page preview when no desktop image is selected. Do not fetch
private catalogue media or duplicate public Hero markup to approximate the crop.

### Loading belongs to its content (2026-11-28)

Open a record's dialog immediately, using the selected row's real title and
`AdminContentSkeleton` while its detail is fetched. Never append detail-loading
text after the list/calendar. A failed read stays in that dialog with Retry and
Close. Closing or switching records invalidates the old request: a late response
must not reopen a closed dialog or replace a newer record. No edit/mutation
controls become available until the authorized detail arrives.

Use one loading indicator per region. Initial form/detail/list loads use the
shared skeleton variant in the region they replace; skeletons contain no fake
business values and respect reduced motion. Refresh preserves valid existing
content and uses one quiet indicator by the affected region or refresh control.
Table loading belongs inside a full-width table row, never below the whole
workspace. A load-more indicator at the list's end is intentional and distinct
from opening a record. Errors and safe retry remain in the same region.

Warning không nhất thiết là card. “Cần chú ý trước” gồm label 12px slate-500,
link domain + count + lý do, marker trước text 4px/gap 6px; gap giữa link 20px
ngang, 4px dọc. Mobile label chiếm dòng riêng, link wrap. Link có hover/focus và
44px touch target. Không gắn số tổng mơ hồ cho các loại lỗi khác nhau.

| State | Hành vi và trình bày |
| --- | --- |
| Initial loading | Skeleton cùng cấu trúc vùng sắp tải, không giả số liệu thật |
| Refresh | Giữ dữ liệu cũ nếu hợp lệ, chỉ rõ đang cập nhật; không nháy cả trang |
| Empty | Câu ngắn nói thiếu gì và action phù hợp; không minh họa lớn |
| No search results | Hiện filter hiện tại và cách xóa; khác empty dataset |
| Error | Text có thể hành động + retry an toàn; không giả empty/0 |
| Read-only | Badge quyền, giá trị đọc rõ, action write không được phép |
| Dirty | “Có thay đổi chưa lưu”, giữ draft khi đổi section |
| Saved | Chỉ báo sau receipt xác nhận; không đồng nghĩa completed |
| Unknown | Text amber và đường kiểm tra lại, không dot xanh giả thành công |
| Success | Inline khi liên quan field/section, toast ngắn cho thao tác chung |

Lỗi field không chỉ toast. Success toast không che nút, không là nơi duy nhất có
kết quả cần đọc lại. Error cần xử lý không tự biến mất trước khi người dùng đọc.
`aria-live=polite` cho kết quả; `role=alert` cho lỗi cần chú ý. Không announce
mọi keypress, hover hoặc summary cập nhật từng ký tự.

## 16. Chart, metric, lịch và progress

Metric value mạnh hơn đơn vị; aggregate đặt trong header/section header trước khi
thêm tile. Chỉ vẽ biểu đồ khi giúp so sánh/quyết định. Domain mapping giữ ổn định
trên legend, bar và link; không tự đổi palette giữa chart và list.
Nhãn/tooltip gồm value, unit, time scope và accessible alternative. Không lấy
0 thay dữ liệu unavailable; chart empty có thông báo. Axis không dùng màu domain.

Với bar “Khối lượng đang mở”, mẫu hiện tại có row 44px, bar cao 10px radius 2,
label width 96px/gap 10px; đây là geometry **riêng chart**, không spacing chung
cho form. Khi pane quá hẹp, reflow label/value thay vì scale cả chart làm chữ nhỏ.
Geometry loại chart khác thuộc shared chart primitive, không rải vào page CSS.

Nhịp hoàn tất đơn 7 ngày luôn thấy, có nhãn ngày và count thật; không cần disclosure.
Progress có current/max/label thật, track neutral, fill blue/success, số tabular.
Không dùng progress ngẫu nhiên hoặc status suy ra từ màu ảnh.

Lịch giữ hôm nay, selected và event/domain là các tín hiệu riêng. Month grid cần
day label đọc được, keyboard access cho event và “+n” mở đầy đủ. Event không có
checkbox hoàn thành; không ép group/priority của task vào event. Khi layout chật,
dùng agenda/list có cùng dữ liệu thay vì co text dưới ngưỡng đọc được.

## 17. Media, website editor và grouped navigation

Media dùng bốn label `Thông tin / Content / Hình ảnh / Cover`, comfortable density,
completion dot sau label và accessible text. State phần việc do domain cung cấp;
dot không xác nhận, tab không save. Tên và SKU đọc đủ; công cụ phụ vào disclosure.
Section header stack identity/actions trên mobile; Save và Complete là target riêng.
Summary blue dùng recipe A khi hiển thị. Việc thu gọn/ẩn bản summary trùng trên
mobile phải giữ trường chỉnh và actions cần thiết ở vị trí truy cập được.

Website editor: ordered section list + một editor đang focus; đổi section giữ draft.
Visibility/order ở list, drag có nút keyboard thay thế. Mobile stack task order.
Focal/link settings ít dùng có thể collapse; trường bắt buộc luôn thấy.
Giải thích ảnh optional thiếu sẽ render ra sao ngay cạnh section. Ảnh optional
About/collection không chặn publish phần không liên quan. Hero tự động cần source
catalog đủ điều kiện và kiểm tra tồn tại asset. Phân biệt saved draft/published,
giữ revision conflict handling, preview không được ngụ ý đã xuất bản.

Reports là một navigation group chứa các destination Overview/Finance/Sales được
phép. Cả rail collapsed, expanded và mobile đều không biến thành ba icon không nhãn.
Menu có keyboard/Escape/focus; sidebar không phủ control editor. Grouping không
mở rộng quyền hoặc đổi route. Admin navigation dùng một bộ icon và active state
riêng shared shell, không dùng active tab style để giả navigation link.

## 18. Responsive và accessibility

Breakpoint nền tảng: mobile dưới 640px, tablet 640–1023px, desktop từ 1024px,
wide từ 1280px. Component dùng available container width khi nó nằm trong pane.
Split dashboard chỉ ở wide khi đủ chỗ; không suy ra mọi desktop đều đủ 2:1.

Kiểm tra 320, 390, 768, 1280 và 1440px; kiểm tra lại narrow drawer/container,
200% zoom và keyboard-only. Không body overflow ngang. Tên dài, tiếng Việt,
số lớn, empty/error và role read-only đều phải fit. Control 44px với pointer coarse,
vùng nhỏ cạnh nhau không được overlap để “đủ target”.

Normal text contrast ít nhất 4.5:1; large text và non-text UI theo WCAG AA 3:1.
Tertiary/disabled không chứa thông tin thiết yếu độc nhất. Không dùng màu riêng
để truyền nghĩa. Focus visible không bị sticky footer hoặc overflow clip che.
Trật tự DOM theo thứ tự đọc, semantic headings không nhảy cấp tùy cỡ chữ.
Touch/keyboard có cách xem metadata mà desktop chỉ hover mới thấy.

## 19. Motion, layer và scroll

Transition color/opacity 150ms; mở/đóng floating tối đa 200ms. Không animate layout
row/tab khiến mục tiêu bấm dịch chuyển. Tôn trọng prefers-reduced-motion, không
pulse/loop trang trí hoặc kéo chậm thao tác để phô animation.

Layer chuẩn: base 0; sticky nội dung 10; navigation 20; page popover 30;
overlay 40; modal/drawer 50; popover trong modal 60; toast 70; tooltip 80.
Các số là thứ bậc shared, không tự dùng 999/9999. Lớp con của dialog không được
portal phía dưới overlay. Tooltip không che dialog đang mở.
Tránh nhiều nested scroll; body modal là vùng cuộn chính. List/return navigation
giữ scroll có chủ đích, không scroll tới đầu do cập nhật một badge.

## 20. Recipe triển khai và trách nhiệm component

```text
Domain query / permissions / mutation
  → domain component cung cấp data, state, callback
    → shared primitive chọn variant được đặt tên
      → ADMIN_UI / semantic adapter + ADMIN_UI_FOUNDATION
```

Shared primitive không fetch domain data, xác nhận quyền, tự đánh dấu hoàn tất
hay sửa semantics workflow. Domain không sở hữu một bản màu/spacing tương tự shared.
Chọn variant theo mục đích (`compact`, `comfortable`, `record summary`, `chart`),
không thêm prop chỉnh từng pixel ở mọi call site. Không biến token module thành
business framework. Variant mới phải có ví dụ và state matrix.

Đối với component chưa có: đầu tiên xác định dữ liệu/semantics, đối chiếu một
recipe trong contract, tạo adapter nhỏ tại shared UI, dùng ở vùng đang sửa.
Không copy cả page Công việc để tạo màn hình mới. Không tự tạo tên export rồi
ghi tài liệu rằng nó đã tồn tại.

## 21. Quy trình thiết kế và thay đổi contract

1. Chọn template trang và task chính của người dùng; mô tả một câu.
2. Xác định thứ tự thông tin và một primary action cho mỗi context độc lập.
3. Chọn surface: flat trước; blue chỉ khi có quyết định/tổng hợp cần tập trung.
4. Chọn shared primitive/density, điền đủ loading/empty/error/dirty/readonly.
5. Kiểm tra spacing/typography/focus bằng bảng foundation, không chỉnh cảm tính.
6. Kiểm tra các viewport, container, keyboard, long labels và draft preservation.
7. PR ghi rõ consumer bị ảnh hưởng, verification, sai lệch legacy và ngoại lệ.

Nếu khác contract, nêu rule bị khác, lý do vận hành, ảnh hưởng, phạm vi và kế hoạch
đưa về chuẩn. Không dùng “trang cũ đã thế” làm quyết định mới. User instruction cụ
thể trong task vẫn được ưu tiên; ghi lại ngoại lệ để lần sau không hiểu nhầm.
Đổi default shared cần xem cả Công việc, Điều hành, media và floating consumer;
variant opt-in không được âm thầm đổi mọi view filter.

## 22. Checklist nghiệm thu

- [ ] Dùng đúng template, nền trắng, một page title, header không lặp dữ liệu.
- [ ] Font kế thừa stack chung; size/weight/line-height theo vai trò.
- [ ] Padding trang và gap có chủ sở hữu; không bị wrapper cộng đôi.
- [ ] Blue focus surface có mục đích rõ, recipe đúng, không nested card/shadow.
- [ ] Domain palette từ mapping shared; warning/state không thay domain identity.
- [ ] Row phẳng, line 1px đúng semantic; số/date/money format thống nhất.
- [ ] Tab dùng primitive; đúng density, underline; completion dot sau text,
      warning marker trước text; có state text và narrow-container behavior.
- [ ] Icon đúng bộ/size; icon-only có label và target; badge không giả action.
- [ ] Avatar/thumbnail là đối tượng thật, fallback đúng, không prototype filler.
- [ ] Form có label/helper/error; readonly khác disabled; permission không chỉ CSS.
- [ ] Pending chặn mutation lặp; dirty/saved/complete/unknown phân biệt rõ.
- [ ] Detail/modal/drawer cùng nội dung và action semantics, không copy lệch.
- [ ] Floating có focus/scroll/close/draft guard, không z-index cục bộ tùy ý.
- [ ] Mobile/320px, narrow pane, 200% zoom, keyboard và touch thao tác được.
- [ ] Loading/empty/search-empty/error/read-only/long text được kiểm chứng.
- [ ] Diff không đổi permission/workflow/backend data để phục vụ styling.
- [ ] Chỉ ghi check thực sự đã chạy; phân biệt mockup và browser app thật.

## 23. Mức áp dụng hiện tại và thứ tự chuyển đổi

Đối chiếu code tại main `b01285e0` ngày 2026-11-19; PR đang mở không tự coi là main.

| Hạng mục | Đã có | Khoảng cách tới v2 / việc cần làm |
| --- | --- | --- |
| Foundation v2 | Thêm `ADMIN_UI_FOUNDATION` trong PR contract này | Spec export; chưa tự áp CSS vào trang |
| Page/header/toolbar | `AdminPage.tsx`, `ADMIN_UI` | Adapter còn class cũ; cần responsive padding và line-height/spacing explicit |
| Font | Body dùng Geist; dashboard override Arial | Gỡ override cục bộ khi chuyển cả hai về stack foundation |
| Typography | Có role tokens cơ bản | Eyebrow tracking 0.18em cũ khác chuẩn 0.08em; microBadge đang dùng rộng hơn chuẩn |
| Focus surface | `ADMIN_UI.insightSurface = bg-blue-50`, volume chart | Recipe record summary ở PR #120; chưa có primitive FocusPanel dùng chung |
| Tabs | Shared component, compact CSS, keyboard và completion indicator | Comfortable adapter ở PR #120; dot hiện margin 6px nhưng cần layout căn giữa rõ |
| Domain tone | `ADMIN_DOMAIN_TONE` và signal presentation | Giữ mapping, bỏ palette cục bộ khi chạm vùng |
| Avatar/identity | Avatar/Stack/InlineList | Giữ export; thêm broken-image fallback nếu consumer cần |
| Buttons/input | Class tokens, nhiều domain control riêng | Chuẩn hóa variants/targets; không để height hoặc radius bị global override |
| Form legacy CSS | `.admin-ui form` trong globals.css | Có `!important` ép radius 0, input 42px và đổi gap; phải scope/migrate trước khi nhận v2 compliant |
| Card global CSS | `.card:hover` có lift/shadow phục vụ vùng khác | Admin primitive không dùng generic `.card`; không xóa rule storefront bừa bãi |
| Dialog/popover | App dialog và các floating implementation trong domain | Chưa có wrapper thống nhất đầy đủ cho mọi recipe; cần tái sử dụng focus/draft handling |
| Drawer | Recipe v2 trong tài liệu này | Không tuyên bố đã có shared Drawer API; triển khai wrapper khi migrate consumer |
| Tests | Theo từng domain/consumer hiện có | Cần acceptance cho primitives và reference pages khi migrate runtime |

Thứ tự chuyển đổi: (1) typography/padding adapter và scope CSS legacy;
(2) FocusPanel, tab density và status marker; (3) actions/field/badge;
(4) detail/modal/drawer shell; (5) các page khác khi được sửa.
Mỗi bước có PR giới hạn, kiểm thử consumer đang dùng, không rewrite toàn admin
trong một lượt và không gắn nhãn “đồng nhất” khi mới cập nhật tài liệu.

## 24. Bản đồ reference để triển khai/review

| Cần tham chiếu | File |
| --- | --- |
| Work page, quick create, detail flow | [`PersonalWorkClient.tsx`](../../src/domains/personal-work/ui/PersonalWorkClient.tsx) |
| Work row, metadata, popup trigger | [`PersonalWorkListRow.tsx`](../../src/domains/personal-work/ui/PersonalWorkListRow.tsx) |
| Work spacing và container queries | [`PersonalWorkList.module.css`](../../src/domains/personal-work/ui/PersonalWorkList.module.css) |
| Operations hierarchy, reminders, panes | [`OperationsDashboard.tsx`](../../src/domains/admin-home/ui/OperationsDashboard.tsx) |
| Operations grid, row và chart geometry | [`OperationsDashboard.module.css`](../../src/domains/admin-home/ui/OperationsDashboard.module.css) |
| Volume chart và labels | [`OperationsVolumeChart.tsx`](../../src/domains/admin-home/ui/OperationsVolumeChart.tsx) |
| Media editor tab consumer | [`WatchFormClient.tsx`](../../src/domains/watch/client/WatchFormClient.tsx) |
| Record summary consumer | [`WatchBasicSection.tsx`](../../src/domains/watch/ui/edit/WatchBasicSection.tsx) |
| CSS tab adapter và legacy conflicts | [`globals.css`](../../src/app/globals.css) |

Reference là bằng chứng bố cục và hành vi; foundation/recipe là chuẩn khi reference
còn sai lệch. Không lấy ảnh chụp làm nguồn pixel hoặc status dữ liệu runtime.


## Reports navigation group

Reports is a peer group alongside Business, Storefront and System. Expanded and mobile headings share typography, alignment, dividers and disclosure behavior. In the collapsed rail, one Reports icon opens permitted Overview/Finance/Sales links. Keep rail flyout and expanded disclosure state independent, shortcuts visible, keyboard access, Escape dismissal and focus return.

## Ben media workspace

- The Media entry sits beside Work and Technical in full-page Ben, gated by
  the existing `TASK_VIEW` permission. The list follows the technician workspace:
  white canvas, compact header, one search/stage toolbar and flat thumbnail rows.
- Default to Media Processing. Stages mean Photography, Media Processing, Publish
  and Done; do not relabel a stage as an execution status. Filter/search before
  pagination; show actual result counts, including the full explicit Done archive.
- Watch completion is a count of four independently confirmed sections, not
  approval of the workflow. Do not apply that denominator to Media Post records.
- Open the existing authorized editor with its exact binding and return URL.
  Returning restores the query, stage, page and list scroll. Media from Ben uses
  a full-page shell; its form stays outside assistant chat and retains unsaved
  change guards, per-section completion, and existing transition permissions.
- Keep native 44px search/filter controls, clear empty/loading/error states, and
  an icon fallback for missing or failed images. No decorative metric cards.


## Split workspace and action ownership

Áp dụng cho Vận hành và trình sửa trang chủ website. Geometry dùng chung từ
`ADMIN_UI_FOUNDATION.splitWorkspace` và adapter `AdminSplitWorkspace`: menu 220px
(bao gồm inset phải 16px), gap pane 28px, divider 1px slate-100. Cả hai dùng cùng
hook đo chiều rộng thực của vùng làm việc; dưới 960px chuyển về một cột với
selector native của domain. Không dùng CSS containment vì sẽ giữ sai vị trí
fixed modal. Không ép menu website bỏ checkbox/sắp xếp hoặc menu vận hành thêm
control đó; semantics riêng, geometry chung. Heading menu 14/20px weight 700.

Page title mô tả mục đích; UI Vận hành không hiển thị breadcrumb quản lý Space,
nút tạo Workspace hoặc chia sẻ Space. Model/backend và quyền không bị xóa.
Heading vùng phải đi cùng action nghiệp vụ ở bên phải, gap 8px, cao 40px
(44px coarse pointer); một primary theo khu vực: Tiếp nhận kỹ thuật, Tạo Media
Post hoặc Thêm khoản thu / chi. Quyền tạo giữ từ domain. Không đặt cùng action
ở cả page header và heading vùng phải. Nút tạo chung của index dùng “Tạo việc”.

Dòng tìm kiếm bên dưới chỉ gồm search, Bộ lọc, số kết quả và Làm mới trực tiếp;
không bọc count/refresh bằng “Thêm”. Search co giãn, controls wrap khi hẹp.
Nhãn hiển thị tiếng Việt: Thanh toán, Đã đối soát, Tất cả công việc. Không đổi key,
URL, nguồn count hoặc phép tính nghiệp vụ để dịch nhãn.

Website đặt action Lưu nháp/Xem trước/Xuất bản ở AdminDocumentFooter cuối vùng làm việc vì chúng
áp dụng toàn tài liệu, không phải từng khối. Đây là khác biệt có chủ đích với
hành động theo khu vực của Vận hành. Card/board kỹ thuật chưa được hiện đại hóa
bởi thay đổi layout này; không tuyên bố toàn bộ nội dung mọi domain đã migrate.


### Workspace header and view selector refinement

Trang chủ website dùng AdminPageHeader variant workspace: không eyebrow lặp mục đích,
tiêu đề 24/32px desktop hoặc 20/28px mobile, mô tả 14/20px một câu chỉ dẫn ngắn.
Trạng thái lưu, phiên bản và mốc xuất bản tạo một dòng metadata 12/16px có wrap;
không gộp dirty state với trạng thái xuất bản hoặc bỏ timestamp thực. Khoảng cách
header do page flow sở hữu, không cộng thêm margin-bottom cục bộ.

Bảng/Danh sách là chế độ hiển thị, không là giai đoạn. SpaceFilterBar đặt selector
native cùng hàng search/filter/count/refresh, giữ value/callback và disabled từ
domain. Chỉ hiện khi có ít nhất hai lựa chọn khả dụng; không chiếm một hàng tab
riêng hoặc thay đổi stage khi chỉ chuyển cách hiển thị.


## Page feedback: state, outcome and actionable error

Một cơ chế phản hồi dùng chung cho Website, Vận hành và các trang admin khi migrate:

| Loại | Component / cơ chế | Vị trí / thời gian |
| --- | --- | --- |
| Đang sửa / đang gửi | PageEditingState | Cạnh nhóm hành động liên quan; chỉ có dirty/pending/uploading, clean không hiện “Đã lưu” mặc định |
| Kết quả thành công | useUiMutation.successMessage → AppToastProvider | Toast chung, tạm thời theo provider; chỉ sau khi API xác nhận thành công, không lặp bằng banner trên trang |
| Lỗi cần can thiệp | PageNotice tone error | Inline trước vùng bị ảnh hưởng, role alert; không tự hết giờ, có retry đúng nguồn khi khả dụng |
| Thông tin giới hạn dữ liệu | PageNotice tone info | Inline gần vùng liên quan, role status; giữ khi điều kiện còn đúng |
| Trạng thái nghiệp vụ | Nhãn của domain | Ví dụ Chưa xuất bản/Chờ duyệt; không dùng để xác nhận đã lưu |
| Phiên bản / lịch sử | Disclosure thông tin tài liệu | Chỉ mở khi cần; giữ revision và timestamp thật |

PageNotice là biến thể shared nhẹ, không icon tile/shadow và không CSS thông báo
riêng trong từng page. InlineNotice legacy chưa tự đổi default; migrate từng
consumer có kiểm tra. Màu semantic rose cho lỗi, blue cho thông tin; icon Lucide
16px stroke 1.75; text 14/20px, padding 12px dọc/16px ngang, gap 12px, radius 8px.
Thông báo wrap và action không làm tràn pane. Không che nút thao tác bằng overlay.

useUiMutation giữ mặc định toast lỗi cho consumer cũ. Consumer có lỗi inline
persistent dùng notifyOnError=false và onError để lưu lỗi; không phát hai thông
báo cùng nghĩa. Không nuốt lỗi, không đánh dấu saved/complete để làm UI gọn hơn.
Dirty guard, retry, quyền và chống submit lặp vẫn thuộc logic hiện có.

readUiResponse xử lý phản hồi rỗng, HTML, null và lỗi JSON bằng lời nhắc tiếng Việt;
uiFeedbackMessage chuẩn hóa lỗi mạng/parser. Không đưa exception thô vào UI.
Website tách lỗi tải thư viện ảnh khỏi tải nội dung; retry thư viện chỉ tải thư
viện, không bỏ bản nháp. Retry nội dung cần giữ xác nhận bỏ thay đổi chưa lưu.
Phản hồi lưu thất bại giữ bản nháp và dùng action lưu hiện có để thử lại.

Không thêm hàng trạng thái vào Vận hành chỉ để giống Website. Hai trang dùng cùng
semantics/component khi có feedback, còn trạng thái nghiệp vụ khác nhau là có chủ
đích. Lần migrate này áp dụng Website; không tuyên bố mọi consumer đã chuyển.



### Document commands belong in a footer, not the workspace header

Watch acquisition intake recap reuses `AdminDetailSection`, the shared
`ProgressMetric` summary appearance and `PageNotice`, with commands in
`AdminDocumentFooter` and amounts in `AdminMoney`. Count the same populated
rows sent in the draft payload; exclude untouched blank rows. Show separate
fractions for valid positive purchase prices, sale prices and non-placeholder
titles. A missing-field warning names the original row numbers. Preserve existing
required title/positive-total guards and the draft/approval flow; incomplete
optional per-row prices require a shared confirmation before saving the draft.
These completeness fractions are not an approval or inventory-posting status.


Vùng đầu trang dùng cấu trúc chung: page title → mô tả → split workspace; không
chèn thêm một hàng Lưu nháp/Xem trước/Xuất bản hoặc trạng thái xuất bản giữa
header và hai pane. Website dùng AdminDocumentFooter sau editor trong DOM, nền
trắng, line trên slate-100, padding dọc 12px kèm safe-area. Footer ở normal flow,
hiện khi đến cuối editor; không fixed đè field cuối hoặc phụ thuộc scroll owner
khác nhau của từng admin shell.

Action global của tài liệu căn phải, gap 8px; thông tin xuất bản/phiên bản và
trạng thái dirty/pending ở cùng footer, không xuất hiện ở header. Mobile wrap,
buttons tối thiểu 44px coarse pointer, không ẩn action hay làm tràn body. Thông
báo lỗi theo PageNotice ở vùng bị ảnh hưởng; success theo toast. Domain vẫn giữ
callback, quyền, pending lock, revision và dirty guard như trước. Vận hành không
thêm footer giả khi không có tài liệu đang chỉnh sửa.


### Technical stages and Media row actions

Trong Vận hành, chế độ Danh sách Kỹ thuật dùng stage dưới mục Kỹ thuật ở menu
trái: Đang mở (tổng hợp), Kiểm tra, Chờ xử lý, Đang xử lý, Đã xong. Vùng phải
không lặp dãy stage. Cùng state/callback điều khiển menu desktop và selector
native khi hẹp; đổi stage về trang 1 nhưng giữ query, attention và sort. Chuyển
Bảng/Danh sách giữ lựa chọn danh sách; Bảng vẫn hiện các cột workflow hiện hữu.
Route Kỹ thuật riêng tiếp tục có stage inline khi không có menu Vận hành.
Count dùng cùng công thức, phân biệt tổng server với kết quả lọc trên TI đã tải.
Tiến độ trong list là dòng phụ gọn, không chiếm một khối biểu đồ trong toolbar.

Media chỉ có một control trạng thái/xử lý trong mỗi hàng. Một action dùng
control trực tiếp; nhiều action dùng cùng control với chevron mở các nhãn cụ thể,
không có nút dấu ba chấm cạnh bên. Dùng AdminRowActionMenu ở shared; popup portal
không bị table clipping, hỗ trợ keyboard/Escape/outside/focus return và pending.
Các editor launcher luôn được mount bên ngoài popup để đóng menu không làm mất
editor. Giữ nguyên action keys, binding, quyền, confirmation và dirty guards.


### Compact technical issue list

Header Lỗi / Đồng hồ căn theo tên lỗi, sau thumbnail 48px và gap 12px. Các ô
căn đầu hàng; cột nội dung chia theo tỷ lệ 2.4 / 1.05 / .9 / .8, với độ rộng
tối thiểu cho Xử lý / Thời hạn / Chi phí là 144 / 136 / 120px. Cột thao tác
rộng 164px khi đủ chỗ. Ưu tiên nằm cạnh
tên lỗi, không dạt về mép cột; các nút thao tác cùng chiều rộng. Một preview
hit area phủ identity, còn nút ưu tiên độc lập để không lồng button vào button.


Danh sách TI dùng adapter AdminTechnicalList: hàng phẳng, 5 cột Lỗi / Đồng hồ,
Xử lý, Thời hạn, Chi phí, Thao tác. Identity là lỗi 14/20 semibold, đồng hồ và
mã SR / khu vực / tín hiệu comment ở metadata 12/16. Thumbnail 48px có fallback
khi ảnh thiếu/lỗi. Không lặp nội dung xử lý thành dòng thứ tư hoặc avatar người
cập nhật trong mỗi row; các field dữ liệu vẫn giữ nguyên, xem qua preview và
metadata accessible. Stage và đơn vị nội bộ/vendor chung một cột. Không thêm
badge nền cho mọi metadata. Ưu tiên gấp hiển thị rõ; control ưu tiên thường xuất
hiện qua hover/focus, luôn hiện trên touch/narrow.

Ngày dùng dd/MM/yyyy và timezone sản phẩm. Chi phí căn phải, thiếu là —, zero
vẫn là 0 ₫; giữ phân biệt thực tế / dự kiến và thông tin quá hạn. Một control
thao tác có nhãn: một lựa chọn thực hiện callback hiện hữu; nhiều lựa chọn mở
AdminRowActionMenu gồm mọi lệnh được phép và Xem nhanh. Không có nút … riêng.

Reflow theo chiều rộng list: dưới 920px chuyển row về hai tầng, dưới 520px về
luồng mobile có label hạn / chi phí. Không dùng viewport để ép bảng rộng hơn
pane hoặc thêm thanh cuộn ngang. Containment chỉ ở list không chứa editor;
popup dùng portal, các editor/move dialog hiện hữu ở ngoài vùng này. Menu stage,
query, sort, pagination, load-more, priority và transition approval giữ logic cũ.


### Draggable Operations menu divider

Vận hành dùng opt-in AdminSplitResize cùng geometry của AdminSplitWorkspace.
Không có nút thu gọn: đường phân cách dọc là separator kéo được, mặc định 220px,
menu 200–240px và luôn chừa tối thiểu 600px cho vùng phải khi đủ chiều rộng.
Kéo dưới ngưỡng 120px thu menu về 0; separator vẫn ở mép trái để kéo mở lại.
Nhấp đúp đặt lại mặc định. Lưu riêng độ rộng menu Operations trên browser;
không gộp với state sidebar admin chính hoặc state stage/filter/draft.

Separator hỗ trợ pointer capture và touch, focus bằng Tab, Left/Right đổi 16px,
Home thu gọn và End đặt lại. aria-valuenow/valuetext phản ánh độ rộng thật.
Escape hoặc pointer-cancel trả lại độ rộng trước drag. Mobile/container dưới
960px vẫn dùng selector native; không thêm rail thu gọn trên mobile. Resize chỉ
đổi grid width, không unmount nội dung hoặc dùng containment giữ sai fixed editor.

Theo yêu cầu mới, SpaceViewPage variant workspace không có đường line ngang
giữa title/description và vùng làm việc. Dùng khoảng cách của flow để phân cấp;
đường phân cách dọc kéo menu vẫn được giữ. Default/compact không đổi.


### Blue primary action variant

ADMIN_PRIMARY_ACTION / ADMIN_PRIMARY_ACTION_STYLE dùng foundation.primaryAction:
xanh 2563eb, hover 1d4ed8, pressed 1e40af, chữ trắng. Đây là variant opt-in đã
được chọn cho Danh bạ và CTA vùng Vận hành; không đổi ngầm mọi button legacy.
Giữ geometry contract: cao 40px / coarse 44px, radius 8px, chữ 14/20 semibold,
icon 16px, gap 8px, focus-visible và pending/disabled. Không sao chép kích thước
nhỏ của nút Configure tham chiếu. Nút phụ trung tính, destructive giữ semantic
riêng; không tô xanh tất cả thao tác trong một vùng.


### Raised button finish — explicit design variant

Theo yêu cầu trực tiếp, nút xử lý trong hàng Media/TI dùng lớp nổi nhẹ kiểu
Cloudflare: gradient trắng/xám rất nhẹ, viền rõ, highlight inset và bóng ngoài
1–2px; active đổi gradient và dùng bóng inset để tạo cảm giác nhấn xuống.
Nút primary xanh giữ palette đã chọn và dùng cùng finish. Giá trị nằm một nguồn
ở foundation.buttonSurface và AdminButtonSurface; không copy palette/shadow
vào từng page. Đây là ngoại lệ opt-in cho quy tắc không gradient mặc định,
không áp cho card/row, popover content hoặc mọi control legacy.

Không hover-lift/translate/scale nên hit area và hàng dữ liệu không dịch chuyển.
Focus ring, pending, disabled và target coarse giữ contract hiện hữu. Disabled
bỏ gradient/shadow; trạng thái không có lệnh được phép vẫn là text/badge phẳng,
không render như nút. Không đổi nhãn, quyền, callback mở editor hoặc command.

SpaceViewPage variant workspace có divider 1px slate-100 dưới title/description,
padding-bottom 16px; flow bên ngoài sở hữu khoảng cách 16px tới vùng làm việc.
Đây là phân tách page identity với menu/list, không thêm card, shadow hoặc gradient.
Các variant default/compact giữ hình thức hiện tại.

### Unified Operations pane title and list presentation

Heading vùng làm việc ghép tên khu vực và stage đang chọn bằng dấu –,
ví dụ “Sản xuất Media – Chụp ảnh” hoặc “Thanh toán – Cần đối soát”. Không
lặp stage thành một heading riêng trên bảng; board không ghép stage khi không
có stage selection. Page identity Vận hành và CTA theo khu vực giữ vị trí cũ.

Flow lists trong hub OPERATION dùng chung AdminOperationList: hàng phẳng,
thumbnail 48px, title 14/20 semibold, metadata 12/16, avatar sm, timestamp và
liên kết hoạt động cùng cột, selection/focus và nút phụ trung tính. Thanh toán
giữ các cột đối tượng, loại khoản và số tiền; phương thức dùng label domain,
không đổi tiền tệ, dấu thu/chi, quyền hoặc callback đối soát. Bảng rộng cuộn
ngang trong pane, không làm body tràn. Loading/empty giữ đúng cấu trúc cột.
Các luồng vận chuyển/đơn hàng dùng cùng adapter, giữ command và editor cũ;
workspace index/việc phát sinh chuẩn hóa heading và khoảng cách hàng. Không
tuyên bố đã thiết kế lại board hoặc các modal nghiệp vụ trong phạm vi này.
Các route chuyên biệt ngoài hub tiếp tục dùng presentation hiện hữu.

## Danh bạ workspace

Sidebar chính có một destination Danh bạ. Trong workspace, menu trái liệt kê
Người dùng / Khách hàng / Nhà cung cấp (Vendor) theo quyền đọc hiện hữu; không
đưa Users vào System lần thứ hai. Các URL danh sách cũ giữ nguyên để không phá
bookmark, search, pagination và form hiện hữu. `/admin/directory` đi tới mục đầu
được phép; active state sidebar theo cả workspace và các route danh sách.

Dùng geometry `ADMIN_UI_FOUNDATION.splitWorkspace` và `AdminSplitWorkspace`
đang được áp dụng cho Vận hành / Home ở PR #124: menu 220px gồm inset phải
16px, gap 28px, line slate-100. Đo available width bằng hook chung; dưới 960px,
menu thành native selector cùng các destination. Selector kích hoạt cùng route
link để giữ kiểm tra dirty draft. Không containment hoặc padding page lồng nhau.

Một h1 Danh bạ; heading vùng phải là tên danh sách, action tạo ở cạnh heading,
toolbar tìm kiếm ngay dưới. Danh sách phẳng, count/filter/pagination theo domain;
không thêm card hoặc KPI. Mỗi mục chỉ xuất hiện khi đủ quyền đọc, không suy ra
quyền sửa từ khả năng mở workspace. Không đổi API, role grant hoặc access policy.

Runtime dùng AdminManagementSection và AdminWorkspaceNavigation. Header dùng
variant workspace như Home; menu chọn nền focusSurface như Vận hành. Toolbar
tìm kiếm đơn giản dùng variant phẳng, kết quả/count và Làm mới hiện trực tiếp.
Danh sách có heading cột, nhận diện người dùng bằng AdminUserAvatar, thiếu dữ
liệu dùng dấu —; trên mobile bỏ heading cột và giữ thứ tự đọc từng liên hệ.

Form người dùng dùng inline editor cùng vùng nội dung như khách hàng/nhà cung
cấp để đối chiếu danh sách; không mở drawer legacy. Field/button lấy từ shared
AdminManagement, vai trò dùng checkbox native, không card màu cho từng vai trò.
PageEditingState ở heading form; lỗi lưu ở trong form và giữ dữ liệu, thành công
chỉ toast một lần. Hủy/chuyển route/chọn bản ghi khác kiểm tra dirty draft trước.
API, role grant và semantics lưu không thay đổi. Trang quản lý vai trò riêng
không thuộc phạm vi chuẩn hóa này.


### Directory refresh, sidebar hierarchy and primary buttons

Danh bạ dùng cùng split/resize primitive với Vận hành, với key độ rộng riêng;
menu Nhóm liên hệ và stage/route selection không mất state khi kéo. Không đặt
line ngang giữa title/description và nội dung. Heading section 14/20 bold,
row identity 14/20 semibold, metadata 12/16; font stack có fallback khi biến
Geist chưa có để shorthand font không vô hiệu hóa size/weight. Cột thao tác
rộng 72px thống nhất giữa header/row, không lấy auto-width khác nhau từng hàng.
Email và vai trò dài giữ đầy đủ trong dữ liệu/DOM/title và form sửa, hiển thị
gọn trong list. Reflow theo list container; không lấy viewport để đo pane.

Sidebar chỉ có một entry Sản phẩm với Đồng hồ / Phụ kiện bên trong; rail mở
flyout, expanded/mobile dùng disclosure cùng primitive Báo cáo. Lọc từng child
bằng quyền route hiện hữu, kể cả tài khoản chỉ có quyền xem phụ kiện. Bỏ hai
shortcut Sales / Kỹ thuật khỏi sidebar; không xóa route, workflow hay đổi quyền.

ADMIN_PRIMARY_ACTION / STYLE là variant dùng chung từ foundation.primaryAction,
xanh 2563eb với hover/pressed tương ứng, chữ trắng; áp vào nút primary của
AdminManagement và CTA Vận hành. Giữ 40px desktop / 44px coarse, radius 8px,
14/20 semibold, icon 16px và focus/pending/disabled. Nút phụ trung tính;
destructive giữ semantic riêng. Không dùng kích thước nhỏ của nút Configure
tham chiếu, không tuyên bố mọi button legacy đã migrate.


### Raised button finish — explicit design variant

Theo yêu cầu trực tiếp, nút xử lý trong hàng Media/TI dùng lớp nổi nhẹ kiểu
Cloudflare: gradient trắng/xám rất nhẹ, viền rõ, highlight inset và bóng ngoài
1–2px; active đổi gradient và dùng bóng inset để tạo cảm giác nhấn xuống.
Nút primary xanh giữ palette đã chọn và dùng cùng finish. Giá trị nằm một nguồn
ở foundation.buttonSurface và AdminButtonSurface; không copy palette/shadow
vào từng page. Đây là ngoại lệ opt-in cho quy tắc không gradient mặc định,
không áp cho card/row, popover content hoặc mọi control legacy.

Không hover-lift/translate/scale nên hit area và hàng dữ liệu không dịch chuyển.
Focus ring, pending, disabled và target coarse giữ contract hiện hữu. Disabled
bỏ gradient/shadow; trạng thái không có lệnh được phép vẫn là text/badge phẳng,
không render như nút. Không đổi nhãn, quyền, callback mở editor hoặc command.

### Lịch sử đơn của khách hàng

Danh sách khách có hai cột Số đơn và Tổng giá trị; không xổ lịch sử ngay trên hàng.
Số đơn mở AdminContentDialog xem nhanh; cuối hàng dùng AdminRowActionMenu với
Sửa (theo quyền) và Xem chi tiết. Trang chi tiết dùng AdminDetailPage grouped,
header/section chung với Watch và Order, hiển thị đầy đủ thông tin liên hệ và lịch sử đơn.
Không bọc từng đơn trong card. Tải khi mở, 10 đơn/trang,
khung danh sách cuộn có giới hạn chiều cao. Số đơn tính toàn bộ lịch sử liên kết,
gồm nháp và đã hủy; hiển thị riêng số hoàn tất/đã hủy để không hiểu nhầm là số lần mua.
Mỗi đơn có mã, ngày, trạng thái, giá trị và tối đa 5 dòng sản phẩm/dịch vụ
(tên, SKU, số lượng, giá chốt, thành tiền); link đơn mở đủ chi tiết.
Tổng giá trị cộng Order.subtotal cùng phạm vi với số đơn, không phải doanh thu hay tiền đã thu.
Chỉ liên kết bằng customerId; không suy đoán từ tên/điện thoại.
Cần đồng thời CUSTOMER_VIEW và ORDER_VIEW (hoặc ADMIN); không gửi số đơn hay chi tiết
cho người chỉ được xem liên hệ; tổng giá trị cũng tuân cùng quyền. Trang chi tiết
liên hệ vẫn đọc được với CUSTOMER_VIEW. Số 0 thật và lỗi tải phải phân biệt.

Menu trạng thái danh bạ nằm bên trái, lồng dưới nhóm đang chọn, dùng
AdminWorkspaceViewNavigation như các danh sách nghiệp vụ: khách hàng có Tất cả /
Chưa hoàn tất / Đã hoàn tất; nhà cung cấp có Tất cả / Chưa thanh toán / Đã thanh toán.
Badge đếm liên hệ có ít nhất một giao dịch tương ứng, theo tìm kiếm, độc lập trang
đang xem. Một liên hệ có giao dịch ở hai trạng thái có thể xuất hiện ở cả hai mục.
Số đơn, tổng giá trị và modal xem nhanh cùng theo mục đã chọn. Đơn hủy chỉ ở Tất cả.
Sắp xếp Ít đơn trước / Nhiều đơn trước là control riêng trên toolbar, dùng
AdminIconSelect; sắp xếp trên toàn bộ kết quả trước phân trang, không chỉ 30 hàng.

Nhà cung cấp dùng cùng cột, row menu, dialog và trang chi tiết như khách hàng.
Giao dịch gồm phiếu nhập, các đầu việc kỹ thuật liên kết nhà cung cấp, và dịch vụ
cũ không có đầu việc kỹ thuật; không đếm lại yêu cầu dịch vụ cha của đầu việc.
Đã thanh toán cần tổng phải trả dương và các payment đúng owner/type/hướng/currency
được ghi nhận PAID/COLLECTED đủ số tiền. Thanh toán một phần và giá trị thực tế chưa
xác định vẫn nằm ở Chưa thanh toán. Không cộng các loại tiền khác nhau thành VND.
Quyền đọc owner và quyền xem thanh toán owner phải cùng có; dữ liệu owner không
được phép không góp vào đếm/tổng. Ngân hàng/tài khoản chỉ gửi cho người có quyền
đọc tài chính; ghi chú nội bộ nhà cung cấp chỉ gửi cho người có quyền quản lý.

## Shared buttons across admin — 2026-11-20

All admin routes, their reachable shared controls, forms, dialogs, drawers and
portal menus use `AdminButton`, `AdminLinkAction` (Next navigation),
`AdminAnchorAction` (native anchors) or an adapter backed by them.
`AsyncActionButton` retains pending, disabled, spinner and pending label behavior;
form `Button` and `AdminManagementButton` map their existing semantic variants.
Import native primitives from `@/domains/shared/ui/admin-design-contract`; import
`AdminLinkAction` from `@/domains/shared/ui/admin-design-contract/AdminLinkAction`.
The separate Next.js entry keeps router code out of native button consumers.

`AdminButtonProvider` wraps the admin providers, so the same appearance follows
React portals. Shared controls outside that provider retain their public UI.
Storefront is outside this migration. The provider does not supply callbacks,
permissions, confirmation, mutation, navigation or form behavior.

| Variant | Purpose |
| --- | --- |
| primary | Main action: blue surface, subtle top highlight and lower shadow |
| secondary | Supporting action: flat neutral surface, no gradient or shadow |
| quiet | Repeated row actions, search, refresh, reorder and preview: transparent surface, compact target, subtle hover |
| danger | Destructive action: rose surface, existing confirmation unchanged |
| contextual | Tabs, navigation, calendar/content cells, image choices, menu items, text/close controls; retain their local semantic layout and selection states |

Use `density="compact"` for 32px list controls, default 40px for forms/toolbars;
coarse pointer action targets are at least 44px. `iconOnly` gives a square target
and requires an accessible label. `AdminDisclosureSummary` keeps native
`details/summary` behavior and the flat disclosure variant. Passive statuses stay
flat. A control containing a record/image is not a raised action card.

Tokens belong to `ADMIN_UI_FOUNDATION` and `ADMIN_BUTTON_SURFACE_STYLE`; no new
page-local gradient/shadow recipes. Shared CSS owns action typography, border,
radius and finish; legacy layout classes remain during this mechanical migration.
Inline presentation colors cannot override action variants. Explicit contextual
variants preserve domain geometry and selection semantics. Hover darkens softly;
press uses an inset shadow, with no vertical movement. Focus-visible has a 2px
blue ring. Disabled/pending removes the raised finish and prevents duplicate
submission through the existing disabled logic. Preserve native `type` defaults,
formAction, refs, callbacks and ARIA attributes.

Run `npm run check:admin-buttons` to traverse admin imports, reject native button
or summary controls outside the primitive, and check client directive placement.
New adapters must be backed by these primitives. This migration standardizes
controls; it does not claim that every legacy page layout meets all v2 recipes.

### Hàng tiêu đề trong workspace có menu trái

Dùng `AdminWorkspaceHeading` cho tiêu đề cả hai pane và
`AdminWorkspaceHeadingRow` cho hàng tiêu đề có thao tác. Chiều cao tối thiểu
lấy từ control foundation (40 px, 44 px trên thiết bị cảm ứng), kể cả khi
không có nút hoặc người dùng không có quyền tạo. Tiêu đề giữ vị trí trong
hàng đầu khi các nút xuống dòng; không căn giữa theo tổng chiều cao nhóm nút.
Font, cỡ chữ và line-height lấy từ sectionTitle trong foundation.
Áp dụng cho các khu vực/giai đoạn Vận hành, nhóm Danh bạ và các khối trang chủ website.

### Quiet controls correction — 2026-11-20

Không áp raised finish đại trà. `secondary` dùng viền phẳng, không gradient/bóng.
`quiet` dành cho thao tác lặp trong hàng và công cụ tra cứu/làm mới, mặc định
32 px, cảm ứng 44 px. Trạng thái có thể bấm dùng contextual để giữ bố cục badge;
không có hiệu ứng nâng icon. Điều hướng/liên kết giữ kiểu phẳng. Primary/danger
chỉ dành cho lệnh cần nhấn mạnh. Dùng `iconOnly` tường minh; không suy luận từ
CSS `svg:only-child` vì selector này bỏ qua text node, làm nút icon + chữ co vuông.
Quy tắc này thay thế phần raised mặc định cho supporting/row controls phía trên.

Toolbar workspace dùng `AdminRefreshAction`: chỉ icon refresh, nền trong suốt,
nhãn truy cập/tooltip và trạng thái đang tải. Bộ chuyển Bảng/Danh sách dùng
`AdminIconViewSwitch`: hai icon phẳng với aria-pressed và nền xanh nhạt cho lựa
chọn hiện tại; không có card, bóng hoặc dropdown khi có đủ icon cho các lựa chọn.

Bộ lọc toolbar chỉ hiển thị icon phẳng (32 px desktop, 44 px cảm ứng),
chấm nhỏ báo bộ lọc đang áp dụng/nhắc chưa đọc; số lượng nằm trong tooltip
và accessible label. Giữ native details/summary, focus ring và đóng khi bấm ngoài.
Identity mở xem nhanh trong danh sách TI dùng contextual, không dùng secondary.

Danh sách TI trong Vận hành không có hàng dropdown riêng: Mức chú ý và lịch sử
đã xong nằm trong bộ lọc chung; sắp xếp dùng `AdminIconSelect` trên toolbar.
Icon select dùng native select, tooltip mô tả giá trị và chấm báo khác mặc định.


### Role and permission workspace

“Tạo vai trò” nằm trong cụm thao tác của pane nội dung, cùng hàng “Thông tin
vai trò” và “Lưu vai trò”, không ở tiêu đề trang hoặc trong danh sách vai trò.
Lưu là primary; Tạo dùng quiet có icon cộng, không tạo hai cụm CTA cạnh tranh.
Không là mục chọn/toggle hay lựa chọn tạo mới trong select mobile. Menu chỉ
liệt kê vai trò hiện có; “Vai trò mới” là placeholder trạng thái khi đang tạo.
Cùng một cụm thao tác áp dụng cho desktop và mobile.

Vai trò & quyền truy cập dùng AdminManagementPage, heading và control chung.
Canvas trắng, không hero/icon tile hoặc line ngang dưới page title. Menu vai trò
bên trái dùng cùng split geometry và separator kéo được; pane nội dung giữ mount
khi resize. Khi hẹp dùng selector native với cùng guard chuyển vai trò. Tên vai
trò dài giới hạn hai dòng trong menu; tên đầy đủ giữ trong DOM và field chỉnh sửa.

Quyền là các hàng checkbox phẳng, nhóm theo catalog hiện có. Mô tả là nhãn chính
14/20; mã quyền 12/16 chỉ hiện qua “Hiện mã quyền”, nhưng luôn tìm được bằng mã.
Không tô card tím cho từng quyền đã chọn. Tìm theo mô tả, mã hoặc nhóm; chọn nhóm
khi có query chỉ thay đổi những kết quả đang hiển thị, không đụng quyền bị ẩn.
Đếm tổng quyền độc lập với kết quả tìm kiếm. Không thay đổi implication, grant,
USER_MANAGE hoặc policy API trong migration trình bày này.

Dirty guard giữ bản sửa khi đổi vai trò, tạo mới hoặc rời trang. Bỏ chọn rồi chọn
lại cùng tập quyền trả về clean bất kể thứ tự ID. Lưu có single-flight, khóa editor
và chọn vai trò khi pending; lỗi inline giữ draft, thành công toast một lần sau
phản hồi server hợp lệ. ADMIN giữ quy tắc khóa tên hiện hữu; không bổ sung luật
cấp quyền hoặc quyền mặc định mới.

Ưu tiên TI: tia sét 14px, màu critical khi gấp; bỏ chữ và nền badge. Tên accessible,
pressed/busy/disabled và tooltip giải thích giữ nguyên. Hit area desktop 24px và
coarse 44px; icon gấp luôn hiện, thường hiện qua hover/focus/touch như trước.

### Operations home: navigation summaries stay flat

Reminder links, queue-stage counts and queue-warning links use the shared
`AdminLinkAction` contextual variant with text-link presentation, never the
secondary button surface. These are navigation summaries, so they retain their
existing href, accessible labels, focus treatment and 44px coarse-pointer target.
Warning counts are plain emphasized text without a second badge inside the link.
The completion trend is a flat section; the chart remains the focus surface.
The shared dimensional button treatment applies to actual action controls, not
to every clickable number or metadata item on the dashboard.

### Vận hành — shared workspace cho mua bán và nghiệp vụ

Thanh chính dùng một mục Vận hành cho cả mua bán và vận hành. Người có TASK_VIEW
đi thẳng tới `/admin/coordination/operation`; người chỉ có quyền mua bán đi thẳng
tới nhóm mua bán đầu tiên được phép. `/admin/trading` vẫn mở nhóm mua bán có quyền;
các URL hiện có
`/admin/acquisitions` và `/admin/orders`, màn hình chi tiết và thao tác nghiệp vụ
được giữ nguyên. Menu hiện active cho cả các route con.

Trang danh sách dùng AdminManagementPage, AdminWorkspaceNavigation,
AdminSplitWorkspace và AdminSplitResize: shell giữ một title Vận hành, nhóm bên trái
và nội dung bên phải; các nhóm dùng chung độ rộng `admin:operations:menu-width:v1`.
Nhóm Trạng thái bên trái dùng chính query status/view hiện có, không lặp
select trạng thái ở toolbar phải. Đổi trạng thái giữ tìm kiếm, vendor và
sắp xếp, bỏ phân trang/focus và bộ lọc tiến độ phụ thuộc trạng thái đơn hàng.
Màn hình hẹp dùng native select theo shared contract. Không thêm nút thu gọn
hoặc đường ngang giữa page title và nội dung. Heading nhóm phải và tạo mới
dùng AdminWorkspaceHeadingRow và shared primary action; không bọc card.
Navigation entries dùng đúng các quyền đọc Phiếu nhập/Đơn hàng hiện có,
không thay quyền API, quy tắc duyệt, thanh toán, giao nhận hoặc lưu dữ liệu.
Vận chuyển dùng Truck trong operationalDomainPresentation để mọi consumer
nhận cùng icon, không dùng Workflow của Vận hành.

### Sản phẩm, Báo cáo và shared route workspace

Thanh chính hiển thị một link Sản phẩm và một link Báo cáo, không mở submenu
ở thanh chính hay icon rail. Các route con vẫn active mục cha.
Sản phẩm dùng Đồng hồ/Phụ kiện trong menu trái; Báo cáo dùng Tổng quan,
Tài chính, Bán hàng & truy cập. Landing chọn route đầu tiên có quyền đọc.
Tài chính giữ điều kiện AND của REPORT_FINANCE_VIEW, PRODUCT_COST_VIEW và
PAYMENT_VIEW_ALL; không suy ra quyền tài chính từ các quyền báo cáo khác.

AdminRouteWorkspace là shell dùng chung cho Sản phẩm, Báo cáo và các danh sách Vận hành.
Shell tái sử dụng AdminManagementPage, AdminWorkspaceNavigation,
AdminSplitWorkspace và AdminSplitResize; không có CSS recipe riêng.
Mỗi khu vực lưu độ rộng độc lập (admin:products:menu-width:v1,
admin:reports:menu-width:v1, admin:operations:menu-width:v1).
Một h1 cho khu vực; heading nội dung là AdminWorkspaceHeading.
BusinessListPageHeader có variant embedded để bỏ hero/card/icon tile và
dùng heading row chung, vẫn giữ nguyên các action/callback hiện có.
Nội dung embedded bỏ padding trang lồng; native select ở màn hình hẹp
và dirty guard của link không bị thay bằng router shortcut.
URL danh sách, filter, detail/create và các quyền route/API cũ giữ nguyên.
Các component báo cáo giữ chế độ standalone mặc định cho UI-test/consumer
khác; chỉ route báo cáo chính bật embedded. Không viết lại công thức,
projection, nội dung thống kê hoặc nghiệp vụ khi đổi navigation shell.

### Wide watch list and temporary navigation collapse

AdminRouteWorkspace có icon thu/mở ngay đường phân cách hai pane khi đủ rộng.
Khi thu, icon ở dải mỏng bên trái nội dung; không đưa vào cụm hành động tiêu đề. Dùng cùng
resize state, nhớ lựa chọn và độ rộng trước khi thu; không remount pane nội dung,
không đổi query, bộ lọc, selection hoặc phân trang. Khi menu đã thu, nội dung
nhận toàn bộ chiều rộng; nút mở lại luôn có nhãn và focus. Mobile giữ select.

Danh sách Đồng hồ dùng một cột Tình trạng gồm ba dòng Bán / Media / Kỹ thuật,
icon 14px và nhãn ngắn; Media/Kỹ thuật giữ callback xem nhanh hiện hữu. Chi tiết
phụ nằm trong title accessible, hiển thị storefront cạnh identity. Không ẩn trạng
thái dựa vào viewport. Ảnh 48px có fallback, tên 14/20, metadata 12/16, tiền có ₫.
Ngày tạo/cập nhật chung một cột; hoạt động và menu dòng giữ nguyên. Header sentence
case, hàng phẳng, không card/gradient/shadow; bảng rộng chỉ cuộn trong pane.

### System — flat main navigation

System là một link trên thanh chính, không còn group accordion Channels/Activity.
Landing /admin/system mở mục đầu tiên có quyền. Channels và Activity giữ URL
cũ, SYSTEM_JOB_VIEW và ACTIVITY_READ tương ứng, không suy ra quyền ghi từ
quyền điều hướng. Các guard route, server action, filter và query cũ giữ nguyên.
Users tiếp tục ở Danh bạ, không lặp trong System.

Hai màn hình dùng AdminRouteWorkspace với menu trái Khu vực hệ thống, độ rộng
lưu riêng admin:system:menu-width:v1, native select ở màn hình hẹp và cùng
cơ chế kéo vách ngăn. Một h1 System; heading nội dung dùng shared section
heading, bỏ padding trang lồng. Activity có embedded mode, standalone vẫn giữ
hành vi cũ. Không thay cấu hình kênh, dispatch, refresh token hay dữ liệu log
khi thay navigation. Resize không remount nội dung form Channels.

### Main sidebar — flat route list

Thanh chính là một danh sách route phẳng: không heading Business/Storefront,
không accordion, không submenu, không thụt lề theo nhóm. Mọi mục cùng cấp,
thứ tự và biểu tượng nhất quán ở desktop rail, desktop mở rộng và mobile.
Sản phẩm, Vận hành, Danh bạ, Báo cáo và System tiếp tục có
navigation nội bộ trong workspace, không chuyển mục con trở lại sidebar.
Thư viện ảnh website không còn là mục ở thanh chính. URL, dữ liệu media,
quyền và các đường truy cập từ tính năng website không bị xóa; route media
vẫn thuộc mục Trang chủ website khi xác định active route.
Giữ đúng từng điều kiện quyền hiện có, ADMIN bypass, tooltip/focus cho rail
và đóng menu mobile khi điều hướng. Không dùng state nhóm hoặc flyout
để khôi phục phân tầng trên thanh chính.

### Dây đồng hồ — inventory list

Mục /admin/straps trong Sản phẩm và heading danh sách dùng tên Dây đồng hồ.
Giữ route, ACCESSORY_VIEW, projection và luồng danh mục/đặt hàng/chi tiết cũ.

Danh sách dùng shared flat BusinessListFilterBar, shared list foundation và
heading/action row trong product workspace. Không bọc bảng bằng card bo góc,
không có icon tile/KPI trang trí. Tổng biến thể và số chiếc tồn là metadata
gọn; tồn chỉ cộng inventoryPolicy STOCKED, không suy đoán NON_STOCK thành 0.

Bảng gồm tên dây (SKU, hãng, loại dây/da, màu), kích thước càng/khóa,
nguồn, tồn kho căn phải và tình trạng. Không hiển thị mũi tên giữa kích thước
biết và khóa chưa biết; null khóa ghi Chưa rõ cỡ khóa, thiếu SKU ghi Chưa có SKU.
Trạng thái gắn đồng hồ ưu tiên như projection cũ, link đồng hồ tách riêng
khỏi link chi tiết dây. Không thêm mutation khi click hàng.

Đủ sáu bộ lọc cũ trong shared filter panel: loại dây, kích thước, trạng thái,
loại da, nguồn và màu; tìm kiếm thêm normalization tiếng Việt không dấu.
Áp dụng bằng Enter hoặc nút Áp dụng; xóa field/tất cả có phản hồi danh sách.
Luôn có số kết quả và empty state riêng cho danh sách rỗng/kết quả lọc rỗng.
Khi pane dưới 680px, hàng chuyển sang cặp label/value theo thứ tự đọc,
không giữ bảng tối thiểu 1120px hoặc đẩy cả trang tràn ngang.

### Split workspace — pre-paint initialization

Khi remount do chuyển route (ví dụ Phiếu nhập ↔ Đơn hàng), shared split hooks
đo available width và khôi phục độ rộng/trạng thái menu trong layout effects,
trước lần paint của client commit. Không chờ passive effect rồi đổi native
select toàn chiều ngang sang menu trái, hoặc đổi từ độ rộng mặc định sang
độ rộng đã lưu sau khi nội dung đã hiện.
Giữ ResizeObserver cho thay đổi kích thước về sau, ngưỡng native select,
storage key riêng từng khu vực và giới hạn pane theo available width.
Nếu browser chặn localStorage, dùng mặc định và vẫn đo mode trước paint.
Không thêm viewport guess vào server render hoặc thay query/filter để sửa
layout. Test lifecycle giữ passive effects chưa chạy để xác nhận mode và
saved width đã sẵn sàng; browser regression giữ các hành vi resize/navigation.

### Shared sidebar filter groups

Mục chọn trong navigation workspace dùng typography.navigation 13px/20px,
nhóm lọc compact dùng heading 12px/16px, weight 600. Body danh sách/form vẫn
14px; touch target giữ ít nhất 44px, không thu nhỏ target theo chữ.

AdminWorkspaceFilters cung cấp filter slot và AdminWorkspaceFilter cho tiêu chí
có state local. Consumer giữ state và callback; portal chỉ đặt control trong
sidebar của AdminRouteWorkspace, không remount danh sách khi attach slot,
resize hoặc thu/mở pane. Màn hình hẹp dùng native select với cùng giá trị.
AdminWorkspaceNavigation compact dùng cho tiêu chí điều hướng bằng URL.

Các surface hiện áp dụng: trạng thái Phiếu nhập/Đơn hàng, tình trạng bán
Đồng hồ (saleStatus), trạng thái Dây đồng hồ, kỳ báo cáo Tài chính và khoảng
thời gian Activity. Operation stages giữ callback riêng, cùng cỡ chữ 13px.
Bỏ select trùng ở nội dung bên phải khi sidebar host hiện diện; các consumer
standalone giữ control cũ. Activity giữ period trong hidden input của form GET,
đổi kỳ giữ query/actor và reset page. Watch dùng pushParams/loadList hiện có,
giữ các query khác và reset page 1 khi đổi saleStatus. Không tạo trạng thái
nghiệp vụ giả cho trang không có tiêu chí tương ứng; trang như vậy vẫn có
menu điều hướng nhỏ gọn chung. Không đổi API, permission hoặc công thức báo cáo.


### Mua bán — danh sách phẳng và trạng thái trong menu

Trong Vận hành, trạng thái/giai đoạn nằm ngay dưới mục khu vực đang chọn,
không tách thành nhóm ngang cấp bên ngoài menu. Các danh sách mua bán dùng selectedNavigation
của shared workspace; chỉ có một bản điều hướng trạng thái tại mỗi breakpoint.
Desktop thụt một cấp với line nhẹ; màn hình hẹp giữ native select và nhãn đầy đủ.
Giữ callback, query, quyền, reset page và các route cũ.

Phiếu nhập/Đơn hàng dùng AdminBusinessTable với foundation của danh sách chung:
nền trắng, hàng phẳng, heading sentence case, font 14/20 và metadata 12/16.
Không card bao bảng, shadow, icon tile hoặc đồ họa hành trình trong ô trạng thái.
Bộ lọc dùng BusinessListFilterBar flat; thanh chọn nhiều dòng phẳng, giữ hành động
nghiệp vụ hiện có. Phân trang và menu dòng dùng icon có tên accessible.

Ảnh đầu dòng 48px dùng AdminListThumbnail, có fallback khi thiếu/lỗi ảnh; số sản
phẩm và xem nhanh đầy đủ vẫn giữ. Ngày dùng AdminListDateTime hai dòng, full year
và timezone Asia/Ho_Chi_Minh. Tiền giữ formatter vi-VN, đơn vị ₫ cho VND.
Payment/Acquisition/Shipment signals có variant inline opt-in, giữ cách tính và
mapping trạng thái hiện có; các consumer chưa chuyển vẫn dùng variant mặc định.
Giữ cột tài chính theo quyền, điều kiện chọn dòng/duyệt, menu và payload cũ.
Bảng rộng chỉ cuộn trong pane; không đẩy cả trang tràn ngang.


### Menu khu vực — độ rộng gọn dùng chung

Menu khu vực mặc định 220px (gồm inset), giới hạn kéo trong 200–240px khi mở.
Không tự nở theo tên mục hoặc số lượng trạng thái. Tên dài xuống dòng trong pane;
không thu font để ép chữ. Giá trị 280–400px đã lưu trước đây nằm ngoài giới hạn
mới nên dùng lại mặc định 220px; vẫn giữ trạng thái thu gọn 0px và các lựa chọn
200–240px hợp lệ. Mũi tên thu/mở, phím điều chỉnh, native select trên màn hình
hẹp và state nội dung được giữ nguyên. Quy tắc áp dụng qua shared foundation,
không đặt width riêng ở từng workspace.


### Đơn hàng — giao hàng compact

ShipmentLiveRouteSignal compact dùng một hàng icon 16px + nhãn 12/20 cho tất cả
trạng thái, kể cả không giao và đã hủy. Không đường hành trình rời, card, nền icon,
gradient hoặc bóng. Xe dịch nhẹ tối đa 3px một lần trong 800ms khi đang giao/
đang hoàn; không loop hoặc tạo chiều cao hàng riêng. Các trạng thái khác đứng yên.
Giữ mapping nghiệp vụ cũ, nhãn accessible và prefers-reduced-motion (tắt animation).


### Đơn hàng — khôi phục hành trình giao hàng

Theo lựa chọn giao diện mới nhất, danh sách Đơn hàng dùng lại ShipmentLiveRouteSignal
mặc định: thanh tiến độ, marker xe/kiện hàng và điểm hoàn tất như thiết kế ban đầu.
Đường hành trình rộng 112px, cao 28px; nhãn 12/16 bên dưới. Giữ nguyên mapping
trạng thái và cách chuyển tiếp; không thay bằng tín hiệu compact icon–nhãn.


Danh sách Đơn hàng dùng progress không có nhãn chữ thường trực. Không giao hàng,
đã hủy và hoàn hàng dùng icon nhỏ không badge; trạng thái tiến độ giữ thanh hành
trình cũ. Mỗi tín hiệu có title, aria-label và keyboard focus để đọc trạng thái;
focus hiển thị tên, giảm chuyển động tắt transition. Không bỏ ý nghĩa trạng thái
khỏi accessibility tree hoặc thay mapping dữ liệu.


### Tiền và số đếm trạng thái Mua bán

AdminMoney là nội dung đọc thuần: số tabular, currency nhỏ cùng baseline, căn phải;
không button/link, viền, nền hoặc bóng. PaymentAmountSummary inline dùng tổng
14/20 weight 500; dư nợ 12/16 màu attention. Khi dư nợ bằng tổng, chỉ ghi Chưa thu/
Chưa trả, không lặp số tiền. Thanh toán một phần giữ số Còn thu/Còn trả đầy đủ.
Không thay số học, đơn vị, quyền xem hoặc trạng thái đã hủy.

Số tiền Thanh toán vận hành không còn kích hoạt đối soát. Icon cuối dòng mở đối
soát nếu stage còn hiệu lực; stage xong vẫn xem nhanh. Chặn bubble để không mở
đồng thời preview và đối soát. Mở form không tự xác nhận thu/chi.

Trạng thái Mua bán có số đếm căn phải, không badge. Đơn hàng dùng counts hiện có;
Phiếu nhập tổng hợp ProjectionRecord cùng version, search/vendor/type/audience và
scope quyền, bỏ riêng status/view và phân trang khi đếm. Không đếm từ trang đang
hiển thị; thiếu counts không bịa số 0. Mobile select giữ số đếm trong nhãn option.



### Badge trạng thái thanh toán — chuẩn dùng chung

Cập nhật 08/12/2026: khi dùng badge, Đã thanh toán/Đã quyết toán vẫn giữ
nền emerald nhạt như các badge thanh toán khác; không áp dụng quy tắc completed
thành chữ xám lên biến thể này. Danh sách chọn variant="dot" vẫn giữ hoàn tất
trung tính. Cột Bán hàng của Đồng hồ dùng VisualStatusSignal variant="badge"
cho tất cả trạng thái, cùng kích thước 12/16px, padding 4px 8px, radius 6px;
Chưa bán (kể cả đang chuẩn bị) xám slate như Chưa chốt giá trị, Giữ hàng amber,
Đã bán emerald, Ký gửi xanh dương. Đây là
ngoại lệ có chủ đích cho nhận diện thanh toán/bán hàng, không đổi Media/Kỹ thuật.

Danh sách Đơn hàng và Phiếu nhập chọn badge cho cột Thanh toán giống modal
nhà cung cấp. Bán hàng ở danh sách, chi tiết và header chỉnh sửa Watch dùng
chung WatchSaleStatusBadge; không dùng nhãn nhị phân khiến Giữ hàng thành
Chưa bán, không lặp lại một dòng trạng thái tương đương dưới badge.

Badge nghiệp vụ chỉ dùng cho thanh toán, bán hàng và trạng thái trực tiếp ảnh hưởng
khả năng bán/giữ hàng. Tình trạng phiếu nhập (Nháp/Đã nhập kho/Đã hủy) là vòng đời
chứng từ: giữ các biến thể dot/inline/default cũ, không đổi thành badge. Ký gửi chỉ
ACTIVE/SOLD/SETTLED dùng badge vì biểu thị đang bán/chờ quyết toán/đã quyết toán;
Nháp/Đã hủy/Đã trả lại dùng kiểu dot trung tính cũ. Đơn hàng giữ badge cho trạng thái
giữ hàng/bán hàng; Đã hủy trở lại text/dot. Media/Kỹ thuật/vận chuyển không đổi.
Trong danh bạ khách hàng/NCC, trạng thái còn phải xử lý dùng một màu xanh dương
(kể cả chưa thanh toán, thanh toán một phần, cần đối chiếu và chưa chốt giá trị).
Trạng thái đã xong vẫn là text trung tính, không chấm; không áp dụng palette badge
thanh toán chi tiết lên cột tóm tắt danh bạ. Không đổi ý nghĩa, số liệu hay quyền.

Trạng thái thanh toán ở danh sách Đơn hàng, Phiếu nhập và lịch sử nhà cung cấp
(xem nhanh lẫn chi tiết) dùng `PaymentStatusSignal variant="badge"`. Đây cũng là
mặc định cho các consumer còn truyền `inline`/`default`: không duy trì hình thức
icon–chữ hoặc vòng tiến độ riêng cho cùng trạng thái. Component dùng biến thể
`badge` của `VisualStatusSignal`; không dựng badge và palette riêng tại trang.

Badge chỉ có chữ, không icon/dot; chữ 12/16px weight 600, padding 4px 8px,
min-height 24px, radius 6px. Nền nhạt, chữ đậm theo semantic; không pill,
shadow, gradient, viền/ring hoặc animation. Giữ một dòng, bảng nhỏ cuộn ngang
trong viewport của bảng thay vì giảm cỡ chữ hoặc cắt mất ý nghĩa trạng thái.

- Đã thanh toán / Đã quyết toán: emerald-50 / emerald-700.
- Thanh toán một phần: violet-50 / violet-700, nhãn `Đã trả N%` khi biết tỷ lệ;
  chưa đủ dữ liệu tỷ lệ giữ `Thanh toán một phần`.
- Chưa thanh toán: orange-50 / orange-700.
- Đã hủy: rose-50 / rose-700.
- Nháp, Chưa chốt giá trị, Cần đối chiếu, Chưa phát sinh, Đã trả lại:
  slate-100 / slate-700, giữ nhãn phân biệt từng trường hợp.

Domain cung cấp `displayState` khi đã có kết luận từ nguồn dữ liệu; shared
component sở hữu nhãn, màu và kích thước. Không suy diễn số tiền chưa biết hoặc
zero thành đã thanh toán; zero đã quyết toán chỉ hiển thị hoàn tất khi nguồn
xác nhận. Không đổi số học, quyền xem, công nợ hay trạng thái nghiệp vụ. Trạng thái
đơn hàng, giao hàng và vòng đời của một lệnh thanh toán (nháp/đang đối soát…)
là khái niệm riêng, không đổi chúng thành paid/unpaid để đồng nhất hình thức.

### Thanh toán — Cần thu / Cần chi

Menu tách Cần thu (UNPAID + direction IN), Cần chi (UNPAID + OUT) và Đã đối soát.
Đây là hai trạng thái danh sách trên cùng workflow đối soát, không tạo/sửa payment
hoặc chuyển workspace khi chỉ đổi menu. URL giữ flowStage=payment-review cùng
flowPaymentDirection IN/OUT, reset về trang 1; link review cũ mặc định Cần thu.
Tiền thu màu success xanh, tiền chi màu danger đỏ, vẫn là chữ thuần căn phải.

Counts lấy trên toàn bộ projection cùng search/type/business scope và số tiền dương,
không lấy từ trang đang tải; đếm riêng IN/OUT và không cộng queue lần thứ hai.
Stage thu/chi không là bộ lọc phụ để Xóa lọc không vô tình đổi stage. Giữ Đã đối soát,
quyền xem/xử lý và bước xác nhận đối soát hiện có; không đổi trạng thái dữ liệu.


### Sản phẩm — trạng thái ngay dưới mục đang chọn

Menu Sản phẩm đặt trạng thái thành danh sách con ngay dưới Đồng hồ hoặc Dây đồng hồ
đang chọn, dùng cùng nested navigation với Mua bán. Không tách thành nhóm ở cuối
sidebar, không lặp lại trạng thái trong bộ lọc trên bảng. Đồng hồ giữ query/bộ lọc
khác và reset trang 1 khi đổi saleStatus; Dây đồng hồ giữ các bộ lọc đang áp dụng.
Màn hình hẹp dùng native select; thu/mở menu không làm mất trạng thái lọc.


Cột Tình trạng Đồng hồ hiển thị trạng thái cụ thể, không dùng prefix Bán/Kỹ thuật:
Chưa bán / Giữ hàng / Đã bán; Chưa service / Đang service / Đã service. Giữ riêng
Không cần service, Service cần kiểm tra và Đang ký gửi; không suy diễn trạng thái
không xác định. Media cũng ghi thẳng trạng thái (Đã hoàn tất media / Đang xử lý media / Đang chụp ảnh),
không có prefix Media đứng riêng. Giữ ba dòng phẳng, cùng callback xem nhanh
và cột 230px, chỉ cuộn ngang trong pane khi cần.


### Footer danh sách — lấy Mua bán làm chuẩn

AdminListFooter dùng chung cho Phiếu nhập, Đơn hàng, Đồng hồ, Dây đồng hồ,
Vận hành (Media/Thanh toán và TI), Danh bạ, Hoạt động, hồ sơ dịch vụ và thư viện ảnh.
Tổng số + Trang x/y ở trái; hai chevron 16px ở phải, target32px/44px touch,
quiet không card/viền/bóng. Chữ 12/16, số tabular, padding 12px 0 và căn theo bảng.
Query, page reset, permission, loading/disabled và callback do consumer giữ.
Không thêm phân trang giả vào danh sách đang lọc toàn bộ local. TI phải giữ số
đã tải/tổng server và lưu ý bộ lọc chỉ áp dụng phần đã tải. Thư viện cursor ghi
Đã tải và giữ Tải thêm, không trình bày số đã tải thành tổng toàn bộ thư viện.

### TI — căn giữa dòng và thao tác gọn

Danh sách TI căn giữa theo chiều dọc cho ảnh và các ô xử lý, thời hạn, chi phí,
thao tác. Dùng icon quiet 32px (44px touch), không nhãn thường trực/viền/bóng;
nhãn accessible và title giữ rõ thao tác. Menu giữ nguyên các lựa chọn và xác nhận.

### Header bảng và công cụ trong form/modal

Header bảng dùng softSurface rất nhạt và divider mảnh, không card/bóng.
Trạng thái có menu dùng quiet, giữ chấm màu/chữ và chevron.
Nền đóng modal dùng contextual để giữ nguyên overlay, không nhận diện mạo nút.
Đóng/phóng ảnh, phân trang ảnh, chọn kênh và công cụ phụ dùng quiet; giữ focus,
nhãn accessible, pending/disabled và xác nhận. Crop giữ aria-pressed.
Tạo preview là bước phụ; áp dụng kết quả là hành động chính, giữ nút primary.

### Tiêu đề trang trên thanh quản trị

AdminShell dùng tên trang theo route trên topbar thay nhãn Admin. Header trang
trong nội dung không lặp lại tiêu đề/mô tả; status và action vẫn giữ. Sidebar,
heading pane, tên/mã bản ghi và tiêu đề modal/form nghiệp vụ không bị ẩn.
Dùng AdminShellHeadingProvider ở shell chính và AdminPageHeading cho heading
trang cũ; không ẩn h1 bằng CSS toàn cục. Các trang Ben/embedded/technician không
có shell vẫn giữ heading riêng. Không có dải nền, line hay card tiêu đề mới.

### Điều hướng chính ngang — bản local

Chỉ menu chính của shell chuyển từ sidebar đen lên topbar, giữ catalog route/quyền.
Menu khu vực và các trạng thái vẫn ở pane bên trái như trước, giữ resize/collapse,
số đếm, native select trên màn hình hẹp và callback/bộ lọc hiện có.
Menu chính gom thành select dưới 1400px để chừa chỗ cho tài khoản.

Top menu dùng nền softSurface #F8FAFC, không border-bottom/gradient/bóng;
ô tìm kiếm giữ nền trắng, dropdown menu chính trong suốt theo nền thanh.

Hover/focus-within của dòng list dùng rowHover #EFF6FF, cùng tông xanh primary.
Chỉ đổi nền dòng khi tương tác; table header giữ softSurface #F8FAFC; topbar dùng navigationSurface tối. Không
shadow/translate. Trạng thái chọn/focus nghiệp vụ vẫn giữ mapping hiện có.

Menu khu vực dùng chung divider/grip theo Vận hành, bỏ mũi tên thu/mở ở
Sản phẩm/Mua bán/Báo cáo/System. Nhấp grip để thu/mở; kéo để đổi width.
Grip xanh rõ khi hover/focus hoặc menu thu. Enter/Space thu/mở, Home/End
và phím mũi tên giữ hành vi cũ; không remount nội dung hay đổi bộ lọc.

### Báo cáo và loading top menu

Top menu giữ nguyên chữ/kích thước khi điều hướng; chỉ thay icon 15px bằng spinner
xanh 14px. Không nền loading đậm, không thanh loading toàn trang. Giữ thông báo
accessible và chống nhấp trùng; chế độ giảm chuyển động không xoay spinner.
Báo cáo Tổng quan/Tài chính/Bán hàng dùng AdminReport opt-in: vùng phẳng nền trắng,
metric nền softSurface, không bóng/hover nâng, số tabular 20/28, metadata 12/16.
Bảng có header nhạt và hover xanh; tiền giữ baseline và currency nhỏ qua AdminMoney.
Giữ nguồn dữ liệu, công thức, quyền, drilldown và bộ lọc kỳ/kênh. Chỉ metric có
drilldown mới là button; bỏ nút không có handler, không giả lập xuất báo cáo.
Demo không có projection phải ghi rõ minh hoạ. Không chạy thao tác ghi dữ liệu
như đánh dấu thiết bị nội bộ trong kiểm tra giao diện.

### Giới hạn không gian làm việc trên màn hình rộng

Shell admin và phần trong top bar dùng chung `page.workspaceMaxWidth = 2240px`,
căn giữa, rộng 100% khi viewport nhỏ hơn. Giới hạn bao gồm menu khu vực và nội dung;
không kéo giãn cột tên để lấp màn hình ultrawide. Không thêm viền/card quanh trang.
Workspace kỹ thuật chuyên dụng và các chế độ embedded/Ben giữ bố cục riêng.


Top menu dùng navigationSurface nền #11191f như sidebar cũ, chữ sáng, active/hover xanh nhạt. Công cụ header dùng contextual để giữ nền tối phẳng, không gradient/card; popup thông báo vẫn nền trắng và chữ tối. Native select dùng dark color scheme; spinner kế thừa màu active sáng.

### Profile màu top menu theo người dùng

Top menu có hai profile: Simple (mặc định, nền #f8fafc) và Dark (nền #11191f).
Chọn qua radio Simple/Dark trong trang Hồ sơ, có nhãn truy cập; chỉ đổi màu header,
không đổi nền trang hay nghiệp vụ. Palette dùng navigationProfiles trong foundation.
Lưu localStorage theo user ID trên trình duyệt; giá trị lạ quay về Simple, lỗi storage
không chặn đổi profile trong phiên. Native select và popup giữ độ tương phản phù hợp.


Trang Hồ sơ dùng các vùng phẳng: thông tin cá nhân, giao diện, bảo mật và quyền truy cập. Một ảnh đại diện chỉnh sửa được; URL ảnh nâng cao thu gọn. Quyền đọc theo danh sách quyền hiện tại, có tên mô tả và tìm kiếm, không có chức năng tự cấp quyền. Lưu hồ sơ/đổi mật khẩu kiểm tra API thành công, có pending và chống gửi trùng, lỗi giữ bản nhập. Xác nhận mật khẩu mới trước khi gửi; không đổi chính sách mật khẩu hoặc xác thực backend.

Danh sách dùng ảnh inline 48px theo foundation, kể cả fallback, căn giữa hàng.
Header bảng nền softSurface, hover/focus-within nền rowHover xanh nhạt, bao gồm ô sticky.
Trang Đồng hồ bỏ mô tả phụ dưới tiêu đề. Avatar người dùng giữ kích thước riêng.

### Khoảng thở ở mép workspace và trình sửa trang chủ website

`AdminWorkspaceFrame` dùng cùng giới hạn 2240px cho top menu và nội dung,
chừa thêm 24px mỗi mép khi viewport từ 1280px. Trang vẫn giữ padding nội bộ;
không áp khoảng đệm này cho workspace kỹ thuật viên chuyên biệt.
Trình sửa trang chủ website dùng shared split workspace và resize grip như các
khu vực khác. Liên kết thư viện/mở website nằm cùng hàng tiêu đề khối đang sửa;
form giãn theo vùng nội dung trong workspace chung, giữ nguyên draft khi đổi khối/thu menu.

Trang chủ website đặt trạng thái và các lệnh Lưu nháp / Xem trước / Xuất bản
cùng hàng tiêu đề khối đang sửa; không thêm hàng toolbar hoặc footer riêng.
Các trạng thái tải dùng `AdminLoadingStatus`: icon nhỏ, chữ dịu và tôn trọng
reduced motion. Danh sách chỉ hiển thị một trạng thái tải hoặc rỗng.

### Card TI trên bảng vận hành

Giữ thứ bậc quen thuộc: header nhận diện đồng hồ/lỗi, nhãn khu vực và nơi xử lý,
chi tiết xử lý khi có, rồi người cập nhật – thời gian – hạn/chi phí. Bản gọn giảm
padding và nhãn, không bỏ dữ liệu nghiệp vụ; ảnh inline vẫn 48px. Không có bóng
nâng card. Lớp kéo-thả có paint containment phải dùng cùng độ bo 6px với khung
card để không cắt mất viền bốn góc; overlay mở preview trong suốt và bo kế thừa.

### TI board: compact metadata

Giữ thanh màu và nền tiêu đề theo nhóm TI (Máy, Vỏ, Kính, Dây).
Không hiển thị hàng phân loại / cách xử lý (ví dụ “Tổng quát · Nội bộ”) trên thẻ;
xem và chỉnh các thông tin này trong chi tiết TI. Nhãn Đơn khách vẫn hiện khi có.

### Media editor action emphasis

Mỗi màn xử lý media chỉ có tối đa 1–2 nút xanh làm điểm nhấn, dành cho hoàn tất
mục và duyệt workflow. Các công cụ gen title/hook/bullet specs dùng contextual,
không màu xanh đặc hoặc card nền nổi. Bộ chọn Brand giữ cùng đường chân và căn
trái như các input thông tin; “Brand mới” là thao tác chữ phụ, không viền nút.
Các thao tác chọn/tạo brand trong form phụ dùng outline. Không đổi semantics lưu,
hoàn tất, duyệt hoặc quyền sửa để đạt mục tiêu trình bày này.

### Personal Work workspace navigation

Trang Quản lý công việc đầy đủ dùng menu trái với Hôm nay, Quá hạn, Sắp tới,
Tất cả, Sự kiện và Đã xong. Dùng shared split workspace, resize và
AdminWorkspaceViewNavigation; màn hình hẹp dùng native select của cùng menu.
Đổi view là state trong trang, không tải lại route hoặc mất bản nháp tạo việc.
Thanh danh sách chỉ giữ bộ lọc phạm vi/loại; không lặp lại các view ngang.
Danh sách riêng của Ben (`view=list`) giữ bố cục gọn và điều hướng hiện tại.

Hai pane dùng AdminWorkspaceHeading cùng hàng 40/44px. Pane nội dung có tiêu đề
view đang chọn, số việc và công cụ lịch; form tạo nằm dưới hàng đó, không chia cột
với kết nối Google. Danh sách là vùng chính, lịch thu gọn mặc định; khi mở, lịch và
kết nối Google nằm chung ở pane phụ bên phải (xuống dưới trên màn hình hẹp).

### Compact personal work detail and completion feedback (2026-11-25)

Personal Work opens as a read-first detail: identity/status/assignee, checklist and
update composer. Edit the title through its header action; do not repeat it as a
permanent text field. Keep schedule/reminder/Google actions in a closed-by-default
Lịch disclosure and classification, tags, business links, sharing and Codex settings
in Thông tin khác. Preserve values while disclosures close. A schedule validation
error opens its own section. Show two recent activities initially, with in-place
history expansion. Do not show a successful Google synchronization banner merely
because an event was linked earlier; retain real failure/retry feedback.

Completion uses useUiMutation and the shared AppToastProvider. Pending is shown at
the initiating row/button and blocks duplicate submissions; do not mark complete
before the server confirms. Success uses the opt-in compact toast (density compact)
and the confirmed check state. Keep a confirmed row visible for one second before
removing it from an unfinished-work filter; respect reduced motion. Failure retains
the previous state and allows retry. Checklist entries announce their own outcome
without an extra success toast per entry. Whole-checklist finalization retains its
existing confirmation and server guards. Events and viewer/checklist-only scopes
must not gain whole-work completion permissions. The compact toast option retains
the existing appearance of other callers.


### Record detail frame — Order and Watch (2026-11-23)

Order and Watch detail pages use `AdminDetailPage` and `ADMIN_UI_FOUNDATION.page.detailMaxWidth = 1440`. This is a centered, border-box maximum including 24px horizontal gutters on desktop and 16px below 640px. The surrounding canvas is white. Reuse this recipe when migrating subsequent record pages; list workspace width is unchanged.

Use breadcrumb/back navigation, a compact identity and action row, section navigation, then business sections and activity. The default compact identity thumbnail is 64px; Watch uses the shared recordImage variant at 112px on desktop / 88px below 640px for easier visual identification. Record titles use 24/32 (20/28 on mobile), body 14/20 and metadata 12/16. Keep technical IDs in a disclosure rather than permanent identity chrome.

Sections are flat, without enclosing card borders, shadows or decorative header icons. Use a light bottom divider and spacing to distinguish sections. Keep one meaningful financial focus surface: remaining amount for Order, current selling price for Watch. Do not repeat totals as hero metrics and sidebar cards.

The main/sidebar layout has a 320px sidebar and 28px gap only when the measured detail frame is at least 1200px wide. Measure available width with ResizeObserver before paint, including narrow hosts and 200% zoom; do not use CSS containment that traps existing fixed dialogs. Stack sections in narrower frames. Long identity, item and monetary content must wrap without horizontal page overflow.

Order mutations, confirmations, pending/error feedback, status guards and service intake conditions remain unchanged. Watch pricing, image selection, related record preview and media flows retain their callbacks and permissions; financial masking remains in force. ServiceCard uses an opt-in flat presentation for Watch details; other callers retain their existing presentation.

The browser regression check `scripts/check-admin-detail-ui.cjs` renders the actual Order and Watch detail components with synthetic action/auth/data ports. Cover widths 320–1920px, centered gutters, narrow hosts and 200% zoom, order state/pending/error guards, price error/retry drafts and payloads, inline image selection, related previews/media and restricted financial visibility. Its screenshots are fixture previews, not production records.

### Acquisition detail — read before edit (2026-11-23)

The existing acquisition entry opens a dialog, not a new full-page route. It uses the same AdminDetailPage frame, gutters, typography, flat sections and available-width stacking as Order and Watch. Show a read-only record first: identity/status, products, notes and a single remaining-payable focus. “Chỉnh thông tin” opens the existing editing controls within that frame. Keep payment totals explicitly labeled as recorded amounts while the editor shows its draft total separately.

Editing requires the existing management and financial visibility props and a DRAFT or POSTED status. DRAFT retains item/image/quantity/notes editing; POSTED retains price-only editing. Other statuses remain read-only. Null financial values remain unavailable, never rendered as zero. Preserve the existing GET/PUT authorization, confirmation, full-currency payload, projection delivery wait, callbacks and draft retention on errors. Close/Escape and editable controls are locked while saving; keyboard focus remains in the dialog and returns to the trigger on close.

Static WorkCase reachability and remaining legacy task/permission inconsistencies are recorded in `docs/reviews/work-case-usage-20261123.md`. This detail migration does not retire WorkCase, TaskItem infrastructure or change access policy.


### Watch compact actions (2026-11-23)

Watch related actions (Media, Service, Order and Acquisition) share a labeled action group and use the existing AdminButton quiet + iconOnly appearance: no border or raised surface, 16px icons, preserved focus/hover/touch behavior, accessible names and descriptive native title tooltips. The price edit icon stays beside its section heading and uses the same appearance. Preserve permission guards and callbacks. Other action surfaces are unchanged. Watch recordImage is 112px on desktop and 88px on mobile; do not enlarge every thumbnail globally. Watch section navigation now uses the shared record workspace described below.


### Watch detail section workspace (2026-11-23)

Within the centered record frame, keep identity/INLINE image above a shared AdminDetailWorkspace. Reuse AdminWorkspaceViewNavigation, available-width split measurement and the existing drag/keyboard separator with persisted width; on narrow hosts use the shared native section selector. Share the management style tokens without adding a second page header or nested page padding.

Watch sections are Tổng quan, Nội dung & hình ảnh, Kỹ thuật and Lịch sử mua bán. Show one section at a time, retaining mounted section components so local drafts and existing Service event/portal callbacks survive navigation. Tổng quan includes price/cost information and attention links; the other sections own their corresponding full-width content. Related icon actions stay in the identity header footer, to the right of the INLINE image.

Section choices update only the URL hash; support direct links and Back/Forward, preserve the path/query, and honor attention links to #content-media. Existing record permissions, callbacks and modal flows remain unchanged. Do not render hidden section controls as keyboard targets. Regression checks cover section exclusivity, direct hashes/history, desktop buttons, narrow selector, separator collapse/restore and Media interaction after switching.

Watch identity header contains the image, title, compact identity/status and inline-image action only. Vendor, production year, movement and condition are descriptive specifications rather than the primary operational overview fields. Use current sale/service/consignment/stock state for the overview instead.


### Reference recipe: framed Watch record surface (2026-11-23)

Watch detail is the first reference for the framed record recipe. Opt in with `AdminDetailPage surface="record"`; default plain detail consumers (Order and Acquisition) are not migrated by this change. Subsequent detail migrations should use this shared recipe after adapting their own sections and actions.

- Keep the existing centered 1440px border-box frame and outer gutters: 24px desktop / 16px below 640px. The outer canvas and the simple-profile top header use foundation canvas (white), continuous with the record content. One record group contains breadcrumb, identity and detail workspace. Inside that group use 24px desktop / 16px mobile padding, no outer radius, border or shadow; do not reintroduce a tinted canvas or floating card silhouette. This inset is record content padding, not a second page container or nested card layout.
- Identity owns the 112px / 88px INLINE image, SKU/status, 24/32 title (20/28 mobile), model metadata and INLINE action. Keep the image action immediately below its identity metadata, not isolated at the far screen edge. Do not put the four business facts back in the identity header.
- The shared detail workspace uses the existing 220px menu default, available-width measurement and persisted drag/keyboard resize. Desktop navigation has a subtle softSurface region with 12px padding and 8px radius, not another bordered card. Narrow hosts retain the native selector. Preserve the separator and its focus/drag behavior; do not add layout containment around dialogs.
- Every content pane has one selected-section heading (16/24 semibold). Record-wide quiet icon actions belong to the identity footer, immediately right of the INLINE image and aligned with its bottom edge when text fits; section-specific actions such as price editing stay with their section heading. Subsections use 14/20 headings and simple spacing/light row or bottom dividers. This creates hierarchy without restoring a box around every section. Section bodies stay white.
- Overview order: operational state, price/profit with cost breakdown, related active/completed work, actionable attention. Use two balanced financial columns on wide frames, stack them on narrow frames, align money values and retain permission masking. One blue selling-price focus is enough. Facts use the existing two/four-column responsive definition-list layout. Technical notes about projections, implementation names or how the UI checklist works do not belong in product copy.
- Content, Service and Trade History get the full content pane. Use a distinct subsection label such as Yêu cầu dịch vụ or Giao dịch đã ghi nhận instead of repeating the selected-section heading. All sections remain mounted; hashes/history, draft values, callbacks and permission guards are unchanged.

Reference verification uses the real Watch detail with synthetic data, desktop/mobile screenshots, 320–1920px layout checks, narrow hosts/200% zoom, identity/action alignment, record-surface colors and the existing mutation/preview regression checks. Screenshots demonstrate layout, not live production data.

Watch identity footer groups the INLINE picker action and the related Media/Service/Order/Acquisition icons below identity metadata, to the right of the image. Use shared headerIdentityText/identityFooter classes to bottom-align on desktop and wrap naturally on narrow hosts. Media processing uses the shared MediaProcessingIcon (Images), while INLINE selection uses ImagePlus; never use the same camera glyph for both actions. Keep accessible names, tooltips, permission guards and callbacks. Do not reserve a separate content-pane row for these record actions.

The Watch identity footer INLINE picker is also quiet + iconOnly (ImagePlus), with a dynamic Đổi/Thêm ảnh INLINE accessible name and matching title tooltip. Keep the visible toolbar consistently icon-only; labels remain available to assistive technology and on hover.


### Semantic Media icon mapping (2026-11-23)

The single source of truth is `src/domains/shared/ui/icons/MediaIcons.ts`. Import MediaProcessingIcon for the Media domain, MEDIA_PROCESSING stage and actions opening/sending work into the Media workspace. It resolves to Images, the existing Media domain/toolbar glyph. This includes Watch detail/list/workbench, business previews and media-review actions; do not pick Camera, ImagePlus or SlidersHorizontal independently at an entry point. Use InlineImageIcon (ImagePlus) only for selecting/replacing the INLINE identity image. Photography keeps Camera; publishing keeps Send. A photo placeholder, gallery-status signal or image-library control is not automatically a Media-processing action. Preserve action labels/tooltips, pending indicators, permissions, callbacks and icon sizing when adopting the mapping.


### Watch overview: operational state and related work (2026-11-23)

Overview prioritizes current business state over catalog specifications. Replace the old vendor/year/calibre/condition fact row with current sale state, completed/open service requests, active consignment direction and stock state. Use the authoritative Product status and Watch saleStage/stockStage. SOLD takes priority for sold/current-consignment display; do not infer a sale from a historical order or consignment from a historical acquisition. Count completed service requests in COMPLETED/DELIVERED once each, excluding canceled and unfinished requests; label them as completed requests rather than physical repairs.

Show operational state first in Overview, then financials, related active/completed work groups and attention. Render at most five rows per group initially with an in-place expand/collapse action. Show title, status, assigned name and completed/updated date. Linkage comes from explicit WATCH (Watch ID or Product ID), SERVICE_REQUEST/TECHNICAL_ISSUE executions or the parent task's watch/service/issue/WorkCase relation. Include legacy business tasks only if they have no child TaskItems to avoid duplication. Exclude canceled work; do not send access notes, parent ownership data or hidden work counts to the browser.

The server requires the existing TASK_VIEW capability (or Admin) before querying work and reuses authorizeTaskItemDetail, personalWorkViewAccessWhere and buildAccessWhere. Product visibility alone never grants task visibility. Personal work remains subject to its owner/share policy even for an admin viewer. No schema, mutation or permission-policy changes. Missing overview data, no task permission, empty active/completed groups and zero completed service each have distinct truthful labels; do not turn a read failure into an empty success. Header sale/stock labels use the same authoritative snapshot when available.

### Work image attachments

Personal Work and checklist images use the shared WorkImageAttachments component and WorkAttachmentIcon. Keep whole-work media out of checklist-only projections. Show an explicit Thêm ảnh action, private thumbnails, read-only state, pending/error/retry and confirmed remove; file choice/upload saves independently of text-form Save. Images do not imply work completion or media review/publication. Canonical storage, access and lifecycle rules are in `docs/design/work-image-attachments.md`. Never use generic Media sign URLs or the Next optimizer for private work images.


### Record details use the shared canvas (2026-11-23)

`AdminDetailPage surface="record"` uses the same white admin canvas as list pages.
Use one thin control-border outline with square corners and 24px desktop / 16px
mobile internal spacing to distinguish the record. Do not add a gray outer
background, shadow, rounded card or nested section cards. Keep the light divider below the
record header, flat content sections and white sidebar; only the active navigation
entry uses the focus surface. Use spacing and section headings for hierarchy.


### Detail emphasis recipe (2026-11-24)

Watch detail opts into `AdminDetailPage emphasis`: the outer canvas stays white
and has no enclosing record card. A light identity panel with one thin border,
168px desktop / 104px mobile image, and grouped identity/actions anchors the page.
Financials use a white bordered panel and blue sale-price focus, with the larger
24px amount as the primary numeric emphasis. Operational state stays compact and
related work stays flat; warning surfaces are reserved for actionable warnings.
This opt-in does not change Order, Acquisition or list page surfaces. Cards here
are intentional emphasis for identity and financial comparison, not a default
for every section. Retain callbacks, permissions and responsive navigation.


### Watch detail layered workspace (2026-11-24)

For the approved Watch emphasis recipe, the shell working area below navigation
uses the same soft surface continuously as the detail canvas. White identity,
status, financial, related-work and attention panels have thin borders and a
minimal 1px elevation. Header dividers define groups; data rows and supporting
actions remain flat. Blue is reserved for the sale-price focus and selected
navigation, semantic warning tones for actionable attention. Do not wrap the
whole record in another card. This user-approved detail exception is isolated
to `/admin/watches/[id]`; lists, edit forms, Ben, Order and Acquisition retain
their current canvas. Keep shared typography, 12px surface radius, 20/16px panel
spacing, accessible interactions and responsive navigation.


### Watch section navigation and visual rhythm (2026-11-24)

Watch detail uses shared horizontal AdminViewTabs below identity, retaining hash
history and mounted sections. Desktop Overview has independent columns: state,
attention and related work on the left; financials on the right. Mobile reads
state, attention, financials, related work. Avoid equal-height stretching or
empty rows driven by the financial card. Group borders remain at section level.

Use compact identity status labels without duplicate values, semantic positive /
negative financial accents only when the viewer can see the amounts, a larger
media gallery, a distinct technical introduction and transaction-type icons.
Do not invent activity, counts, charts or placeholder business data for visual
interest. Preserve financial masking, preview callbacks and mutation guards.


### Watch complete-detail layout (2026-11-24)

Watch detail now displays all business sections together, following the approved
production-style layout. Remove view-switching tabs and mounted hidden panels.
The main column holds financials, content and gallery; the supporting column
holds state, attention, technical requests, related work and transactions. Both
columns stack on narrow hosts. Keep section-level cards, quiet rows and the
continuous workspace canvas.

Group edit, Media, technical, order and acquisition actions as quiet icon-only
controls in the identity footer, beside INLINE selection; do not reserve a
separate action card. Every icon/link needs an accessible name and tooltip,
retains its original permission and callback, and uses the shared touch target.
Show the edit link only with the existing product-update capability. Do not add
an independent view navigation or duplicate the same metadata in multiple cards.


### Watch identity action rail (2026-11-24)

Watch identity uses a 192px desktop image, flexible identity/facts and a narrow
right-hand action rail with one vertical divider. Keep edit, Media and technical
as quiet icons; Order and Acquisition use the shared More menu with keyboard,
Escape and focus-return behavior. INLINE selection overlays its image. Retain
all permission checks, tooltips and mutation callbacks. Mobile moves actions
below identity and uses 104px images; intermediate hosts use 168px images.

Show only populated year, calibre, size and accessory facts. Do not add the
horizontal divider above these facts; spacing is sufficient. The rail has no
independent card/background. The record's business sections remain visible.


### Watch detail in Products and filtered price totals (2026-12-30)

Full Watch detail routes retain the admin top navigation and use the same
AdminRouteWorkspace as the Watch list: Products, Đồng hồ/Dây đồng hồ,
selected /admin/watches, and admin:products:menu-width:v1. Preserve scoped
navigation permissions, existing URLs, resize/collapse persistence and narrow
native selection. The Watch identity remains the record heading. Embedded=1
consumers retain their compact detail without an extra product menu.

AdminDetailPage layout="workspace" is the shared opt-in for a detail inside an
existing route workspace. Its parent owns page gutters and available width;
the nested detail frame has no second maximum-width/centering/padding frame.
Keep record emphasis panels, responsive columns, fixed dialogs, callbacks and
financial guards. Other standalone detail consumers keep the default layout.

The Watch list uses AdminListFooter.detail for Tổng giá mua and Tổng giá bán.
Aggregate the complete filtered set before pagination, using the same normalized
filters, active/duplicate scope and source/projection path as the rows. Sort and
page changes do not change the totals. Values mean the current WatchPrice
costPrice and salePrice in VND, not transaction revenue, landed cost, profit or
payment debt. Null prices do not count as zero-priced Watches: show priced/total
coverage when incomplete and Chưa có giá when no matching Watch has a price.
An empty filtered set displays zero. Use decimal strings and shared AdminMoney
precision="exact" so adding large totals does not round through a JS Number.

Purchase totals and their coverage require ADMIN or PRODUCT_COST_VIEW, identical
to the existing cost visibility. The page/API derives this capability from the
verified actor, never request flags; restricted aggregate queries omit cost and
restricted DTOs omit the entire cost summary. Apply the same projection to SSR
and API/source fallback, with private/no-store API responses. The browser also
honors canViewCost. No new roles or permissions are introduced.

The footer announces pending totals and suppresses stale values on load failure.
Use the existing list reload for recovery; a failed read is not a zero total.
A newer list request owns the final state when requests finish out of order.
No extra polling, client-side full-list download or per-row price queries.


### Checklist rows with images on mobile (2026-11-26)

Personal Work checklist rows reserve a checkbox column, an optional 36px Watch
thumbnail, flexible title and right-hand controls. The 16px rounded-square mark
aligns with the title and retains its larger hit area. Keep the thumbnail beside
the title on all host widths. The right side has the overflow menu above the
assignee and share controls; use 16px avatars, 11px metadata and 12px share icons.
Update, linked-record/media, rename and delete use the shared dialog-popover menu
with their existing permission checks. Attachments belong to the existing work-level
image section below the update composer, without per-entry attachment triggers.
Do not delete or migrate existing attachment data as part of this UI change.
Phone title editors wrap save/cancel beneath the input. Regression coverage includes
320–430px phones, desktop, larger fonts, owner/editor/viewer, rename and completion.

### Navigation loading and canonical section entry (2026-11-26)

The Product link goes directly to its first permitted child. The single Operations
link opens the operational workspace for TASK_VIEW/ADMIN, otherwise its first
permitted trading child. Keep labels, permission filtering,
activePaths and the mobile selector aligned; retain the old section entry routes
for bookmarks and external links. Do not add duplicate server/client permission rules.

Admin route changes share AdminNavigationLoading through the admin loading boundary.
Keep navigation available while content streams. Use a static, accessible loading
status and neutral placeholders, without fake records/counts, overlays or new data
requests. Respect reduced motion. Do not force full prefetch of dynamic admin pages
or cache private queries to make navigation appear fast. Loading feedback is distinct
from a confirmed reduction in server query time.



### Work attachment image preview (2026-11-27)

WorkImageAttachments opens the shared AdminImagePreviewDialog in place instead of navigating to the private image URL. Keep a compact white dialog, filename, quiet close control and a contained image that fits the available phone/desktop viewport. Native modal semantics isolate background interactions; Escape, close and backdrop dismiss the preview and restore focus without scrolling the work form. Preserve the owner-authorized image endpoint, no optimizer/public URL, existing upload/remove controls and confirmation. Clear the preview when the refreshed attachment list no longer permits it. Image loading failures have an inline message rather than a broken image or a new tab.

### Personal Work list status and completion (2026-11-27)

Remove the leading complete/reopen control from task rows and open the existing detail to complete work. Checklist entry controls and event/continuous-work semantics remain unchanged. Do not show the repeated Sửa/Xem access badge on the list; keep permissions in the existing sharing context and detail.

Place a 7px noninteractive status dot immediately after the task title, with an accessible text label. DONE uses static emerald; unfinished overdue work uses static rose; other open work uses a steady amber core with a soft outer ring that expands and fades over 2s. Reserve space for the ring inside the title so truncation does not clip it. Existing scheduledEndAt/dueAt overdue calculation stays authoritative. Cancelled work, events and continuous work keep their separate presentation. Keep the ring static with prefers-reduced-motion. The orange dot means Đang mở, not a newly invented in-progress business state.


### Personal Work creation date column (2026-12-17)

Show creation time in a quiet 92px trailing column using `AdminListDateTime` and the product timezone. Align the header and values; use metadata typography and semantic muted colors, without extra cards or decorative icons. Work panes narrower than 520px move the timestamp below row metadata with a visible Ngày tạo label and hide the column header. Display the actual `createdAt`; missing values use the shared placeholder rather than substituting due/update time. Preserve work identity, schedule/progress controls, opening detail and current newest-first ordering.

### Personal Work list order (2026-12-17)

Always show newly created work first: sort by `createdAt` descending with a stable ID tie-break across all list views and scopes. Due dates, continuous-work type and edits to an older item do not promote that item. Use the same comparator before server cursor pagination and for client-side list reconciliation; never sort only the loaded page. Legacy rows without a valid creation timestamp may fall back to their update timestamp. Filtering, day buckets, counts, permissions and calendar schedule semantics stay unchanged.

### Personal Work list paging and view counts (2026-11-27)

Load detailed list rows from the server in batches of 30. Use a stable cursor and a near-end sentinel; keep a quiet load-more/retry control as fallback. Preserve loaded rows on failure, ignore superseded filter requests and retain loaded depth/scroll when closing detail or refreshing the same view. A filter change starts at the first page.

Use the shared navigation count slot for all work views, including zero. Counts follow the same permission-projected scope, category, day boundaries and view predicate as list selection, across the entire result. Keep a lightweight authorized schedule index for calendar/counts; omit history, object hydration and Codex runs from that index. Fetch full detail on demand for calendar links or deep links outside loaded rows. Partial checklist shares remain server-projected and never reveal parent-only fields.


### Bounded work list viewport (2026-11-27)

The work list is a bounded, keyboard-focusable internal scroll pane on phone and desktop. Its viewport height follows the screen within 280–680px and stays constant as pages append; the page and adjacent calendar must not grow with the number of work rows. Observe the near-end sentinel relative to this pane. Preserve its scrollTop when returning from details and reset it when filters change. Use the existing flat list, a thin native scrollbar and no additional card. Continuous work has no leading infinity icon or reserved icon slot; its metadata line Duy trì liên tục is sufficient.


### Initial work list loading (2026-11-27)

Preload the first 30 row projections alongside the permission-projected overview so the first paint does not wait for a second browser action. Row projection carries at most the latest activity and omits full notes/Codex history; opening details reads the complete authorized item once. Reuse overview metadata only inside the same authenticated server request, with explicit user identity guards and a fresh owner/share check for row IDs. Never use a shared user-data cache. Calendar-link metadata refreshes alone must not invalidate list rows. Initial loading/error and footer load-more/error are mutually exclusive; background refresh keeps existing rows visible.

### Xác nhận thay đổi trạng thái và xóa đầu việc

Dùng `useAppDialog().confirm`, không dùng `window.confirm` hay overlay tự dựng ở từng trang. Xóa đầu việc, hoàn thành và mở lại đầu việc đều yêu cầu xác nhận, nêu rõ tên đối tượng và tác động tới tiến độ/lịch. Xóa dùng tone danger và nút “Giữ lại”; hoàn thành dùng tone success và nút “Bỏ qua”. Không đổi trạng thái, xóa hàng hoặc gửi mutation trước khi nhận `true`. Hủy, Escape và backdrop đều tương đương bỏ qua. Không coi mở popover/menu hay click vào title là xác nhận.

AppDialogProvider dùng native modal top layer, khóa scroll, focus trap và restore focus. Focus đầu tiên ưu tiên action an toàn; Enter chỉ kích hoạt nút đang focus. Các yêu cầu đồng thời xếp hàng, không ghi đè promise trước. Dùng chung cho mọi caller; không thêm layer số tùy ý. Media từ đầu việc mở embedded workspace modal, kiểm tra origin/source của message và hỏi bỏ thay đổi chưa lưu khi đóng. Menu đầu việc không lặp lại sửa/chi tiết đã có trên title.

### Tạo công việc trên giao diện Ben/compact

`/admin/personal-work?view=list` có action primary “Tạo việc” trong header, không phụ thuộc lịch đang mở. Form tạo nhanh dùng chung với workspace đầy đủ; chỉ hiện sau khi bấm nút. Giữ cả Công việc/Sự kiện/Duy trì. Mở form focus tên; thu gọn/Escape giữ draft; lỗi không đóng form; thành công mới xóa draft/thu gọn và trả focus về trigger. Không đổi quyền tạo hay payload nghiệp vụ. Header và form không được tràn tại 320/390/768px.


### Media editor: action scopes

The compact Watch Media header gives identity its own full-width row and record
actions a separate flat row. Approval is the global primary action; record save
and section completion are secondary, section draft save is quiet. Return and
withdraw live in the shared overflow menu and keep their original confirmation,
permissions and pending locks. Do not put multiple primary commands side by side.

Gallery tools share one flat toolbar: library selection, optional image processing
and plain counts. Do not wrap Sharp in a colored card inside another gallery card.
Show the bulk toolbar only when manageable images are selected, with an explicit
clear-selection action. Active watch images remain excluded from disposition.
Flat Watch editor sections use simple icons and aligned heading/body gutters.

### Tài liệu trong công việc: chỉ xem

Word/Excel/PDF dùng danh sách phẳng: icon loại file → tên có thể bấm → loại/dung lượng,
Gỡ là action quiet riêng. Click tên mở viewer trong app, desktop dialog rộng và mobile
toàn màn hình; có nhãn Chỉ xem, đóng, tải bản gốc và công cụ đọc theo loại file.
Không điều hướng sang NAS/Office bên ngoài, không thêm nút sửa hoặc lưu bản xem.
Giữ bản nháp công việc, focus/scroll khi đóng; quyền xem/tải/gỡ theo owner/share hiện có.
Lỗi hoặc file có mật khẩu hiện thông báo có thể hiểu, không hiện lỗi parser kỹ thuật.
Ảnh công việc tiếp tục dùng thumbnail và image viewer hiện tại.


### Một dòng đính kèm trong công việc

Dùng WorkAttachments cho công việc đầy đủ: một hàng “Đính kèm” với hai action
quiet icon-only thêm ảnh / thêm tài liệu. Icon lấy từ MediaIcons; mỗi nút có
accessible name, tooltip gồm loại file và giới hạn, target theo AdminButton.
Không lặp hai heading, trạng thái rỗng hoặc hướng dẫn dài. Chỉ hiện thumbnail,
danh sách tài liệu và lỗi/thử lại bên dưới khi có nội dung. Giữ nguyên các
profile ảnh/tài liệu, quyền, upload độc lập với Lưu thay đổi, gỡ và viewer.
Checklist-only tiếp tục theo phạm vi đính kèm hiện tại.


### Plain status signals and contact directory tables (local first pass, 2026-12-03)

Use VisualStatusSignal variant="dot" for a compact status column: the shared
foundation dot size, semantic tone and a visible text label, without a colored
background, icon box or border. indicator=false retains the alignment slot for
quiet states such as already read or no activity. The dot is aria-hidden; the
label carries meaning. Existing badge/inline/emphasized variants remain intact.
Do not use read/unread as a substitute for business completion or payment.
Severity badges, meaningful multi-step progress, category labels and the
approved Personal Work pulse retain their separate presentation.

Customer/vendor directory rows use the shared flat Operations table with native
headers/cells and contained horizontal scrolling. Keep name, count and money
adjacent; fix count/money/status/contact/action widths and let address absorb
remaining space. Align numeric headers and values right. Do not render an empty
email line, stretch names across the whole workspace or shrink body text to fit.
Customer order state and vendor financial state occupy their own column; vendor
activity is separate identity metadata. Hide transaction columns without the
existing transaction read capability.

Directory status counts follow the same authorized sources and active filter as
row count/value. Unfinished orders take precedence over completed ones. Unknown
amounts, mixed currencies, drafts, partial payments, cancellations and no
transactions must not be rendered as paid. Totals remain transaction values,
not net debt. Status writes, payment writes and access rules are unchanged.

### Plain status rollout: trade and operations lists (local review, 2026-12-03)

List status cells use the shared VisualStatusSignal dot variant, with a visible
label and a quiet gray label/transparent alignment slot for draft, canceled,
returned or no-activity records. PaymentStatusSignal and AcquisitionStatusSignal
expose an explicit dot variant for list callers; their existing detail variants
remain available. Shipment list status adds visible text while retaining its
existing stage labels. Keep the multi-step ShipmentLiveRouteSignal in orders.
Consignment sold means waiting for settlement, not settled; it remains emphasized.
Completed/success list signals (emerald semantic tone) render as neutral gray
text with no visible dot. This applies to completed customer orders, settled
vendor balances, paid payments, posted receipts, delivered shipments and finished
technical/service/workflow stages. Retain the transparent alignment slot; draw
attention only to outstanding work. Detail variants and severity badges retain
their own presentation.
TI keeps TECHNICAL_LIST_STAGES labels and the operational stage tone mapping.
Workflow list compact markers use the same shared primitive, including Media.
No status transition, payment calculation, filter, permission or action changes.
Severity badges, categories, numerical progress and the Personal Work orange
pulse remain separate, intentional presentations. The local status-review page
is a synthetic component gallery, not a replacement for the live business pages.


### Completed operational states (2026-12-04)

Use `VisualStatusSignal completed` for a final operational state in lists, nested tables, quick views and detail summaries: neutral slate text, no colored dot, icon tile or badge background. Keep the label, accessible action and meaningful tooltip. Payment paid/settled, order completed, shipment delivered, approved media/content and finished service/workflow follow this rule. Pending and attention states remain emphasized. Personal Work done rows have no status dot or success flash; their progress uses a neutral fill. Read notifications already follow this rule; unread markers and severity remain distinct. Watch SOLD identification, category colors, money direction, warnings and primary action buttons are intentional exceptions. Never infer completion from a category color, payment receipt, partial payment or intermediate stage.

### Media checklist progress and processing status

The shared inline task progress keeps its track and count/percentage together on
one line. Numeric labels must not shrink or wrap at the separator when a table
column is narrow; retain aligned tracks across 0/4 through 4/4. Mobile retains
the existing compact count and hidden visual percentage, with the full accessible value.

Numerical Media checklist progress is independent of workflow approval. Use the shared ProgressMetric default tone: a blue completed portion for 1/4–3/4, the shared success fill for 4/4, and an empty neutral track for 0/4. Never gray a partial/full bar merely because the workflow is waiting for review. Four completed checklist sections do not imply approval.

Media and shipping status cells use WorkflowStatusSignal with processing emphasis. Only active processing uses a blue dot/text; review, queued and completed states remain neutral without a dot. All labels pass through the shared presentation: REVIEW → Chờ duyệt, NEW → Chưa xử lý. Do not render raw workflow enums as product labels.

### Attachments for recipients of shared checklist entries

An active VIEWER or EDITOR checklist share grants read-only access to common files and images attached to its parent work, by default. Show the existing shared attachment section and include these common attachments in list counts. Keep private parent notes, sibling entries, sibling attachments, parent history, other recipients and business targets masked by the existing partial-work projection. Checklist-only sharing never grants upload/removal rights on common parent attachments. Every original/thumbnail/download request rechecks the live grant; removing the last checklist share revokes attachment access immediately unless another full-work grant remains. No public storage URL or generic media route may bypass these checks.

### Chuông thông báo: xem nhanh

- Bấm chuông mở popover tương tác theo foundation, tối đa 10 thông báo mới nhất theo ngày tạo; không điều hướng ngay và không tự đánh dấu đã đọc.
- Hiển thị tiêu đề, trích nội dung, nhóm, thời gian và chấm xanh cho chưa đọc. Có trạng thái tải/lỗi/thử lại/trống, đóng bằng Escape hoặc bấm ngoài; giới hạn chiều cao và cuộn trong khung trên mobile.
- Bấm một thông báo mở đúng chi tiết tại trung tâm thông báo; áp dụng cơ chế đánh dấu đã đọc hiện có sau khi tải được chi tiết. Footer “Xem tất cả thông báo” mở danh sách.


### External vendor technical list

Trong chi tiết NCC kỹ thuật nội bộ, thống kê chi phí thực tế dùng bảng phẳng và
các shared detail/table/footer/text-action hiện có. Hiện nghiệp vụ, số lượt,
giá trung bình, thấp nhất–cao nhất và gần nhất; số lượt mở xem nhanh hồ sơ nguồn.
Có lọc thời gian, trạng thái tải/lỗi/thử lại/trống và phân trang. Đây là insight
chỉ đọc từ TI/service, không tạo form nhập bảng giá hay tự điền chi phí phiếu.
Không hiển thị ở danh sách NCC hoặc cho tài khoản kỹ thuật bên ngoài.

Use a dedicated flat, responsive list for externally assigned technical issues.
Show issue/watch identity, due date, status and that vendor’s own charge; use the
shared dot-and-text status signal with blue for active work. Progress and completion
reporting open in a focused editor. Keep shop acceptance and final charge controls
in the internal review surface. No external admin navigation or customer/financial
columns are included. Reuse shared action controls, spacing and focus surfaces.


### Text actions in table cells (2026-12-08)

Use shared `AdminTextAction` for a count or short label that opens related content
in place, such as “3 giao dịch” or “2 đơn”. It retains native button semantics,
refs, keyboard activation, disabled state and ARIA dialog attributes. The shared
component owns foundation link/focus colors, compact/touch height, decorative
arrow, transparent background, no border and hover underline. Do not repeat this
presentation in domain CSS. The arrow is an interaction cue, not a promise to open
a new tab. Real route navigation keeps anchor/Next Link semantics. Domain code
supplies authorized count, accessible name, tooltip and existing callback; read
permissions and preview behavior are unchanged.

### Vendor technical work form (2026-12-09)

Use the shared AdminFormDialog workspace layout for this focused editor: maximum
800px width, 64px watch identity image, full name/ref/status, stable header/footer
and one scrolling body. On narrow screens retain 8px outer gutters and 16px
padding; desktop uses 20px padding. Existing content dialogs retain their layout.

Shop suggestions use one compact blue comparison surface. Vendor operations are
flat rows with a labeled completion checkbox, catalog selector, right-aligned
VND input and shared quiet icon action for removal. Price input formats thousands
when unfocused, retaining numeric VND payloads and invalid-value validation.
Notes use two columns when space allows and stack on mobile. Keep the computed
total, completion count and Save/Report completion actions accessible in the footer.
The vendor sees “Báo hoàn tất” and its own report status; shop acceptance controls
and acceptance instructions belong to the internal review surface. This applies
to the vendor form only; migration of the internal TI list requires a separate
product decision.


### Hồ sơ kỹ thuật theo đồng hồ

- Danh sách kỹ thuật gom theo đồng hồ và phiếu dịch vụ (SR); hai SR của cùng đồng hồ vẫn là hai dòng. Đếm và phân trang theo hồ sơ, không theo TI.
- Tiến độ dùng toàn bộ TI chưa hủy trong SR. Menu gồm Tất cả, Kiểm tra phân loại, Đang xử lý, Đã xong. Các TI cũ chờ xử lý được gom vào Kiểm tra phân loại; Tất cả bao gồm cả hồ sơ đã xong trong khoảng thời gian đang xem. Trạng thái tổng ưu tiên đang xử lý, kiểm tra phân loại, rồi đã xong; chỉ đang xử lý dùng chấm và chữ xanh.
- Chi phí cộng giá thực tế từng TI, nếu chưa có thì dùng giá dự kiến; giá bằng 0 là giá xác định. Hiển thị riêng số TI chưa có giá.
- Mở hồ sơ bằng modal dùng chung, TI thu gọn và header đang mở đều dùng nền trắng; khi mở, header và nội dung trắng nối liền không bóng. Chỉ form phân loại/chi phí dùng nền xám nhạt softSurface (slate-50), để tách vùng thao tác khỏi thông tin đọc. Trạng thái từng TI vẫn hiển thị riêng. Giữ nguyên lệnh nghiệp vụ và quyền hiện hành.
- Xác nhận trước khi hoàn thành TI; khi chuyển TI hoặc đóng modal phải bảo vệ thay đổi chưa lưu. Nghiệm thu báo cáo NCC đặt ở cấp phiếu, ngoài danh sách TI; lệnh nghiệp vụ vẫn dùng TI gốc của báo cáo.
- Mobile xếp thông tin theo nhãn, không ép bảng rộng gây tràn trang.

- Form hồ sơ kỹ thuật hiển thị phân loại/giao xử lý trước khi bắt đầu; một lệnh bắt đầu xác nhận và khởi động TI trong cùng transaction, không tạo bước Chờ xử lý riêng trên giao diện này.
- Khi đang xử lý, thông tin người thực hiện/hạn/chi phí nằm trong heading hạng mục. Phần làm việc chỉ có chi phí thực tế và nút Hoàn thành hạng mục, không có ô nhập kết quả xử lý. Yêu cầu gốc của TI chỉ đọc; không sửa ghi chú riêng tại đây.
- Ghi chú kỹ thuật chung hiển thị một lần dưới thông tin watch, thuộc hồ sơ đánh giá kỹ thuật của SR và dùng chung tất cả TI. Mở ô nhập khi cần, lưu độc lập với hoàn thành TI. Đổi TI không làm mất bản nháp; đóng form khi còn bản nháp phải xác nhận. Lưu từ bản cũ không được ghi đè ghi chú đã được người khác sửa. Không thay thế yêu cầu của khách hàng hay xóa ghi chú/kết quả TI cũ.
- Không dẫn người dùng sang phiếu dịch vụ từ form này. Thông tin bổ sung và lịch sử nằm tại TI tương ứng; báo cáo và nghiệm thu NCC nằm ở cấp phiếu; chỉ hiện phân trang trong form nếu có hơn một trang.

- Form hồ sơ có action Thêm hạng mục ngay trước danh sách TI: chọn danh mục kỹ thuật đang hoạt động và yêu cầu cụ thể nếu cần. Dùng lệnh tạo TI chuẩn, gắn cùng SR/watch, khởi tạo ở Kiểm tra phân loại; bảo vệ bản nháp và mở TI vừa thêm sau khi lưu.
- Không đặt trao đổi nghiệp vụ, comment/reply/mention trong form kỹ thuật này. Thông tin bổ sung không tải dữ liệu trao đổi hay danh sách người dùng. Lịch sử thao tác chỉ đọc, tải riêng theo TI khi người dùng mở phần bổ sung, phân trang bằng thành phần dùng chung.

- Báo cáo NCC không được lồng dưới một TI. Ở cấp phiếu có phần Báo cáo NCC & nghiệm thu, bao quát các báo cáo gốc của SR kể cả khi TI gốc ở trang khác. Mỗi TI chỉ hiển thị giá đề nghị và trạng thái hoàn thành của chính dòng công việc của nó; giá NCC chưa nghiệm thu phải có nhãn riêng. Giữ nguyên nghiệm thu cả báo cáo và giá/phát sinh thanh toán từ lệnh chuẩn.

- Form kỹ thuật phân cấp theo chức năng: thông tin đọc, yêu cầu gốc, dòng giá/trạng thái và lịch sử trên nền trắng; vùng nhập ghi chú, phân loại/chi phí, hướng dẫn NCC và nghiệm thu dùng softSurface xám nhạt. Báo cáo NCC vẫn ở cấp phiếu, không lồng dưới TI.
- Icon thao tác bổ trợ (thêm, sửa ghi chú, mở lịch sử) dùng ADMIN_UI.supportingActionIcon, tương ứng foundation.colors.actionAccent (violet-600). Không dùng accent này cho trạng thái nghiệp vụ hay tô toàn vùng dữ liệu. Hành động xác nhận/lưu chính dùng AdminButton primary; thao tác phụ giữ quiet/secondary chuẩn.

- Hướng dẫn NCC ở cấp phiếu mặc định là nội dung đọc trên nền trắng hoặc action Thêm hướng dẫn NCC. Khi sửa mới mở vùng nhập softSurface và nút Lưu hướng dẫn primary; hoàn tất nghiệm thu không được làm mất bản hướng dẫn đang sửa.

### Cập nhật bố cục form TI (2026-12-10)

- Thanh thao tác trên cùng gồm ghi chú chung và Thêm hạng mục; bỏ heading Hạng mục kỹ thuật bị lặp. Header TI nền trắng, chevron ở cuối hàng, đường phân cách mảnh giữa TI.
- Thông tin Hạng mục / Yêu cầu là nhãn–giá trị căn thẳng trên nền trắng. Không lặp trạng thái báo cáo NCC thành một dòng riêng dưới yêu cầu.
- Thông tin phụ dùng nút icon ba chấm màu slate-600, không card/nền mặc định; mép vùng bấm thẳng với card nội dung khi mở. Đây là ngoại lệ có chủ đích cho công cụ overflow, không dùng icon accent tím cho dấu ba chấm.
- Chỉ hiện nút khi có thông tin/thao tác phù hợp hoặc lịch sử thực sự có dữ liệu. Kiểm tra khả dụng theo TI đang mở, không tải trao đổi/mention. Không lặp form phân loại trong phần phụ trước khi bắt đầu. Nội dung phụ mở trong nền slate-50; lỗi kiểm tra có thao tác thử lại.
- Báo cáo NCC ở cấp phiếu dùng card slate-50, action thêm/sửa hướng dẫn ở góc phải phần đầu báo cáo. Vùng nhập hướng dẫn và nghiệm thu nền trắng bên trong để phân biệt với báo cáo đọc. Giữ draft guard và lệnh nghiệp vụ hiện hành.

### Chốt thao tác phụ và tổng hợp giai đoạn TI (2026-12-10)

- Dùng nút phụ compact “Thông tin thêm” kèm chevron ở góc phải phần nội dung TI đang mở; chỉ hiện khi có thông tin/thao tác thực tế. Mở vùng xám bên dưới, bảo vệ bản nháp. Không dùng dấu ba chấm cạnh tiêu đề nữa.
- Cập nhật thay NCC nằm trong vùng chỉnh sửa của Thông tin thêm; không có lời nhắc chờ NCC cập nhật trên phần thông tin chính. Giữ lệnh hoàn thành chuẩn và chặn bỏ bản nháp khi chuyển vùng sửa.
- Ghi chú chung và Thêm hạng mục gom thành cụm bên phải thanh thao tác gọn; ô ghi chú khi mở chiếm đủ ngang.
- Giai đoạn tổng hợp SR/watch: tất cả TI xong thì Đã xong; có TI đang xử lý hoặc đã xong một phần mà còn TI chưa xong thì Đang xử lý; tất cả chưa bắt đầu mới là Kiểm tra phân loại. TI hủy không tham gia tổng hợp. Trạng thái từng TI không thay đổi.

### Panel báo cáo và chiều ngang form TI (2026-12-11)

- Form phân loại/nhập chi phí dùng đủ ngang nội dung dialog. Thông tin thêm thuộc vùng thông tin Hạng mục/Yêu cầu phía trên form, căn phải trên desktop và xuống hàng trong cùng vùng trên mobile. Ở giai đoạn Đang xử lý nội bộ, nút Thông tin thêm đặt cùng hàng với Hoàn thành hạng mục, đứng trước nút primary; nút phụ dùng type=button, không submit form. Nút phụ không được thu hẹp form.
- AdminGroupedPanel là biến thể nhóm chi tiết độc lập cho vùng báo cáo trong workspace: viền controlBorder mảnh, đầu khối trắng với divider, nội dung softSurface, radius surface từ foundation; không shadow hoặc accent màu mới. Báo cáo NCC dùng biến thể này để tách khỏi TI và các form xử lý.
- Biến thể rows/disclosure của AdminGroupedPanel dùng cho lịch sử Công việc: tiêu đề và số mốc trong cùng header, các cập nhật phẳng có divider; meta, open/onToggle và className là tùy chọn. Các panel hiện có giữ nguyên kiểu mặc định.

- Form báo cáo phía NCC giữ Đề xuất từ shop nền blue-50 với nhãn blue-700 như bản đã duyệt; các hạng mục/giá giữ nền trắng, phân biệt bằng khoảng cách và số thứ tự, giữ đường phân cách slate-100 giữa các hạng mục như bản gốc; báo cáo đã gửi/hoàn tất giữ dạng đọc gọn. Không thay đổi giá, hoàn thành từng hạng mục hoặc quyền shop nghiệm thu.

- Danh sách phiếu NCC có cột Tiến độ dùng ProgressMetric quiet: hạng mục đã xong/tổng số, phần trăm, track mảnh. 100% không thay thế nghiệm thu. Phiếu cũ chưa có dòng báo cáo dùng một mục như form; Chưa xử lý là 0/1. Đã nghiệm thu/hủy dùng tone neutral. Mobile/tablet không ép bảng rộng.

- TI đã hoàn thành: Thông tin thêm đặt cùng vùng tổng kết chi phí thực tế/kết quả cũ, căn phải và sát đáy tổng kết trên desktop; mobile xuống hàng căn phải. Không neo nút vào yêu cầu phía trên khi còn thông tin hoàn thành bên dưới.

- Hồ sơ NCC dùng workspace hẹp với header và form thẳng hàng, hai AdminGroupedPanel cho liên hệ/ngân hàng và mật khẩu. Avatar dùng AdminUserAvatar; các trường xếp hai cột desktop, một cột mobile. Đổi mật khẩu là form riêng, nhập mật khẩu hiện tại và xác nhận mật khẩu mới tối thiểu 6 ký tự; không gửi kèm lệnh lưu hồ sơ. Giữ bản nháp khi lỗi và cảnh báo rời trang.

- Nhịp form kỹ thuật theo Công việc: tiến độ quiet cùng cụm nhận diện watch/SR; heading TI, nội dung và divider thẳng một mép, giảm khoảng cách giữa các TI. Báo cáo NCC cấp phiếu mặc định thu gọn thành NCC/trạng thái/tổng tiền và nút mở; chi tiết, hướng dẫn và nghiệm thu chỉ hiện khi mở. Không thu gọn khi đang lưu hoặc có bản nháp. Tổng tiền báo cáo không lặp lại trong phần mở; lệnh nghiệm thu vẫn cần nút xác nhận riêng.

### Ưu tiên quyết định trong hồ sơ kỹ thuật

- Tiến độ tổng có nhãn Shop hoàn tất; số NCC đã làm chỉ thuộc báo cáo NCC. NCC đánh dấu xong không tự tăng tiến độ shop hoặc tạo thanh toán. TI chưa chốt hiển thị NCC đã làm xong khi có dữ liệu dòng báo cáo hoàn thành, không lặp thêm trạng thái đang xử lý ở cùng heading.
- Đầu nội dung có một bước tiếp theo theo ngữ cảnh: ưu tiên báo cáo đang chờ shop nghiệm thu, sau đó các TI cần phân loại, rồi các TI đang làm. Hồ sơ hoàn tất chỉ hiển thị kết quả. Chỉ gợi ý thao tác người dùng có quyền; không đổi trạng thái hoặc tự thực hiện lệnh.
- Báo cáo SUBMITTED chưa kết thúc tự mở để lộ vùng shop quyết định; bản nháp, yêu cầu bổ sung và đã nghiệm thu mặc định thu gọn. Người dùng vẫn chủ động mở/thu gọn, trừ khi đang lưu hoặc có bản nháp. Sau nghiệm thu/yêu cầu bổ sung thành công, phần báo cáo trở về chế độ theo trạng thái mới.
- Giá từng TI phân biệt Dự kiến / NCC đề nghị / Đã chốt. Tổng hồ sơ chưa xong ghi Chi phí tạm tính, khi hoàn tất ghi Chi phí đã chốt; không thay đổi phép cộng hoặc dữ liệu chi phí hiện tại.

- Chốt vị trí (2026-12-11): header kỹ thuật chỉ ảnh/tên watch/mã SR. Tiến độ Shop hoàn tất nằm bên trái hàng thao tác dưới header; trên mobile có hàng riêng trước các action. Thông tin thêm là disclosure contextual không khung, chevron trước chữ, sát mép trái dưới nội dung TI; không đặt chung form hoàn thành hoặc căn phải theo tổng kết. Bản nháp và kiểm tra khả dụng giữ nguyên.

### Tiến độ thao tác toàn hệ thống

AppProgressProvider dùng một line xanh 4px và phần trăm căn phải cho toàn bộ consumer: phiếu nhập, đơn hàng, vận chuyển, media, kỹ thuật và vận hành. Không dùng icon lớn hoặc thẻ cho từng bước. Tiêu đề và thông báo ngắn; bước đang chạy/lỗi hiện một dòng, danh sách bước nằm trong disclosure Chi tiết xử lý không khung để giữ thông tin kiểm tra và lỗi hàng loạt.

Ưu tiên phần trăm do caller cung cấp; nếu không có, tính số bước done/skipped trên tổng bước (tiến độ xử lý, không phải tỷ lệ nghiệp vụ thành công). Pending/running/error chưa tính hoàn tất; đồng bộ nền không tự thành 100%. Không tăng phần trăm theo timer. Không có số đo thì hiển thị Đang xử lý… với line chuyển động, không bịa số. Clamp số hữu hạn trong 0–100. Lỗi dừng chuyển động, giữ thông báo và chi tiết; reduced motion dùng marker tĩnh.

Chuẩn này áp dụng phản hồi thao tác foreground hiện có qua shared provider, không đổi trạng thái/quyền/callback/hủy, không biến thao tác nhỏ thành modal, không thay loading điều hướng hoặc các progress nghiệp vụ ở bảng/board. Những progress nghiệp vụ đó tiếp tục dùng ProgressMetric theo contract riêng.

### Cover: trình xử lý ảnh thống nhất

Cover có một entry **Xử lý ảnh**. Dùng `AdminFormDialog layout="media"` cho không gian
rộng tối đa 1200px, preview bên trái trên nền trung tính, công cụ trên nền trắng bên
phải, header/footer cố định. Mobile xếp preview trước và công cụ sau; không ép hai
cột. Nút chính xanh **Áp dụng ảnh**, icon công cụ tím, phân nhóm bằng khoảng cách và
line; không bọc từng slider thành card. Nền trong suốt dùng checkerboard có mục đích.

Xóa phông rembg ở ngay nhóm Nền & bóng, không mở modal khác. Capability/POST giữ
PRODUCT_UPDATE; busy khóa thao tác gửi trùng và đóng. Lỗi có retry trong ngữ cảnh,
không thay ảnh đang chọn. Preview phải khớp renderer Sharp và nguồn cutout hiện tại;
không để response cũ thay preview của ảnh mới. Áp dụng chỉ tạo ảnh chờ xác nhận Cover,
không tự xuất bản. PhotoRoom được gỡ khỏi UI/API/tích hợp; nhận diện tên ảnh cũ chỉ
phục vụ tương thích dữ liệu đã có.

Cover đang làm dở phải khôi phục từ Media Core khi mở lại: chỉ đọc binding COVER
DRAFT còn AVAILABLE của đúng watch, lấy bản cập nhật gần nhất và loại Cover đã
xác nhận. Chọn ảnh lưu liên kết nháp vào vùng canonical; không đổi
`storefrontImageKey`, không hoàn tất mục hoặc tự xuất bản. Khi tải lại bản đã render,
dùng chính canvas đó làm baseline trung tính, không suy đoán thông số cũ từ hash
hoặc áp bóng lần nữa. Đọc nháp có loading/lỗi/thử lại; chưa đọc được thì không cho
ghi đè hoặc hoàn tất Cover. Khóa Cover legacy vẫn được hiển thị khi chưa có dòng
ProductImage COVER, nhưng không tự lấy ảnh INLINE bất kỳ làm Cover.

Xóa phông phải giữ góc xoay/lật/bố cục hiện tại. rembg chỉ phân đoạn alpha;
Sharp dựng bóng từ silhouette đã biến đổi. Bóng Mềm, nhẹ phải nhìn thấy được
ở preview và ảnh xuất với cùng ba thanh chỉnh: khoảng cách bóng, độ mờ viền,
độ đậm. Dùng range hiện có trong nhóm Nền & bóng, không thêm card riêng;
Không bóng hoặc chưa có cutout thì khóa các thanh chỉnh. Đổi preset/Đặt lại
khôi phục giá trị của preset; Apply giữ các thông số đang chọn.
Không làm đổi màu chủ thể. Chế độ Không bóng phải bỏ
lớp bóng mới thực sự. Cache phần phân đoạn độc lập với recipe bố cục/bóng.

### Sharp Media: cùng khung, giữ quy trình Media

Cover và Sharp Media dùng `AdminImageEditorWorkspace` cùng token foundation: preview
lớn bên trái, công cụ trắng bên phải, mobile xếp dọc, footer cố định trong
`AdminFormDialog layout="media"`. Media có dải ảnh chọn/chỉnh ở dưới preview,
phân biệt ảnh đang chỉnh với checkbox tham gia xử lý nhóm. Phạm vi thông số
Ảnh đang chỉnh / Ảnh đã chọn phải luôn rõ ràng, không tự đổi phạm vi.

Media giữ preset sáng, độ bão hòa, tương phản, chi tiết kim loại, độ nét, zoom,
xoay, bốn tỉ lệ crop và tinh chỉnh crop hai trục. Crop dùng lưới 3×3 cho vị trí
nhanh; slider tinh chỉnh nằm trong disclosure. Không bọc từng slider thành card.
Giữ thông số riêng từng ảnh, queue tuần tự, cache/lỗi/thử lại, xem lớn 50–400%,
`onBeforeApply` trước `onApply` và bước áp dụng riêng. Preview không tự thay vào
Gallery/Media; không đưa xử lý Cover, bóng/rembg hoặc xác nhận Cover sang Media.

### Portal đối chiếu công nợ vendor

Portal dùng AdminPageCanvas, header gọn, hàng giao dịch phẳng, nền header slate-50 và hover blue-50. Tách Shop cần trả / Vendor cần trả theo từng loại tiền; không dùng một tổng bù trừ. Khoản chưa chốt có nhãn rõ và không biến thành 0 hoặc Đã thanh toán. Tổng theo bộ lọc nguồn/chiều/tìm kiếm, không phụ thuộc tab thanh toán; chú thích phạm vi và thời điểm đọc. Desktop căn cột giá trị/đã trả/còn lại; mobile xếp có label, không ép bảng rộng. Danh sách từng watch hiển thị đủ cùng ảnh inline và hành động mua/bán rõ ràng. Dùng badge thanh toán chung, loading inline tinh tế, lỗi/thử lại và phân trang chung. Thu hồi quyền xóa dữ liệu đang hiển thị.

Dialog tài khoản vendor có quyền công nợ riêng và chọn hồ sơ Khách hàng tương ứng bằng thao tác rõ ràng. Thông báo phạm vi dữ liệu sẽ được chia sẻ. Không tự nối theo tên/số điện thoại, không tự cấp quyền tài chính cho NCC kỹ thuật cũ. Portal công nợ chỉ đọc, không có nút tạo/sửa/duyệt thanh toán hoặc tự xác nhận số dư.


- Công nợ vendor: hiển thị đủ từng watch theo hàng phẳng, ảnh inline AdminListThumbnail 48px (có placeholder khi thiếu/lỗi), tên/SKU/số lượng và nhãn Shop mua từ [vendor] / Shop bán cho [vendor]. Cùng watch có thể xuất hiện ở cả hai giao dịch. Ký gửi và kỹ thuật/dịch vụ có nhãn riêng, không suy từ chiều tiền. Không giấu các watch sau mục Xem đủ, không lặp tổng phiếu cho mỗi watch. Ảnh dùng API riêng tư đúng phiếu/item và quyền công nợ, không dùng media sign chung.


### Area and workspace title hierarchy

Top-level Operations uses `SpaceViewPage splitWorkspace` so its real page root
participates in the shared `AdminPageCanvas workspace` shell-boundary recipe.
Its primary heading sits inside the operation toolbar; mark that row with
`AdminWorkspaceHeadingRow primary` to join the content divider to the sidebar
and right shell edge. Secondary and nested record headings retain their own
spacing. Keep the default Space page layout for non-unified legacy routes.
Verify this wrapper and toolbar nesting for Technical, Payments, Media and
Shipping; a generic management-page fixture is not sufficient acceptance.

Accepted on 2026-12-14 after the Technical/Media preview: keep the white, flat surface. An area title above the left navigation uses `typography.areaTitle` (20px/28px, 700). The current screen title in the content pane uses `typography.workspaceTitle` (16px/24px, 600, body tone). Both remain one line at every viewport; ellipsis is a last resort for unusually long/localized labels, preserving full text in the DOM and a native title tooltip. Actions may wrap independently. No decorative icon, gradient, card or extra eyebrow is required for identification.

Use `AdminWorkspaceHeading navigation` for an area and the default heading for a workspace. `level="section"` retains 14px section headings; compact/filter groups retain 12px. On narrow layouts, the area title remains visible above native navigation instead of being hidden with desktop links. Record names, dialog titles and report headings retain their own semantic scales; do not style all h1/h2 selectors globally. This applies through shared admin navigation and workspace components across domain screens.


### Appearance: Simple và Dark toàn bộ admin

Simple giữ mặt làm việc sáng. Dark áp dụng cùng phân cấp cho toàn bộ admin:
nền trang than xanh, canvas tối, vùng phụ/ô nhập sáng hơn một mức, chữ và
metadata đủ tương phản. Dùng token semantic `ADMIN_UI_FOUNDATION.colors`;
`ADMIN_DARK_COLORS` giữ cùng vai trò, không tự định nghĩa màu tối ở từng trang.
Dialog/portal cũng theo lựa chọn tài khoản. Primary action vẫn xanh/chữ trắng;
trạng thái giữ ý nghĩa và dùng cặp nền/chữ riêng cho Dark. Ảnh/video/canvas
không đảo màu. Rời admin phải gỡ boundary để storefront giữ giao diện riêng.
Adapter CSS cho utility cũ là lớp tương thích, không thay thế token trong UI mới.

Khi kiểm tra appearance phải xét trạng thái thường, hover, focus bàn phím và đang chọn, không chỉ ảnh tĩnh. Tab dùng token text/muted và divider; cột thao tác sticky phải cùng nền hàng ở mọi trạng thái, không giữ nền trắng cố định khi hover. Nút phụ và tooltip phải dùng cặp nền/chữ semantic. Kiểm tra hồi quy: `scripts/smoke-admin-view-tabs.cjs` và `scripts/check-dark-interaction-surfaces.cjs` (Light/Dark, cùng CSS/component production).

Thông báo nhanh: nền trung tính ở cả Light/Dark; chưa đọc dùng chấm xanh và tiêu đề đậm. Hover chuột hoặc focus 500 ms mới tải tooltip; chỉ ghi nhận đã đọc sau khi chi tiết hiển thị. Tải lỗi/rời trước khi hiển thị không đổi trạng thái; lỗi lưu giữ chưa đọc và có phản hồi. Tooltip dùng dữ liệu activity được phép xem: đầu việc, tệp, trạng thái trước–sau, tiến độ, hạn cũ–mới, người và thời gian; không dựng nội dung bổ sung khi dữ liệu không lưu. Click/chạm vẫn mở chi tiết theo luồng hiện tại.


### Midnight Blue — surface and calendar follow-up

The existing `dark` appearance is displayed as **Midnight Blue**; preserve its stored ID and per-user browser preference. Follow [Midnight Blue surface rules](midnight-blue-surfaces.md) for neutral alpha surfaces, sharing panels, website-editor interactions, the 10px overdue marker and the calendar. Use semantic colors for canvas, text and dividers; do not recolor product media or public storefront previews. Calendar adjacent-month cells stay dark, today has one fine outline, category fills are restrained and completed/overdue signals retain their meaning.

## 24. Nhịp phân cách trong Midnight Blue

- Giữ một line semantic ở ranh giới header, thanh điều khiển, header phụ và thanh lưu cố định. Không chồng line của wrapper lên cùng một ranh giới.
- List Midnight dùng khoảng cách, hover và trạng thái chọn để phân biệt item; bỏ line ngang giữa các hàng. Simple giữ line hiện tại. Bảng số liệu cần lưới có thể khai báo `data-admin-keep-grid` và ghi lý do trong PR.
- Form giữ viền input, nút, focus, trạng thái chọn và cảnh báo. Panel nội dung trung tính dùng nền/spacing thay viền bao; header bên trong vẫn có line. Dùng `data-admin-form-panel` cho panel legacy; `data-admin-keep-border` giữ ranh giới có ý nghĩa.
- Thông tin phụ chỉ có một tầng disclosure; nhóm và dạng việc cùng hàng khi đủ rộng, nhãn hiện trong cùng vùng, mobile xếp dọc. Chia sẻ rút gọn khi chưa có người nhận, không đổi quyền hoặc cách lưu.
- Không áp quy tắc này vào storefront, canvas ảnh, lịch hoặc bảng tính nhúng. Không xóa border bằng selector toàn cục theo mọi phần tử.

Đợt áp dụng tổng thể 2026-12-17: xem [audit theo từng file](admin-form-list-audit-20261217.md) và [kết quả kiểm tra](admin-surface-validation-20261217.md). List tự dựng dùng `data-admin-rows`/`data-admin-row`; line nội dung dư dùng `data-admin-content-divider`. Không bỏ line header/toolbar/footer bằng quy tắc theo mọi phần tử. CI `Admin surface boundary audit` yêu cầu phân loại các panel/list mới.

## 25. Shared table and form composition

Use `AdminDataTable<T>` for new tabular lists. A screen supplies typed items,
`rowKey`, column definitions (`key`, label, width, alignment, cell renderer),
selection eligibility and business callbacks. Shared UI owns native table
semantics, column geometry, header/cell padding, row hover/focus/selection,
sticky action background, empty/loading/error/retry states, expanded-row colspan
and responsive scroll/stack behavior. Use stable record IDs; never an array index
or a changing component function as row identity. Do not define a cell component
inside render when it needs to retain local draft state.

Use `AdminTableFrame`, `AdminTableRow`, `AdminTableCell` and
`AdminSelectionCheckbox` when a business row already owns hooks or when Operations
has conditional workflow/payment cells. This is the compound form of the same
shared table, not permission to recreate headers, colgroups or private grid
geometry. The column list and conditional cells must describe the same order.
Only the final action column may be sticky. Portaled action menus remain outside
the scrolling table; do not put an inline menu where it can be clipped.

Choose `mobile="stack"` for readable record/financial lists and `mobile="scroll"`
for dense operational rows. Stacked rows expose header labels beside their values;
identity spans the row. Keep amounts right aligned. Preserve control borders and
focus. Midnight omits row rules, Simple retains them. Optional footer content uses
the existing `AdminListFooter`; the table does not own URL pagination or filters.

Selection is controlled by the domain. Select-page affects eligible visible rows
only and preserves keys outside the page; domain filters may explicitly clear
selection. Locked rows are disabled, partial selection is native indeterminate,
and loading blocks selection. The component never infers permission from a status.
Rows, actions and expanded editors retain stable keys across refresh and reorder.

Use `AdminFormSection` for section heading/description/actions/body,
`AdminFormFields` for responsive field grids and `AdminFormActions` for footer
alignment. Disclosure is controlled by the caller (`open`, `onToggle`), so async
open guards and dirty-state checks stay in their owning domain. Actions are
siblings of the disclosure button, never nested inside it. These primitives do
not create another `<form>`, change submit targets, validation, permissions or
modal dismissal behavior. Existing public `SectionCard` / `AdminCard` adapters
forward to the shared section to preserve callers without duplicating layout.

No shared surface fetches data, opens a service/worker dependency, changes server
sorting/filtering, or stores business state. Keep server pagination and existing
bounded reads; do not add virtualization or blanket memoization without measured
need. Add a shared variant before introducing page-local geometry. Specialized
business content (e.g. vendor line item/detail/cost/remove controls, image canvas,
calendar, financial numeric grid) may keep its own internal layout while using
shared section/table boundaries.

The migrated cohort is recorded in
[admin-shared-surface-adoption.json](admin-shared-surface-adoption.json).
`scripts/check-admin-table-adoption.cjs` prevents those consumers from falling back
to native private table markup. This does not claim all legacy native tables have
been converted. The boundary audit remains the compatibility guard for the rest.
The shared-table CI additionally exercises selection/draft identity, payment
completion, shipment portals, Operations column variants, NCC reporting and the
technical classify/start/complete flow against actual UI with synthetic ports.

### Chat-first work workspace (2026-12-18)
The full Work workspace uses one conversation rail for the named group and direct conversations, the larger chat pane on its left, and a smaller Work pane on its right. Ben is invoked with @Ben inside the source conversation. Work views are selected through one compact counted view menu above the list. Scope/category filters share one disclosure, with grouping and category management inside it; keep one Tạo việc action that reveals the existing create form. Keep structural pane/header dividers; avoid extra cards around the list. On small screens show the conversation roster first, then a separate thread with Back; use the shared bottom navigation described below. Embedded Ben reuses the existing assistant and approval flows; do not open a second dock on this page. List-only Work and other pages retain their current hosts. Preserve membership, drafts, attachments, read cursors, ordering, paging and task editing.

### Chat: inline @ references

The chat composer uses one @ entry for people, Ben and business references.
@watch, @order, @task and @service open an inline, searchable list of the
corresponding domain, with a bounded recent list before a query is entered.
Selecting a result adds a removable reference chip and replaces only its active
trigger, preserving surrounding draft text. Arrow keys and Enter select; Escape
returns to composition. @Ben keeps its existing invocation and authority rules.
Reference lists and lookup remain authorized on the server; selection grants no
access. Sending contains only the reference type and ID, never search metadata.

### Chat media on mobile

The composer offers a direct rear-camera capture control and a multi-select
photo/file control; pasting clipboard images uses the same queue. A selection
shows local thumbnails immediately, optimizes images with the existing Work
Media browser helper, then uploads sequentially through the private chat Media
adapter. Up to four attachments and 10 MB per input file remain the limits.
Nothing is sent until Send. A failed upload remains visible with retry/remove;
retry reuses its upload ID. Pending queues are in-memory, scoped by authenticated
chat store and conversation, and shared by the Work pane and dock. No image bytes
are persisted in browser storage.

Images use Work Media's server normalization (orientation, bounded dimensions,
WebP, EXIF/GPS removal) and the existing MediaStorage service. Chat reads remain
private and membership-aware; this does not publish images into product galleries
or infer a business attachment from an @ reference. Existing retention remains
seven days for ready unsent drafts and 24 hours for unfinished uploads. Sent
attachments are not automatically deleted; a sent-file retention period and
explicit promotion to another business record require a separate agreed policy.

### Mobile conversation navigation

At widths up to 760px the Work chat workspace starts with a full-height vertical
conversation list, showing the group alongside direct conversations. Opening a
row shows a separate thread with a Back button; returning preserves its draft.
Do not render the roster as a horizontal strip above an open mobile conversation.
The shared bottom navigation contains Tin nhắn, Công việc, Đồng hồ, Kỹ thuật and Media (business entries follow the existing Ben permissions), and is hidden
inside a thread to keep the composer available. Deep links and explicit Ben
results open the requested thread directly. A hidden thread never marks messages
read. Desktop keeps its existing panes. The shared AdminManagementPage optional
hideHeadingOnMobile variant allows a workspace to own its mobile screen heading
without duplicating the page title; it is opt-in and used by Personal Work only.

### Mobile business entry and chat notifications

Mobile business navigation is shared by the Work chat workspace and the existing
Ben watch, technical and media lists. Keep 44px touch targets, safe-area padding,
semantic appearance tokens and space beneath scrollable content. Business detail
links preserve their list returnTo; a mobile return action takes the user back to
the last conversation remembered for that signed-in shell. Desktop remains intact.
No new permission is granted by a visible entry or a return URL.

Chat push links open Personal Work at the exact conversation/message. Group OS
notifications per recipient/conversation, deduplicate message keys, and avoid
re-alerting for each replacement. Suppress a push only when a focused visible
client confirms that exact message is visibly inside the current thread; otherwise
show it. Closing a grouped notification requires successful reading through the
latest known sequence. Chat previews do not mark a message read on hover. Existing
membership, history boundaries, mute and server authorization remain authoritative.
Use the existing Ben service worker/subscription flow, with an explicit enable
action and clear unsupported/iOS install/permission states. Do not auto-prompt.
Only an open mobile thread polls message content quickly; the roster and business
lists keep the slower badge refresh. Real-device push delivery and keyboard/camera
behavior still require Android/iOS verification before claiming device coverage.
### Work row identity and creation date contrast (2026-12-17)
Creation dates use the shared AdminListDateTime primary tone (12px, normal weight), matching title contrast in both appearances. The default shared timestamp remains muted elsewhere. Media work containers never use a first-watch thumbnail, even with one watch; watch images belong to individual checklist entries. Other work rows may show an object thumbnail only when exactly one explicit target identifies the work. Multiple targets must not be reduced to an arbitrary representative image.

## Thanh toán tại chứng từ gốc

Chi tiết đơn, phiếu nhập và Watch mở cùng hộp thu/chi của Payment domain. Hiển thị rõ mã chứng từ và tổng tiền toàn phiếu; xác nhận đã thu/chi bằng số tiền cụ thể trước khi ghi. Dùng shared dialog, bảng và badge; không biến nút thành card. Đơn chưa hoàn tất cho sửa giá chốt sản phẩm bằng form gọn, giữ draft khi lỗi và tải lại khi version thay đổi. Chi tiết nghiệp vụ: [source-payments-and-order-prices.md](source-payments-and-order-prices.md).


### Mobile business workspace navigation

Mobile chat reference details use a single photo viewer, not a repeated identity
thumbnail plus the same gallery image. One photo appears once; multiple photos
use a selectable thumbnail strip and an in-place zoom view. Identity, status/code,
public sale amount and small domain-specific fact sections precede bounded line
items. Unknown fields stay absent. Product cost/minimum prices do not enter this
read projection. The full desktop business form is never mounted for this view.
Conversation avatars reuse `AdminUserAvatarStack`'s compact horizontal variant
within the same 56px mobile identity slot as a person, preserving title alignment.

Các trang gốc Công việc, Đồng hồ, Kỹ thuật và Media dùng chung
`MobileBusinessHeader`, `MobileBusinessToolbar` và `MobileBusinessViews` trong
`shared/ui/navigation/MobileBusinessWorkspace`. Trên màn hình tối đa 760px:
header dùng title 20/28, summary 12/18; control có vùng bấm tối thiểu 44px;
ô tìm kiếm nằm một hàng riêng, bộ lọc nằm phía dưới; tab trạng thái cuộn ngang
thay vì xuống nhiều hàng. Màu lấy từ foundation và hỗ trợ Light/Midnight.
Menu dưới là điều hướng giữa các nghiệp vụ, không thêm link “Về tin nhắn”
ở trang danh sách. Nút quay lại trong chi tiết/hội thoại vẫn giữ khi cần quay
về danh sách. Component chung chỉ chuẩn hóa trình bày; query, trạng thái,
phân quyền và hành động vẫn thuộc domain sở hữu.


## Mobile panels — shared contract

All new or modernized admin/Ben mobile dialogs and pickers follow [mobile-panel-contract.md](mobile-panel-contract.md), implemented by `AdminPanel` and the existing `AdminContentDialog` / `AdminFormDialog` wrappers. Short interactions use a bottom sheet; long business details use a full-screen workspace. Reuse the shared geometry, semantic colors, field sizes, focus and busy dismissal behavior instead of per-domain modal recipes.


### Dialog feedback with footer actions

Use `AdminPanelFooter` from the shared AdminPanel module when a dialog needs
save/error feedback beside its commands. Feedback occupies its own full-width
line above the action group; it must not squeeze primary buttons into narrow,
multiline columns on a 320px phone. Existing footer consumers retain their layout.
Domain feedback retains the shared semantic success/error colors and accessible
status/alert roles. Portal content must receive its foundation adapter variables
explicitly when they otherwise depend on a page-local DOM ancestor.

### Shared identity icon library

`SystemIdentityIcon` and its curated registry in `shared/ui/icons` own domain
identity glyphs and their line/soft/color artwork. Palette and base size live in
`ADMIN_UI_FOUNDATION.identityIcon`. Module/conversation identities use their mapped
artwork; Work and Notification classification rows opt into the level-3 colored
line recipe. Action icons retain levels 1/2. Numeric icon levels are independent
of the three identity artwork variants.
`/admin/system/icons` lets Admin select, preview at real sizes and share a design
by URL; selecting a catalogue item is design review, not a global runtime override.
The notification identity is the first integrated consumer; other modules migrate
when their surfaces are reviewed. This approved identity treatment is distinct
from decorative heading icons.

`AdminDataTable rowDividers={false}` is the shared quiet-table variant: spacing,
header and hover/focus retain row grouping while body separators are omitted.
The notification policy console uses this variant and spacing between sections.

The icon catalogue must declare its destination before choosing a visual style.
`SYSTEM_ICON_PLACEMENTS` defines surface names, allowed styles and recommendations.
Three comparable variants are available: line, soft and color. Mobile bottom
mobile navigation permits line only; chat/system identity may use color; record-list
fallbacks use line/soft and do not replace product photos. The `classified-row`
placement registers level 3 for Work/Notification and permits the colored-line
recipe only. Actions retain neutral line icons. Catalogue links include icon, placement and variant. Proposed surfaces
are labelled separately from integrated ones; selection is not a runtime rollout.

Android Web Push status icons are a separate destination in the icon library.
Use a versioned white alpha-mask PNG as badge, never a color identity, opaque
logo or launcher/maskable asset. Label simulated previews and pending physical
verification. See [Android badge acceptance](android-notification-badge.md).

### Module identities in content headers (2026-12-22)

Workspace content titles use the shared 32px color identity from
`SystemIdentityIcon`, resolved by the shell pathname through
`SYSTEM_WORKSPACE_ICONS`. Navigation, section and filter headings do not repeat it.
System icon library includes a Header phân hệ placement, live usage links and
a preview of the same heading component; preview selection remains URL-only.
Notification conversation headers reuse the shared 64px header, title/metadata
typography and gutters. Person/group avatars and line action icons stay separate.
This extends the approved color identity treatment to module content headers,
without adding decorative icons to arbitrary headings or changing record photos.

The desktop chat roster uses the shared area heading for “Trao đổi”, with a 64px
header and 16px navigation gutters. It does not repeat the content module icon.
Conversation headers retain person/group avatars; the mobile roster retains its
approved blue gradient and “Tin nhắn” title.

Owner-approved desktop navigation refinement: workspace menu entries use the same
colored identity as content headers, at 24px versus 32px in the header. Operations
resolves both from its selected domain because its four in-place views share a
pathname. Sidebar area titles remain text only; mobile bottom navigation retains
line icons. The icon catalogue declares desktop-sidebar as a separate destination.
The chat roster header uses the shared creation menu for permission-filtered Create group and a circular overflow trigger for Managed groups. These are workspace actions, not extra options on each conversation row.

Nested status, direction and period filters remain text/count only. Colored sidebar identities belong only to top-level module entries, never compact filter navigation.

### Navigation title alignment and circular roster actions

Area titles align with the leading icon/avatar or label inside their navigation rows, not the row background edge. Shared navigation titles use the same 12px inner inset as links; conversation headers use their row identity inset. Checkbox-led Website section navigation retains its zero inset. The conversation header action uses the opt-in shared quiet circular button shape, with a subtle theme surface, keyboard focus, hover/pressed feedback and the existing touch target. Other quiet actions retain their existing shape.

### Technical case progress summary

Media and Technical case lists use the shared ProgressMetric operation appearance:
a 48×4px track followed by a single-line 12px normal-weight done/total and muted
percentage. On phones use a 40×4px track and 11px figures. Align the track and
figures to the leading edge across all rows; reserve 160px including cell padding
in the compact Operations table. Existing Work/task and quiet/summary consumers
keep their appearances. Technical case list rows show only the progress track,
fraction and percentage, without stage captions or dots below the metric.
Workflow stage remains in the existing navigation, filters and case detail.
Media keeps its existing status column and independent approval semantics.
Active progress is blue. Completed Technical cases use a subtle success fill and
normal body-tone count, without a status caption, check icon, badge or animation. Only
the actual DONE stage supplies this completion tone; numeric 100% never implies
shop acceptance. Media checklist totals likewise do not imply workflow approval.

The Technical owner column displays each actual assigned technician or vendor
with the shared small avatar and name. Read current identity by the projected
issue IDs on the visible page; deduplicate by identity, not display name. Internal
items with no assigned technician use Kỹ thuật. Vendor photos come only from the
explicit VendorTechnicalAccount → User link, never a same-name lookup. Missing
photos retain the shared initials fallback. This is read composition and does not
assign staff, create vendor accounts or change access.

Technical case detail separates each TI with the existing AdminGroupedPanel:
one control-border frame, surface radius, canvas header and soft-surface body,
with 12px between items. Its optional custom header slot retains the domain's
guarded open/close buttons, status and cost; no second disclosure state is added.
Show the assigned technician or linked vendor avatar and name alongside the due
date. Internal items without an assignee retain the Kỹ thuật fallback; never
substitute the current viewer. Expanded form controls keep their original
permissions, validation, dirty-state protection and completion command. Mobile
uses 12px inner body spacing, desktop 16px. Other grouped panels retain their
existing default heading and layout.

Phone Technical cases retain the grouped SR data but use a compact identity row,
matching the Ben Watch lookup rhythm: fixed thumbnail, up to two title lines,
quiet reference/count, inline progress/status and small owner identity. A real
due date sits in its own trailing column, vertically centered beside the identity,
with its overdue signal adjacent and room reserved for that signal so dates align.
Keep progress and owner identity in one compact band, allowing owner names to
truncate when space is tight. Keep dates out of that band and omit empty due labels. Selection remains available;
the identity row opens the existing full case detail. Hide the repeated desktop
field labels, cost and redundant overflow on phones; those remain in the detail
and unchanged desktop columns. Keep each normal row below 170px at 360px, rather
than expanding every desktop field into a labeled card.
Ben Watch lookup on phones uses the existing WatchSaleStatusBadge and actual sale
status code while preserving its existing display label. Do not infer sale state
from localized text or price. Desktop lookup text and other Watch badge callers
keep their current presentation; no new badge palette or status rule is added.

### Split-workspace creation and query placement (owner approved, 2026-12-22)

This replaces the earlier right-header placement of list Create commands. A shared
64px navigation header holds the area title and meaningful creation commands in a
flat plus menu. Secondary management commands use a quiet overflow menu only when
needed. Existing permission conditions, domain callbacks, drafts and native links
remain authoritative; no command is fabricated for a read-only surface. Mua bán
projects supported creation links from the existing account permissions, including
the existing financial-view prerequisites for consignment. Server checks remain
unchanged. Nested editor additions and document Save/Cancel stay local.

The content header owns the current title, search and filters. Shared scoped slots
relocate these same controls rather than creating duplicate state or request owners.
At narrow viewport or pane widths they open from a compact search/filter control;
opening a filter does not increase header height. First-level content and navigation
headers share a primary-title centerline. Optional metadata sits below that line.
Work creation reveals the Work pane, and focus returns to the visible plus trigger.

Apply through AdminWorkspaceChrome, the shared heading/navigation components and
route/directory/operations/chat containers. Notification identity remains 32px;
chat action SVG rules must not resize identity SVGs or their children. Acquisition
uses muted teal from the shared foundation, reserving red for attention/errors.


### Unread entry point (owner approved, 2026-12-23)

The Quản lý công việc navigation item owns the shared coral unread dot for chat
and the Thông báo conversation. The separate topbar bell is removed. The compact
area selector keeps a direct unread-work link, so unread state remains reachable
from other modules. Navigation subscribes to the shared per-user chat store without
claiming a visible conversation or marking messages read. Reading and cross-tab
updates use the existing store refresh path.

UnreadBadge owns non-shrinking count/dot geometry and the common attention color.
Single-digit counts are circular; larger counts grow as pills, capped at 99+. Chat
rows and mobile business navigation reuse it; long labels must not squeeze badges.


### Chat image preview (2026-12-23)

Tapping or clicking a chat image opens the shared AdminImagePreviewDialog rather
than downloading or opening another tab. Retain the authorized file endpoint with
inline=1 for image display; an explicit download action keeps the original URL.
Native modal focus containment, Escape/close and focus return must remain usable
on desktop and touch. Render the modal outside the transcript clipping surface.

Combined-release refinements: Work creation stays inline in the mobile Work header while desktop creation remains in the navigation plus menu, so switching to the mobile Work tab never hides its create action. Website document headings retain intrinsic action width, wrapping and no query-container containment. Nested filter/view portals are owned by their header disclosure; interacting with or escaping a child popup must not dismiss the parent. Empty query hosts render no search button.


### Simple palettes and interaction states (owner approved, 2026-12-23)

Simple offers Gray, Blue and System Purple in the account appearance
settings. The choice is scoped to the account on the current browser and syncs
between its tabs. Missing/invalid values use Gray; blocked browser storage keeps
the choice for the session. Midnight Blue is unchanged and remembers the Simple
choice when switching back.

AdminSimplePalette owns complete header and content recipes. Header text,
metadata, active menu text/underline, hover, focus and search belong to the
header recipe; saturated-header white text must never leak into workspace menus
on white. Content links, selected surfaces, row hover, controls,
primary actions and focus derive from the content recipe. Selected items retain their selection styling on hover. The global header uses
active text and an underline without an active/hover fill; keyboard focus has an explicit outline. Text contrast is
at least 4.5:1 and the focus indicator is at least 3:1 against the canvas.

AdminNavigationProfile applies Simple tokens at the admin root. Shared workspace
navigation, primary/button surfaces and mobile/chat headers consume the same
source. The generated AdminSimpleInteractions adapter covers audited legacy
Tailwind interaction utilities and actual control/row selection; static domain
identities, warning/error/status colors, media and the public storefront retain
their meaning. CSS modules with literal or neutral interaction overrides have
Simple-only adapters. Do not duplicate theme state inside a module.

Run `python scripts/generate-admin-interaction-adapter.py --check` after changing
interaction utilities. The inventory is generated into `.generated/` for review.
Browser acceptance: `node scripts/check-admin-simple-palettes.cjs` exercises the
three palettes, responsive geometry, hover/selection/focus, contrast, persistence,
account isolation, cross-tab updates and Midnight round trips. The local preview
uses real shared/domain components with synthetic records.

Active navigation is not a hover target: only inactive header items get a hover
background. Workspace selection stays fixed when the pointer passes over it.

The owner retained three palettes and removed Teal. Old Teal/invalid stored
preferences fall back to Gray without changing account scope or Dark preferences.
Active text/underline use #E6FBFF (ice blue) on Purple, meeting the 4.5:1 text
contrast target. The owner-requested #0B2F6A active color on Blue remains a owner-approved
contrast exception to that target on the current Blue background.
Keyboard focus remains independently high contrast. Active navigation has no
background fill; workspace selection stays fixed on hover.


### Persistent mobile business navigation (2026-12-23)

The admin shell owns one bottom navigation node for Messages, Work, Watches,
Technical and Media. It stays outside routed content and loading boundaries;
route entry effects apply to content only. WorkChatLayout registers its active
message/work mode, callbacks, unread count and intentional thread hiding through
MobileBusinessProvider. Standalone workspaces keep their local fallback.

Entering ?section=work selects Work synchronously. Switching from right-hand tabs
to Work must not replace or fade the bar, including during slow content loading.
Open-thread hide/back, permissions, badge counts and reduced motion remain intact.
The shell's unread subscription is passive and must not mark conversations read.
Regression: node scripts/check-mobile-navigation-persistence.cjs.



### Desktop palette boundary / mobile restoration (2026-12-23)

The three Simple palettes apply only above 760px. On phones, retain the existing
blue headers, blue interaction/focus colors and unfilled bottom-tab active state.
Do not attach data-admin-palette or apply desktop palette variables on mobile.
Changing or retaining a desktop preference must not recolor a phone. Palette
controls are desktop-only; Simple/Dark mode controls retain their previous scope.
Crossing the viewport breakpoint must remove/restore the desktop variables without
erasing the preference. Dark and persistent bottom-navigation ownership remain
unchanged.


### Shared mobile tab header band (2026-12-23)

Messages, Work, Watches, Technical and Media share MobileTabHeader.module.css: a
64px blue primary band, 20px/28px bold title, 16px title inset, 12px trailing
action inset and 44px touch targets. On mobile there is no secondary status/count/quick-filter row. Move all business views and statuses into the existing header filter panel. Work uses the same dedicated filter button and collapses its tools beneath it; desktop keeps its existing summaries and visible tools. Preserve query values, counts, callbacks and permissions.
Desktop heading layout is unchanged.

Messages keeps 12px of space before the first conversation. Push settings live
inside the existing overflow menu rather than as a separate header bell; the
notification conversation remains in the list. The push menu action opens the
shared native AdminPanel outside the closing menu and returns focus to the
overflow trigger. Subscription/permission flows remain in BenPushControls.

Acceptance: node scripts/check-mobile-tab-headers.cjs covers all five bands at
320/390/760, secondary filters, no overflow, push-menu/dialog/focus and retained
group creation.


### Minimal workspace sidebar (2026-12-23)

Workspace area menus use plain text without module icons. Area-level selection
retains ARIA/current-route semantics but has no filled selected card, including
hover over the selected parent. Only nested filters/stages receive a selected
surface. Apply this in shared route/view navigation and the Operations workspace;
keep destination icons in the content header and mobile bottom navigation.


### System health destination (2026-12-23)

Technical status notifications (`SYSTEM_` / `JOB_`) belong to System → Tình trạng
hệ thống, including historical records; they are excluded from the user's business
inbox, its summary and mark-all-read scope. Personal Ben permission requests stay
in the user inbox. Keep the existing staff/System permission boundary and scope
notification history to its recipient; admin-only history remains admin-only.

System's global menu shows the shared badge as an orange dot. The health menu
entry shows the same active-incident total as a red count badge. Counts represent
unresolved incidents, not unread messages: opening/reading the page never clears
them. Pair failure/recovery by explicit incident identity (including legacy
storefront dedupe keys); unrelated jobs must not collapse by title/time. Monitor
state can confirm recovery when notification delivery/history is incomplete.
Stale/missing observations must never be presented as healthy. User inbox archival
must not hide unresolved technical alerts. Push links lead to System health;
Zalo rules and business notification recipients remain unchanged.


Shared view-filter tabs keep a transparent surface in every palette and appearance.
Selection uses accent text and a2px underline; hover never adds a selected card.
Exclude `.admin-view-tabs-item` from generic filled-selection adapters while
retaining keyboard focus, pressed semantics and ordinary nested list selection.
Regression: node scripts/system-health/tab-appearance.cjs.


Admin user avatars: user list DTOs carry the existing avatar value into the shared
AdminUserAvatar. Existing-user editors expose image preview, upload/replace and
remove controls only for ADMIN; both staging and avatar-field updates enforce
that role server-side. File selection stays local until Save; staging must not
update the account. Cancel retains the saved avatar. Save retries reuse staged
bytes after an account-update failure. Accept JPEG/PNG/WebP up to5MB, decode
within16MP, orient and normalize to512px WebP without embedded metadata using
the existing media storage. New references are target-user-bound managed keys;
unchanged legacy references remain valid. Never delete an old/shared avatar.
Regressions: node scripts/check-admin-user-avatar.cjs; node scripts/user-avatar/browser.cjs.

### Visual regression corrections (2026-12-23)

Operations navigation uses the same navigation font/line-height tokens for module
labels and stage children; no independent13px override. Technical case progress
uses the shared operation appearance described above. Only the completed track
has a subtle success color; omit stage captions and dots from list progress cells.
Preserve real done/total/stage.

Users render friendly, deduplicated role labels through shared role presentation,
never internal role codes; role IDs still own editing/authorization. Personal
storage belongs in a separate named column, with its existing edit action.
AdminSearchField is shared by Users and SpaceFilterBar; native search submission,
controlled queries, permission guards and clearing remain owned by the caller.

Notification items follow the compact feed recipe above: flat canvas rows,
level-3 classification icons, retained photos and explicit read-state behavior.
Mobile uses one64px header without a secondary quick-filter/count row. All status/view controls are reached from the header filter button. Collapsed panels reserve no space; retain one header-to-content gap and preserve desktop summaries.

Mobile Work list refinement: the header filter panel exposes Status, Scope and Work
category as direct labeled fields, without another filter popup or nested view
menu. Desktop retains its existing tools. Mobile rows prioritize a two-line title,
schedule/sharing and checklist progress; creation date and internal CV code stay
in contextual details. Category identity uses the shared level-3 colored line
glyphs (WatchShop/storefront, cafe/cup, event/calendar, personal/profile, Codex/code
and the known domain glyphs), retaining an accessible category label. Work uses
24px glyphs and Notification rows use20px; both use the same identity palette. Do not create an unrelated
colored avatar alphabet or hide actionable overdue/attachment/sharing indicators.

Work category identities reuse SystemIdentityIcon and its managed level-3
catalogue placement. Distinct category glyphs carry meaning rather than repeating
the generic watch glyph. Layered white artwork on colored circles remains the
module/conversation `color` variant; classification rows use colored lines.

Mobile Work exposes viewing filters, quick creation and quick updates. Category/color management and work merging are desktop-only entry points, excluded from the mobile filter panel. This is a presentation decision, not an authorization change.

Mobile business header commands use the same44px circular target,22px glyph, transparent rest state and subtle white selected/pressed surface. Work filter and command menu follow the same recipe as Watch/Technical/Media. WatchShop module/header identity uses the original layered white storefront with its striped awning and a small watch dial at the lower right, on a warm terracotta-red brown background.

Mobile Work title search shares the authorized list predicate and pagination query/cache key, with a120-character limit. Search combines with status/scope/category and refreshes counts; it does not search only the currently loaded page.


Chat bubble appearance belongs in Profile > Giao diện, available for both Simple
and Midnight Blue on desktop and mobile. Offer two native-radio choices with a
small live swatch: soft light blue and vivid violet/blue gradient with white text.
The browser/account-scoped setting is independent of header palettes and applies
to own text bubbles, captions, timestamps and mentions in workspace and dock.
Keep incoming bubbles, real media, quote/reference surfaces and read/send behavior
unchanged. Preview/runtime share the same tone registry. This is not a server
profile, account-permission change or cross-device synchronization.

### Watch Media action hierarchy

The Media workspace keeps its global review as the primary header action. Title/SKU
regeneration, contextual daily work, reshoot, return and withdrawal use the shared
AdminRowActionMenu. Keep permission, availability, confirmation and busy guards.
Section headers show only a compact saved/completion Badge (variant="status"), without decorative
camera icons or competing primary controls. A section footer owns primary
completion and an icon-only quiet Save draft action (tooltip and accessible name) shown only while dirty. Completed
sections omit the completion action; uncertain states offer recheck in the footer.
This is layout only: no new autosave, tab advance or changes to completion receipts.
Other Watch editing modes retain their existing header controls.

The shared Badge status variant follows foundation badge metrics: 12/16px at 600,
4px/8px padding, 24px minimum height and 6px radius, without shadow or heavy ring.
Saved/incomplete and loading use neutral; unsaved/uncertain use attention; confirmed
completion uses success. Colors use theme variables in both appearances. Existing
legacy badge callers retain their current rendering until deliberately migrated.

The compact Watch gallery toolbar uses shared level-2 flat quiet icon actions
as Save and form overflow for both NAS selection and Sharp editing. Keep accessible
names, tooltips and empty-gallery/locked disabling; non-compact pickers are unchanged.

Cover media editing uses the same level-2 flat quiet icon actions as Gallery for choosing/replacing and processing its image. Keep the thumbnail, actions and compact storefront visibility control together without nested cards. Retain visible eligibility warnings and confirmation before publication. Completed, clean media sections omit empty action footers.

Storefront profile eligibility and the Watch editor use the same saved media
completion receipt. A legacy publish binding without progress may inherit the
receipt from its immediately preceding completed processing round. Never infer
completion from a title/spec or skip a newer incomplete/withdrawn round. The
publication transaction locks and rechecks both the current binding and the
receipt source; the UI must not promise completion from a different receipt.
While the form has unsaved changes, show the saved-data warning instead of a
definitive eligibility claim. Keep the existing confirmation and server checks.

Media approval with a confirmed Cover checks current storefront visibility. When
hidden, use the shared confirmation dialog to warn that customers cannot see the
product and offer an unchecked “Bật hiển thị sản phẩm trên storefront sau khi duyệt”
option. Confirming without selecting it approves media only; Cancel/Escape performs
neither operation. Already-visible products do not get an extra prompt. Missing
Cover, unavailable status or missing publication permission must not enable the
option or remove an actor's existing ability to approve media only.

Publication runs only after successful media approval, through the existing
storefront-publish command and its current permission/profile/Cover/price/eligibility
guards. Approval failure never publishes. A later publication failure is shown as
“Media đã duyệt · Chưa xác nhận bật storefront”; retry checks current visibility
and retries only publication, never approval. Manual and review-triggered changes
keep the Cover visibility switch synchronized. Apply the same decision to Watch
review and Watch-item approval in the Media board; standalone Media posts retain
their own publishing flow.

Notification policy channel cells use shared AdminSwitch for direct saving. Keep unsupported/unconfigured channels as explanatory text. Preserve the full recipient scope, server authorization, version conflict checks and audit on each save; retain prior state on failure and disable conflicting edits while a request is pending.

Personal Events have a compact announcement flow: title, body and chat/role audience groups, without task deadlines, progress, checklists, object links or automatic calendar synchronization. Resolve current active TASK_VIEW/ADMIN recipients on the server at send time, deduplicate overlapping groups and grant VIEWER shares atomically. Group selection snapshots current membership; later membership changes do not silently alter existing grants. Sender must currently belong to each selected chat group. Preserve dated legacy events and calendars. Reuse the shared form dialog, button primitives, user identities and actual detail-open receipts; owner sees individual seen/unseen state, other recipients do not gain receipt access. Notification delivery follows existing channel preferences and targets selected recipient snapshots. Repeated create requests retain the request ID and cannot create duplicate events.

### Unified Operations and unpaid cases (2026-12-30)

The global navigation has one Vận hành entry. Its workspace contains Đơn hàng,
Phiếu nhập, Ký gửi, Kỹ thuật, Media, Vận chuyển and Thanh toán, each filtered by
its existing read permissions. Trading-only users retain a direct permitted
landing; TASK_VIEW alone does not reveal financial amounts or counts. Existing
routes, bookmarks, source editors and business commands remain valid.

Use AdminRouteWorkspace/AdminWorkspaceNavigation for route-backed lists and the
existing OperationWorkspaceLayout for in-place operational views. Both use the
same entry catalogue, order, navigation typography, shared split geometry,
resize behavior and `admin:operations:menu-width:v1` preference. Global menus
never repeat Mua bán. Nested filters keep the existing flat, neutral navigation
recipe; a count is a plain numeral, not a badge or colored status icon. On narrow
frames use the shared native area/filter selects, with no horizontal overflow.

Every Vận hành group starts with Tất cả in its selected submenu/native stage
selector. It is a read filter, never an extra workflow state, transition or
permission. Orders, acquisitions, consignment direction and Technical retain
their existing All semantics. Media, Shipments and Payments add a true aggregate
list across their existing stages; default to All when no stage is specified in
the OPERATION hub, while explicit stage URLs and legacy spaces remain valid.
Board views select All because their existing columns already span the stages.
All keeps query/type filters and resets paging; switching out of Cần thu/Cần chi
clears their stage-derived direction. Independent direction filters selected
outside those stages remain active. Permission/financial scopes, positive-payment
eligibility and completed-history retention stay with their existing readers.
The Media All view exposes the existing completed-history range selector.

Aggregate lists paginate the complete eligible result once on the server, with
stable tie-breaking and matching search/status totals. Do not concatenate one
page from every stage or re-slice an already paginated page in the browser. Keep
per-column board pagination intact. Pending counts remain unknown. In All,
changing a record's stage refreshes the current query without treating it as a
record removed from the whole list or decrementing the aggregate total. Row
commands retain their real stage/workspace ownership and existing guards. Bulk
actions use the current visible DTOs; paging/filter changes clear stale selection
and never submit cached row snapshots from other pages.

Keep the name Vận hành. Its shared identity uses the Network glyph: a central
coordination point connected to the business areas. Global navigation, workspace
identity and System icon catalogue use the same OperationsGlyph export. Preserve
the established placement-specific icon levels, strokes, colors and surfaces;
this identity change does not turn quiet action icons into identity badges.

Add Chưa thu đủ under Đơn hàng and Chưa thanh toán under Phiếu nhập, Kỹ thuật
and Vận chuyển only when the viewer has that business's existing payment VIEW
permission or PAYMENT_VIEW_ALL/ADMIN. Ký gửi keeps its existing Chờ quyết toán
status and settlement flow. Media has no invented debt status or empty financial
submenu without a linked payable source. Preserve per-scope CREATE/UPDATE/DELETE
checks in the existing payment commands; navigation never grants those rights.

Ký gửi exposes only Tất cả / Nhận ký gửi / Gửi đối tác in its nested sidebar.
Do not stack a second full lifecycle menu beneath the direction choices. Keep
all existing lifecycle values, including Chờ quyết toán, in one compact native
status selector in the list toolbar. Use AdminIconSelect showValue so the current
status remains readable, with the same quiet/focus/touch behavior as other toolbar
controls. On mobile the selector follows the shared list-controls disclosure;
the sidebar keeps only the native direction selector. Changing direction retains
status/search; changing status or submitting search retains direction and other
list scope, removes detail/create parameters and resets paging. History restores
both the status selector and search text. Lifecycle commands, financial visibility,
settlement behavior and permissions stay with their existing domain owners.

Route-backed Đơn hàng/Phiếu nhập/Ký gửi lists own local Next loading boundaries.
While their data streams, reuse TradingWorkspace for the permission-filtered
menu, nested stages, native selects and saved split width. Keep the shared admin
top navigation mounted; show AdminNavigationLoading embedded only in the content
pane, with parent-owned gutters. Ordinary same-tab route transitions must not replace the workspace
with the admin-wide loading surface or request a new document. Pending frames
retain authorized financial menu labels without fetching counts or displaying
invented totals. The committed page remains the sole owner of those count reads;
existing page/API guards and business commands remain unchanged.

Unpaid membership is financial and independent of workflow stage. Read canonical
positive UNPAID Payment records with the same business-scope ownership predicates
as the central payment reader. Group by order/acquisition/shipment; Technical
payments for multiple TIs and direct service payments group under their SR.
Distinct SRs with identical watch titles remain distinct cases. Shipment payments
that also reference an order belong to Shipment, preventing duplicate attribution.
Normalize valid shipment UUID identities; retain unresolved source identities
rather than silently dropping an outstanding payment. Do not infer debt from a
workflow being DONE, estimated cost, missing cost or lack of a payment record.

One list row represents one case. Partial settlement retains the case while a
positive UNPAID record remains; settling or cancelling its final outstanding
record removes it only from the unpaid view. PAID, COLLECTED, REFUNDED, CANCELED,
zero and negative rows do not enter this view. Never label an unpriced/no-payment
case as paid. Backend aggregation keeps decimal amounts exact and separates every
currency and IN/OUT direction; do not net receivables against payables or convert
currencies. The UI uses passive AdminMoney and explicit Cần thu/Cần chi (Còn thiếu
for unknown direction), with no new financial lifecycle, ledger or write action.

The page and API reuse authorizePaymentOwner's VIEW guard. Invalid areas fail
closed; API reads are private/no-store, parameterized and bounded to 20 records
by default, at most 50. Case totals and menu counts come from SQL grouping, never
from the loaded page or search result length. Search/pagination retain a separate
unfiltered case count. Missing/failed counts stay unknown, and a read failure
shows retry rather than an empty/paid state. Queries are SELECT only: no cycle
creation, projection repair, schema migration or settlement side effect.

Rows retain the shared flat table, thumbnail fallback, readable title, one quiet
reference/count band and an amount column. On phones keep identity and debt in
adjacent columns, omit repeated desktop labels and the update timestamp, and
truncate reference/title as needed without hiding amounts or their currency.
Opening a case uses AdminContentDialog and a separately paginated list of the
actual outstanding payments. Show a TI description when available; recipient
text comes from the payment, never a later reassignment of its source TI.

Xử lý thanh toán links to the existing central payment workflow using the exact
Payment ID and its direction, with prefetch disabled. Unknown-direction legacy
records stay visible with Cần xác định thu/chi instead of guessing a settlement
shortcut. The new view never
submits or duplicates a settlement command. Returning/refreshing reads current
membership; focus refresh belongs to the visible list or detail, not both, and
there is no interval polling. Abort superseded requests and do not render an old
area/case response under a newly selected one. Technical stage links use validated
`tiCaseScope` (ALL/INSPECT/PROCESSING/DONE) and the same existing list state.
