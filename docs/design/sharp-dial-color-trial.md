# Sharp dial color trial

The Gallery Sharp editor offers an optional “Màu dial · thử nghiệm” disclosure for Watch processing endpoints with exact server previews. It is disabled by default. Each source image has its own ellipse and color recipe. Batch tone adjustments preserve other images' individual masks; changing crop, rotation, zoom or crop offsets clears affected masks so stale coordinates cannot recolor the wrong region. Reset clears the correction.

Coordinates are percentages of the final auto-oriented, rotated, cropped and resized output. The overlay measures the contained image (excluding letterbox margins) and uses physical-pixel ellipse rotation. Click the preview to position the center; use X/Y, width/height and angle sliders to fit the dial. Hide the guide to inspect the result; the guide is never sent to the processor or burned into output.

The server normalizes bounded finite parameters and six-digit hex colors. It detects the dominant green/blue hue inside the feathered ellipse, including muted green casts, and adjusts matching pixels toward the target hue, saturation and lightness. Exposure is calibrated from the selected region with a bounded gain, retaining shading within that image. Neutral markers, red details and bright highlights are excluded heuristically; inspect real photographs before applying. A mask with no matching pixels returns an actionable error instead of silently exporting an unchanged image. The normalized enabled recipe carries server-owned algorithm version 2 so derivatives cached under the old algorithm are not reused. Disabled recipes remain unchanged. The reference guides color, rather than replacing the dial with a flat fill.

Processing runs after existing tone/detail/crop/resize operations and before final JPEG encoding. When disabled the old pipeline and normalized recipe remain unchanged. Enabled parameters participate in the existing recipe hash and derivative cache. Original-source retention, permissions, binding validation, sequential batch processing and explicit Apply are unchanged. There are no external AI requests, quota charges, schema migrations or runtime dependencies.

## Staging verification

1. Deploy this PR to staging through the existing staging procedure. No new env variables are needed.
2. Open a Watch's Gallery in Media, open Sharp, and select one source photograph.
3. Open Màu dial, enable it, fit the ellipse to the face, keep the navy reference or choose a six-digit color, and adjust strength/lightness.
4. Wait for the exact preview. Hide the guide and compare with Trước xử lý; inspect hands, white indices, red details, case/bracelet and background.
5. Generate the active preview, inspect it enlarged, then explicitly Apply into Gallery. Verify the source remains available and the resulting image matches the server preview apart from resolution/JPEG quality.
6. Change to another photograph: it must not inherit the ellipse. Try a batch tone adjustment and verify masks remain per-image. Changing crop/rotation must turn correction off until reselected.
7. Disable/reset correction and check that ordinary Sharp behavior remains intact. Check the editor at phone widths as well as desktop.

Automated coverage: finite bounds/default-off recipes; untouched source buffer, outside-mask pixels, neutral/red details and alpha; physical ellipse rotation and relative shading; real Sharp crop/rotation output and disabled byte compatibility. The actual editor browser regression checks per-image payloads, batch-mask isolation, letterbox geometry, click coordinates, geometry invalidation, sequential processing and explicit Apply at 320/390/768/1440.

This is a trial for Gallery Sharp. Storefront-cover composition and PhotoRoom/rembg flows are unchanged. No staging/production deployment or real media processing is performed by the coding task.
