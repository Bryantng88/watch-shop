export type CoverMaskPoint = { x: number; y: number };
export type CoverMaskStroke = { mode: "keep" | "erase"; radius: number; points: CoverMaskPoint[] };
export type CoverMaskEdit = { sourceStorageKey: string; strokes: CoverMaskStroke[] };

export class CoverMaskInputError extends Error {}

export const COVER_MASK_LIMITS = { strokes: 100, points: 5000, pointsPerStroke: 512, pixels: 2048 * 2048, raster: 80_000_000, bodyBytes: 512 * 1024 } as const;

/** Normalized source-image coordinates, independent of preview zoom/pan and DPR. */
export function parseCoverMaskStrokes(value: unknown): CoverMaskStroke[] {
  if (!Array.isArray(value) || value.length > COVER_MASK_LIMITS.strokes) throw new CoverMaskInputError("Tối đa 100 nét cọ mỗi lần áp dụng.");
  let count = 0;
  return value.map(item => {
    if (!item || typeof item !== "object" || !["keep", "erase"].includes(item.mode) ||
      typeof item.radius !== "number" || !Number.isFinite(item.radius) || item.radius < 0.0001 || item.radius > 1 ||
      !Array.isArray(item.points) || !item.points.length || item.points.length > COVER_MASK_LIMITS.pointsPerStroke)
      throw new CoverMaskInputError("Nét cọ chưa hợp lệ. Hãy thử lại.");
    count += item.points.length;
    if (count > COVER_MASK_LIMITS.points) throw new CoverMaskInputError("Nét cọ quá dài. Hãy áp dụng từng đợt nhỏ.");
    return { mode: item.mode as CoverMaskStroke["mode"], radius: item.radius,
      points: item.points.map((p: unknown) => {
        if (!p || typeof p !== "object" || !("x" in p) || !("y" in p) ||
          typeof p.x !== "number" || typeof p.y !== "number" || !Number.isFinite(p.x) || !Number.isFinite(p.y) ||
          p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) throw new CoverMaskInputError("Vị trí nét cọ chưa hợp lệ.");
        return { x: p.x, y: p.y };
      }) };
  });
}

export type CoverMaskRaster = { data: Uint8Array | Uint8ClampedArray; width: number; height: number; stride?: number; offset?: number };
export type CoverMaskBounds = { left: number; top: number; width: number; height: number };
export type CoverMaskBudget = { used: number };

/** Shared deterministic alpha rasterizer. RGB is never changed or generated. */
export function paintCoverMaskStroke(target: CoverMaskRaster, stroke: CoverMaskStroke, budget: CoverMaskBudget = { used: 0 }): CoverMaskBounds {
  const { width, height, data, stride = 1, offset = 0 } = target;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width * height > COVER_MASK_LIMITS.pixels ||
    !Number.isInteger(stride) || stride < 1 || offset < 0 || offset >= stride || data.length < width * height * stride)
    throw new CoverMaskInputError("Kích thước vùng chỉnh ảnh chưa hợp lệ.");
  const radius = stroke.radius * Math.min(width, height);
  let left = width, top = height, right = 0, bottom = 0;
  const segments = stroke.points.length === 1 ? [[stroke.points[0], stroke.points[0]]] : stroke.points.slice(1).map((p, i) => [stroke.points[i], p]);
  for (const [a, b] of segments) {
    const ax = a.x * width, ay = a.y * height, bx = b.x * width, by = b.y * height;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - radius - 1)), x1 = Math.min(width, Math.ceil(Math.max(ax, bx) + radius + 1));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - radius - 1)), y1 = Math.min(height, Math.ceil(Math.max(ay, by) + radius + 1));
    budget.used += (x1 - x0) * (y1 - y0);
    if (budget.used > COVER_MASK_LIMITS.raster) throw new CoverMaskInputError("Nét cọ quá nhiều. Hãy áp dụng từng đợt nhỏ.");
    left = Math.min(left, x0); top = Math.min(top, y0); right = Math.max(right, x1); bottom = Math.max(bottom, y1);
    const dx = bx - ax, dy = by - ay, length = dx * dx + dy * dy;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const t = length ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length)) : 0;
      const distance = Math.hypot(px - ax - t * dx, py - ay - t * dy);
      const coverage = Math.round(Math.max(0, Math.min(1, radius + 0.5 - distance)) * 255);
      const index = (y * width + x) * stride + offset;
      data[index] = stroke.mode === "keep" ? Math.max(data[index], coverage) : Math.min(data[index], 255 - coverage);
    }
  }
  return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

export function replayCoverMask(target: CoverMaskRaster, strokes: CoverMaskStroke[]) {
  const budget = { used: 0 };
  for (const stroke of strokes) paintCoverMaskStroke(target, stroke, budget);
  return budget;
}
