import type { CoverImageTone } from "./cover-image-tone";
export type CoverImageHorizontalAlignment = "left" | "center" | "right";
export type CoverImageVerticalAlignment = "top" | "center" | "bottom";
export type CoverImageSubjectSize = "small" | "default" | "large" | "xlarge";
export type CoverImageShadowMode = "none" | "soft" | "hard" | "floating";
export type CoverImageBackgroundMode = "white" | "transparent";
export type CoverImageOrientationDegrees = -90 | 0 | 90 | 180;

export type CoverImageAdjustment = {
  horizontalAlignment: CoverImageHorizontalAlignment;
  verticalAlignment: CoverImageVerticalAlignment;
  subjectSize: CoverImageSubjectSize;
  zoomPercent: number;
  horizontalOffsetPercent: number;
  verticalOffsetPercent: number;
  shadowMode: CoverImageShadowMode;
  /** Optional custom controls, in 320px preview units and percent. */
  shadowDistance?: number;
  shadowBlur?: number;
  shadowOpacity?: number;
  backgroundMode: CoverImageBackgroundMode;
  enhanceMetal: boolean;
  tone?: CoverImageTone;
  flipHorizontal: boolean;
  orientationDegrees: CoverImageOrientationDegrees;
  rotationDegrees: number;
};

export const DEFAULT_COVER_IMAGE_ADJUSTMENT: CoverImageAdjustment = {
  horizontalAlignment: "center",
  verticalAlignment: "center",
  subjectSize: "large",
  zoomPercent: 100,
  horizontalOffsetPercent: 0,
  verticalOffsetPercent: 0,
  shadowMode: "soft",
  backgroundMode: "white",
  enhanceMetal: false,
  flipHorizontal: false,
  orientationDegrees: 0,
  rotationDegrees: 0,
};

const REUSABLE_SHARP_VARIANTS = [
  "photoroom-",
  "sharp-light-",
  "cover-edit-",
  "cover-sharp-",
] as const;

export function isReusableSharpCoverKey(storageKey: string | null | undefined) {
  const normalized = String(storageKey ?? "").trim().toLowerCase();
  return Boolean(normalized) && REUSABLE_SHARP_VARIANTS.some((variant) => normalized.includes(variant));
}

export function isTransparentSharpCoverKey(storageKey: string | null | undefined) {
  const normalized = String(storageKey ?? "").trim().toLowerCase();
  return normalized.includes("photoroom-cutout-") || normalized.includes("cover-cutout-");
}

export function isRenderedSharpCoverKey(storageKey: string | null | undefined) {
  const normalized = String(storageKey ?? "").trim().toLowerCase();
  return normalized.includes("cover-sharp-");
}

/** A fresh processor result must replace any previous Sharp editing source. */
export function sharpLayoutFromProcessedCover(outputKey: string, cutoutKey: string | null, adjustment?: CoverImageAdjustment) {
  const baseKey = cutoutKey || outputKey;
  const initialAdjustment: CoverImageAdjustment = adjustment ?? {
    ...DEFAULT_COVER_IMAGE_ADJUSTMENT,
    // Basic cover composition fits the subject inside a 10% inset on each side.
    zoomPercent: cutoutKey ? 80 : 100,
    shadowMode: cutoutKey ? "soft" : "none",
  };
  return { baseKey, adjustment: initialAdjustment };
}

/** Keep the canonical baseline and absolute transforms until the parent editor is left. */
export function sharpLayoutAfterLocalEdit(sourceKey: string, outputKey: string, baseAdjustment: CoverImageAdjustment, adjustment: CoverImageAdjustment) {
  return { baseKey: sourceKey || outputKey, baseAdjustment, adjustment };
}

export function sharpAdjustmentAfterBackgroundRemoval(current: CoverImageAdjustment, hadCutout: boolean): CoverImageAdjustment {
  const neutralGeometry = current.orientationDegrees === 0 && current.rotationDegrees === 0 && !current.flipHorizontal
    && current.zoomPercent === 100 && current.horizontalAlignment === "center" && current.verticalAlignment === "center"
    && current.horizontalOffsetPercent === 0 && current.verticalOffsetPercent === 0;
  return { ...current, zoomPercent: !hadCutout && neutralGeometry ? 80 : current.zoomPercent,
    shadowMode: hadCutout ? current.shadowMode : "soft" };
}
