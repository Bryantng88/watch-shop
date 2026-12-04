import sharp, { type OverlayOptions } from "sharp";
import { collageCrop, collageGeometry, type MediaCollage } from "@/domains/media/shared/media-collage";

/** Deterministic composition only; no file moves, storage writes or image retouching. */
export async function renderMediaCollage(recipe: MediaCollage, sources: Uint8Array[], logo: Uint8Array) {
  if (sources.length !== recipe.cells.length) throw new Error("Số ảnh nguồn không khớp bố cục.");
  const geometry = collageGeometry(recipe.format, recipe.cells.length);
  const layers: OverlayOptions[] = [];
  for (let index = 0; index < sources.length; index++) {
    const source = sharp(sources[index], { limitInputPixels: 25_000_000, animated: false });
    const metadata = await source.metadata();
    if (!["jpeg", "png", "webp"].includes(metadata.format ?? "")) throw new Error("Chỉ hỗ trợ ảnh JPEG, PNG và WebP.");
    const oriented = await source.autoOrient().toBuffer({ resolveWithObject: true });
    const crop = collageCrop(oriented.info.width, oriented.info.height, geometry.cellWidth, geometry.cellHeight, recipe.cells[index]);
    const buffer = await sharp(oriented.data).extract(crop).resize(geometry.cellWidth, geometry.cellHeight).flatten({ background: "#ffffff" }).jpeg({ quality: 94 }).toBuffer();
    layers.push({ input: buffer, left: geometry.margin + index % geometry.columns * (geometry.cellWidth + geometry.gap), top: geometry.margin + Math.floor(index / geometry.columns) * (geometry.cellHeight + geometry.gap) });
  }
  layers.push({ input: await sharp(logo).resize(geometry.logoWidth, geometry.logoHeight).png().toBuffer(), left: (geometry.width - geometry.logoWidth) / 2, top: geometry.height - geometry.margin - geometry.logoHeight });
  return sharp({ create: { width: geometry.width, height: geometry.height, channels: 3, background: recipe.background === "light" ? "#eeeeec" : "#ffffff" } }).composite(layers).jpeg({ quality: 94, chromaSubsampling: "4:4:4" }).toBuffer();
}
