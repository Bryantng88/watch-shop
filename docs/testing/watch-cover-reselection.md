# Cover selection recovery

A processed Cover draft can live in canonical storage, outside the source folder
shown by the picker. Previously, its preselected key filled `maxSelection=1` and
clicking another image silently did nothing. One-image selections now replace
the previous key; deselection and multi-image caps remain unchanged.

After processing, **Dùng ảnh trước xử lý** saves the available processing source
as a new draft through the existing authenticated draft endpoint. Selection and
recovery clear geometry state and editor errors. Neither action confirms the
public Cover; the operator must still explicitly confirm it.

This is recovery from a bad segmentation, not a change to the rembg model or a
claim that its mask quality has improved. A recovered source is the available
immediate source, which can itself be an earlier rendered canvas.

Regression checks:

- `node scripts/check-media-browser-responsive.cjs`: real picker replaces an
  invisible canonical draft and an existing visible selection, can deselect,
  and retains multi-selection caps, disabled entries and responsive behavior.
- `node scripts/check-rembg-availability-ui.cjs`: actual Cover component uses
  the application's stylesheet; recovery posts the saved source and does not
  confirm the public Cover, alongside existing processing/adjustment checks.
- `node scripts/check-rembg-cover-trial.cjs`: existing rembg isolation, failure
  and derivative-cache checks. Does not evaluate real-photo mask quality.
