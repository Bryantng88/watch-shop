import sharp from "sharp";
import { normalizeCoverImageTone } from "../shared/cover-image-tone";

/** Adjust only RGB; alpha and near-white background pixels retain their exact values. */
export async function applyCoverImageTone(
  source: Uint8Array,
  value: unknown,
  baseline?: unknown,
) {
  const tone = normalizeCoverImageTone(value),
    base = normalizeCoverImageTone(baseline);
  if (
    Object.keys(tone).every(
      (key) =>
        tone[key as keyof typeof tone] === base[key as keyof typeof base],
    )
  )
    return Buffer.from(source);
  const { data, info } = await sharp(source)
    .toColourspace("srgb")
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const rgb = Buffer.alloc(info.width * info.height * 3),
    alpha = Buffer.alloc(info.width * info.height);
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
    rgb[j] = data[i];
    rgb[j + 1] = data[i + 1];
    rgb[j + 2] = data[i + 2];
    alpha[i / 4] = data[i + 3];
  }
  const gain =
    (1 + tone.contrast / 100 + (tone.metalEnhance / 100) * 0.35) /
    (1 + base.contrast / 100 + (base.metalEnhance / 100) * 0.35);
  const bias =
    128 * (1 - (1 + tone.contrast / 100 + (tone.metalEnhance / 100) * 0.35)) +
    (tone.metalEnhance / 100) * 5 -
    gain *
      (128 *
        (1 - (1 + base.contrast / 100 + (base.metalEnhance / 100) * 0.35)) +
        (base.metalEnhance / 100) * 5);
  let pipeline = sharp(rgb, {
    raw: { width: info.width, height: info.height, channels: 3 },
  })
    .modulate({
      brightness: (1 + tone.brightness / 100) / (1 + base.brightness / 100),
      saturation: tone.saturation / base.saturation,
    })
    .linear(gain, bias);
  const detail = Math.max(0, tone.sharpen - base.sharpen),
    metal = Math.max(0, tone.metalEnhance - base.metalEnhance);
  if (detail || metal)
    pipeline = pipeline.sharpen({
      sigma: 0.35 + detail / 12 + (metal / 100) * 0.5,
    });
  const adjusted = await pipeline.raw().toBuffer();
  const exponent = (1 + base.shadows / 100) / (1 + tone.shadows / 100);
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
    // Opaque imported covers can contain a baked white canvas. Keep it white.
    const amount = Math.min(
      1,
      Math.max(0, (255 - Math.min(data[i], data[i + 1], data[i + 2])) / 10),
    );
    for (let c = 0; c < 3; c++)
      rgb[j + c] = Math.round(
        data[i + c] +
          (255 * Math.pow(adjusted[j + c] / 255, exponent) - data[i + c]) *
            amount,
      );
  }
  return sharp(rgb, {
    raw: { width: info.width, height: info.height, channels: 3 },
  })
    .joinChannel(alpha, {
      raw: { width: info.width, height: info.height, channels: 1 },
    })
    .png()
    .toBuffer();
}
