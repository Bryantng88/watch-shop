import type { CoverImageAdjustment, CoverImageShadowMode } from "./cover-image-adjustment";

// Recipes are expressed at export width so preview and saved images share
// settings. Soft stays close to the subject; the other modes retain classic styling.
export const SHARP_SHADOW_COLOR = { r: 30, g: 34, b: 36 };
export const SHARP_LOCAL_SHADOWS = {
  soft: { ambientBlur: 38.4, ambientOpacity: 0.175, ambientOffsetX: 19.2, ambientOffsetY: 32, contactOpacity: 0 },
  hard: { ambientBlur: 32, ambientOpacity: 0.28, ambientOffsetX: 44.8, ambientOffsetY: 57.6, contactOpacity: 0 },
  floating: { ambientBlur: 96, ambientOpacity: 0.2, ambientOffsetX: 89.6, ambientOffsetY: 115.2, contactOpacity: 0 },
} as const;

export const SHADOW_CONTROL_LIMITS = { distance: { min: 0, max: 24 }, blur: { min: 1, max: 20 }, opacity: { min: 0, max: 40 } } as const;

export function normalizeShadowControl(value: unknown, kind: keyof typeof SHADOW_CONTROL_LIMITS): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  const { min, max } = SHADOW_CONTROL_LIMITS[kind];
  return Math.round(Math.min(max, Math.max(min, value)) * 2) / 2;
}

export function sharpShadowControls(adjustment: Pick<CoverImageAdjustment, "shadowMode" | "shadowDistance" | "shadowBlur" | "shadowOpacity">) {
  const mode = adjustment.shadowMode === "none" ? "soft" : adjustment.shadowMode;
  const settings = SHARP_LOCAL_SHADOWS[mode];
  const defaultDistance = mode === "soft" ? 4 : mode === "hard" ? 9 : 18;
  return {
    distance: normalizeShadowControl(adjustment.shadowDistance, "distance") ?? defaultDistance,
    blur: normalizeShadowControl(adjustment.shadowBlur, "blur") ?? settings.ambientBlur / 6.4,
    opacity: normalizeShadowControl(adjustment.shadowOpacity, "opacity") ?? settings.ambientOpacity * 100,
  };
}

export function resolveSharpShadowSettings(adjustment: CoverImageAdjustment) {
  const mode = adjustment.shadowMode === "none" ? "soft" : adjustment.shadowMode;
  const settings = SHARP_LOCAL_SHADOWS[mode];
  const controls = sharpShadowControls(adjustment);
  const defaultDistance = mode === "soft" ? 4 : mode === "hard" ? 9 : 18;
  return { ...settings,
    ambientOffsetX: settings.ambientOffsetX * controls.distance / defaultDistance,
    ambientOffsetY: settings.ambientOffsetY + (controls.distance - defaultDistance) * 6.4,
    ambientBlur: controls.blur * 6.4, ambientOpacity: controls.opacity / 100,
  };
}

export function sharpShadowPreview(mode: CoverImageShadowMode) {
  if (mode === "none") return "none";
  const shadow = SHARP_LOCAL_SHADOWS[mode];
  const scale = 320 / 2048;
  const { r, g, b } = SHARP_SHADOW_COLOR;
  return `drop-shadow(${shadow.ambientOffsetX * scale}px ${shadow.ambientOffsetY * scale}px ${shadow.ambientBlur * scale}px rgba(${r},${g},${b},${shadow.ambientOpacity}))`;
}
