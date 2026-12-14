import {
  normalizeDialColor,
  type DialColorAdjustment,
} from "../shared/dial-color";
const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function hsl(r: number, g: number, b: number) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    d = max - min,
    l = (max + min) / 2;
  if (!d) return [0, 0, l];
  let h =
    max === r
      ? (g - b) / d + (g < b ? 6 : 0)
      : max === g
        ? (b - r) / d + 2
        : (r - g) / d + 4;
  h *= 60;
  return [h, d / (1 - Math.abs(2 * l - 1)), l];
}
function rgb(h: number, s: number, l: number) {
  const c = (1 - Math.abs(2 * l - 1)) * s,
    x = c * (1 - Math.abs(((h / 60) % 2) - 1)),
    m = l - c / 2;
  const v =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  return v.map((n) => Math.round((n + m) * 255));
}
/** Coordinates refer to the final oriented/cropped/resized frame. No pixel outside
 * the feathered ellipse or outside the cyan/blue hue band is recolored. */
export function applyDialColorPixels(
  data: Buffer,
  width: number,
  height: number,
  channels: number,
  input: DialColorAdjustment,
): Buffer {
  const p = normalizeDialColor(input);
  if (!p || p.strength === 0) return data;
  if (
    (channels !== 3 && channels !== 4) ||
    data.length !== width * height * channels
  )
    throw Error("Invalid dial pixel buffer");
  const output = Buffer.from(data),
    cx = (width * p.x) / 100,
    cy = (height * p.y) / 100,
    rx = (width * p.width) / 200,
    ry = (height * p.height) / 200;
  const rad = (p.angle * Math.PI) / 180,
    cos = Math.cos(rad),
    sin = Math.sin(rad),
    extentX = Math.hypot(rx * cos, ry * sin),
    extentY = Math.hypot(rx * sin, ry * cos);
  const [targetHue, targetSaturation] = hsl(
    parseInt(p.target.slice(1, 3), 16),
    parseInt(p.target.slice(3, 5), 16),
    parseInt(p.target.slice(5, 7), 16),
  );
  for (
    let y = Math.max(0, Math.floor(cy - extentY));
    y < Math.min(height, Math.ceil(cy + extentY));
    y++
  )
    for (
      let x = Math.max(0, Math.floor(cx - extentX));
      x < Math.min(width, Math.ceil(cx + extentX));
      x++
    ) {
      const dx = x + 0.5 - cx,
        dy = y + 0.5 - cy,
        r = Math.hypot((dx * cos + dy * sin) / rx, (-dx * sin + dy * cos) / ry);
      if (r >= 1) continue;
      const i = (y * width + x) * channels;
      if (channels === 4 && data[i + 3] === 0) continue;
      const [h, s, l] = hsl(data[i], data[i + 1], data[i + 2]);
      const mask =
        (1 - smooth(0.85, 1, r)) *
        smooth(155, 180, h) *
        (1 - smooth(250, 270, h)) *
        smooth(0.08, 0.24, s) *
        smooth(0.025, 0.075, l) *
        (1 - smooth(0.78, 0.94, l));
      const amount = (mask * p.strength) / 100;
      if (!amount) continue;
      const hue =
        (h + (((targetHue - h + 540) % 360) - 180) * amount + 360) % 360;
      const color = rgb(
        hue,
        s + (targetSaturation - s) * amount,
        Math.max(0, Math.min(1, l * (1 + (p.brightness / 100) * amount))),
      );
      for (let c = 0; c < 3; c++) output[i + c] = color[c];
    }
  return output;
}
