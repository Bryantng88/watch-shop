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
  backgroundMode: CoverImageBackgroundMode;
  enhanceMetal: boolean;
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

export function sharpLayoutAfterLocalEdit(sourceKey: string, outputKey: string, baseAdjustment: CoverImageAdjustment, adjustment: CoverImageAdjustment) {
  if (isTransparentSharpCoverKey(sourceKey)) {
    return { baseKey: sourceKey, baseAdjustment, adjustment };
  }
  return {
    baseKey: outputKey,
    baseAdjustment: DEFAULT_COVER_IMAGE_ADJUSTMENT,
    adjustment: DEFAULT_COVER_IMAGE_ADJUSTMENT,
  };
}
