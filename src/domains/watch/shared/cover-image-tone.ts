/** Neutral defaults preserve existing cover pixels and recipes. */
export type CoverImageTone = {
  brightness: number;
  contrast: number;
  saturation: number;
  shadows: number;
  metalEnhance: number;
  sharpen: number;
};
export const DEFAULT_COVER_IMAGE_TONE: CoverImageTone = {
  brightness: 0,
  contrast: 0,
  saturation: 100,
  shadows: 0,
  metalEnhance: 0,
  sharpen: 0,
};
export const COVER_TONE_CONTROLS = [
  { key: "brightness", label: "Độ sáng", min: -20, max: 40 },
  { key: "shadows", label: "Nâng vùng tối", min: 0, max: 40 },
  { key: "contrast", label: "Tương phản", min: -20, max: 30 },
  { key: "saturation", label: "Độ bão hòa", min: 70, max: 130 },
  { key: "metalEnhance", label: "Chi tiết kim loại", min: 0, max: 20 },
  { key: "sharpen", label: "Độ nét", min: 0, max: 20 },
] as const;
export function normalizeCoverImageTone(value: unknown): CoverImageTone {
  const input =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  const result = { ...DEFAULT_COVER_IMAGE_TONE };
  for (const { key, min, max } of COVER_TONE_CONTROLS) {
    const raw = input[key];
    if (typeof raw === "number" && Number.isFinite(raw))
      result[key] = Math.round(Math.max(min, Math.min(max, raw)));
  }
  return result;
}
