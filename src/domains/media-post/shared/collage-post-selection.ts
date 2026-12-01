export type CollagePostImage = { key: string; name?: string | null; url?: string | null };

/** Reserve a slot for the composite, retaining existing photos without silent removal. */
export function canAddCollageSources(currentKeys: readonly string[], sourceKeys: readonly string[]) {
  return new Set([...currentKeys, ...sourceKeys]).size + 1 <= 20;
}

/** Carousel: composite cover, its individual photos in tile order, then other current assets. */
export function collagePostSelection(collage: CollagePostImage, sources: readonly CollagePostImage[], current: readonly CollagePostImage[]) {
  const result = [...new Map([collage, ...sources, ...current].map(image => [image.key, image])).values()];
  // Map preserves first insertion order; the existing metadata can still be retained.
  if (result.length > 20) throw new Error("Bộ ảnh sẽ vượt quá 20 ảnh. Hãy bỏ bớt ảnh trong bài trước khi thêm.");
  return result;
}

/** Opening a saved post must not select its previous composite as an individual photo. */
export function collageSourceCandidates(images: readonly CollagePostImage[]) {
  return images.filter(image => !/\/derivatives\/collage-v1-[a-f0-9]+\.jpg$/i.test(image.key)).slice(0, 9);
}
