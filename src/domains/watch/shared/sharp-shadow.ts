import type { CoverImageShadowMode } from "./cover-image-adjustment";

// Recipes are expressed at export width so preview and saved images share
// settings. Soft stays close to the subject; the other modes retain classic styling.
export const SHARP_SHADOW_COLOR = { r: 30, g: 34, b: 36 };
export const SHARP_LOCAL_SHADOWS = {
  soft: { ambientBlur: 38.4, ambientOpacity: 0.175, ambientOffsetX: 19.2, ambientOffsetY: 25.6, contactOpacity: 0 },
  hard: { ambientBlur: 32, ambientOpacity: 0.28, ambientOffsetX: 44.8, ambientOffsetY: 57.6, contactOpacity: 0 },
  floating: { ambientBlur: 96, ambientOpacity: 0.2, ambientOffsetX: 89.6, ambientOffsetY: 115.2, contactOpacity: 0 },
} as const;

export function sharpShadowPreview(mode: CoverImageShadowMode) {
  if (mode === "none") return "none";
  const shadow = SHARP_LOCAL_SHADOWS[mode];
  const scale = 320 / 2048;
  const { r, g, b } = SHARP_SHADOW_COLOR;
  return `drop-shadow(${shadow.ambientOffsetX * scale}px ${shadow.ambientOffsetY * scale}px ${shadow.ambientBlur * scale}px rgba(${r},${g},${b},${shadow.ambientOpacity}))`;
}
