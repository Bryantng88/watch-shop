# Personal Work classification and quick creation review — 2026-12-09

The requested distinction is a named checklist kind within a group. WatchShop
remains the parent group; Xử lý media and Xử lý đơn hàng are the two built-in kinds.
The separate legacy ORDER domain/ORDER_PROCESSING selector is not this catalog.
The catalog is name/color/classification, not an executable workflow editor: media
requests and purchase-request handling retain their existing source-owned behavior.

The additive nullable PersonalWorkCategory.parentKey field reuses existing category
ownership and the TaskItem.personalCategoryId relationship. Null preserves existing
top-level custom categories. WATCHSHOP identifies a user-owned child kind; no other
parent is accepted in this release. The migration includes a database CHECK.

The two presets are virtual until a user selects/customizes one. Reads do not seed
accounts or data. Selected presets materialize a row for that user. Users can rename
and recolor their own presets and create/manage additional named kinds. Presets
cannot be deleted; custom kinds require a replacement when deleted. Existing task
IDs, titles, checklists and history are preserved. Group colors retain their
existing ADMIN-only global policy; child-kind colors are private to their owner.

Projection returns both category (WatchShop) and workKind (child label/color).
Legacy media and source-linked purchase-request work receive the appropriate kind
presentation without rewriting their stored type or classification. No arbitrary
title-prefix inference determines classification. Source-owned media/order tasks
keep their existing classification safeguards. User kinds use the common checklist,
progress and completion format; defining one never grants operational permissions
or creates business requests/automation rules.

The visible Loại việc & màu action opens management directly, rather than hiding it
inside filters. Creation/edit/calendar expose a Dạng việc selector within WatchShop.
Rows show the structured label/color as a title prefix and do not duplicate an
already matching generated prefix. Filters match both parent group and child kind;
colors follow the kind in rows/calendar. Supplementary free-text tags are separate.

Codex's tagging checkbox, worker/configuration copy, task panel, and new-create
category are temporarily absent from the Personal Work UI. Stored historical tags,
runs, backend configuration, and active job execution are not rewritten or disabled.

On viewports up to 640px quick creation starts with title and one summary/actions
row. Lịch và phân loại expands parent/kind and the schedule summary.
Values persist across collapsing, errors, and retries. Required event date validation
opens the schedule editor before focusing it. Duration and supplementary labels share the same schedule editor; reminders for quick creation default to 60 minutes before, without a selector;
there is no separate options/gear control. Desktop keeps the editable fields visible.

Desktop quick creation also uses one schedule summary, such as Hôm nay · 09:00–10:00,
instead of permanent date/all-day/time inputs. Its existing floating-panel primitive
holds a compact Theo giờ / Cả ngày / Nhiều ngày selector, one date input and optional Bỏ lịch. Day mode hides time inputs; multi-day mode reveals duration beside the mode selector. Values update
the summary immediately; explicit state validation blocks invalid time ranges and
undated events even when the portal is closed. Escape closes only the schedule,
without dropping the create draft. The floating panel ignores an unrelated input's
internal caret scroll; page/ancestor scrolling and window resize reposition it rather than discarding the open editor. Google Calendar connection uses a distinct link
icon; parent/kind/color management retains its own settings icon.

## Image upload 413

The pictured text is emitted specifically on HTTP 413. The source picker permits
10 MiB, while a proxy can reject the request before the application/Sharp handler.
The checked-in staging admin proxy permits 32 MiB; the live gateway configuration
has not been inspected or changed in this task. Repeatedly sending the same original
file does not address a gateway size limit.

Large source images are now prepared in the browser before FormData submission:
up to 2048px on the long edge, WebP quality steps, and at most 900 KiB with room for
multipart headers below a 1 MiB ingress budget. Smaller files are unchanged; source
validation still permits JPEG/PNG/WebP up to 10 MiB. Preserve filename, orientation,
transparency and the prepared File for idempotent retry. Reject animated WebP/PNG rather
than flattening it. The server still owns authorization, limit checks, image decode,
EXIF/GPS removal, final Sharp output and storage verification. No upload event/worker
or API permission change is introduced.

This reduces payloads; it does not prove every live proxy limit. If 413 persists on
staging, inspect the active admin ingress limit before changing deployed configuration.
Original local files are untouched; uploaded work images remain optimized attachments.

Mobile follow-up: native date/time controls and their grid labels can shrink to zero min-width; touch inputs use 16px text to avoid iOS focus zoom. Responsive create coverage includes touch widths 320/360/375/390/414 and 640×360 landscape plus 768px, checking page/form/popup horizontal overflow, popup vertical bounds, collapsed height, all three item types and saved payloads.

Task rows give the title its own two-line area. Parent/kind, sharing, schedule and progress stay in metadata. Default labels shorten to Media / Đơn hàng without renaming stored categories. Media watch counts are unique IDs from actual watch executions and validated daily checklist context, scoped to the viewer's visible parent/entries. Multiple steps for one watch count once. Automatic media/day titles display Xử lý N đồng hồ when a real count exists; custom batch names remain intact, and unknown counts do not manufacture a total. Stored titles and detail/editor titles are unchanged.
