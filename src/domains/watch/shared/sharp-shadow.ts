import type { CoverImageShadowMode } from "./cover-image-adjustment";

export const SHARP_LOCAL_SHADOWS = {
  soft: { ambientBlur: 64, ambientOpacity: 0.0125, ambientOffsetX: 32, ambientOffsetY: 12, contactOpacity: 0 },
  hard: { ambientBlur: 20, ambientOpacity: 0.08, ambientOffsetX: 24, ambientOffsetY: 28, contactOpacity: 0 },
  floating: { ambientBlur: 96, ambientOpacity: 0.025, ambientOffsetX: 40, ambientOffsetY: 60, contactOpacity: 0 },
} as const;

export function sharpShadowPreview(mode: CoverImageShadowMode) {
  if (mode === "none") return "none";
  const shadow = SHARP_LOCAL_SHADOWS[mode];
  const scale = 320 / 2048;
  return `drop-shadow(${shadow.ambientOffsetX * scale}px ${shadow.ambientOffsetY * scale}px ${shadow.ambientBlur * scale}px rgba(42,45,47,${shadow.ambientOpacity}))`;
}
