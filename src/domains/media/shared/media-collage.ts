import { z } from "zod";

export const collageCellSchema = z.object({
  key: z.string().trim().min(1).max(1024).refine(key => !key.includes("\\") && !key.startsWith("/") && !key.split("/").some(part => part === "." || part === "..") && /^(media\/(objects|posts|men|women|unisex)\/|products\/)/.test(key), "Ảnh không thuộc kho media dùng chung."),
  zoom: z.number().min(1).max(3).default(1),
  x: z.number().min(0).max(100).default(50),
  y: z.number().min(0).max(100).default(50),
}).strict();
export const mediaCollageSchema = z.object({
  cells: z.array(collageCellSchema).length(9, "Chọn đủ 9 ảnh cho mẫu 3×3."),
  format: z.enum(["portrait", "square"]).default("portrait"),
  background: z.enum(["light", "white"]).default("light"),
}).strict();
export type CollageCell = z.infer<typeof collageCellSchema>;
export type MediaCollage = z.infer<typeof mediaCollageSchema>;

export function collageGeometry(format: MediaCollage["format"]) {
  const width = 1080, height = format === "portrait" ? 1350 : 1080;
  const margin = 48, gap = 20, footer = 64;
  return { width, height, margin, gap, footer, cellWidth: Math.floor((width - margin * 2 - gap * 2) / 3), cellHeight: Math.floor((height - margin * 2 - footer - gap * 2) / 3) };
}

export function collageCrop(width: number, height: number, targetWidth: number, targetHeight: number, cell: Pick<CollageCell, "zoom" | "x" | "y">) {
  const ratio = targetWidth / targetHeight;
  const cropWidth = Math.max(1, Math.min(width, Math.round(Math.min(width, height * ratio) / cell.zoom)));
  const cropHeight = Math.max(1, Math.min(height, Math.round(cropWidth / ratio)));
  return { width: cropWidth, height: cropHeight, left: Math.round((width - cropWidth) * cell.x / 100), top: Math.round((height - cropHeight) * cell.y / 100) };
}
