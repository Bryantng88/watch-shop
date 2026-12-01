import { z } from "zod";

export const collageCellSchema = z.object({
  key: z.string().trim().min(1).max(1024).refine(key => !key.includes("\\") && !key.startsWith("/") && !key.split("/").some(part => part === "." || part === "..") && /^(media\/(objects|posts|men|women|unisex)\/|products\/)/.test(key), "Ảnh không thuộc kho media dùng chung."),
  zoom: z.number().min(1).max(3).default(1),
  x: z.number().min(0).max(100).default(50),
  y: z.number().min(0).max(100).default(50),
}).strict();
export const mediaCollageSchema = z.object({
  cells: z.array(collageCellSchema).min(4).max(9).refine(cells => collageLayout(cells.length) !== null, "Chọn 4, 6 hoặc 9 ảnh để ghép."),
  format: z.enum(["portrait", "square"]).default("portrait"),
  background: z.enum(["light", "white"]).default("light"),
}).strict();
export type CollageCell = z.infer<typeof collageCellSchema>;
export type MediaCollage = z.infer<typeof mediaCollageSchema>;

export function collageLayout(count: number) {
  if (count === 4) return { columns: 2, rows: 2, label: "2×2" } as const;
  if (count === 6) return { columns: 3, rows: 2, label: "3×2" } as const;
  if (count === 9) return { columns: 3, rows: 3, label: "3×3" } as const;
  return null;
}

export function collageGeometry(format: MediaCollage["format"], count = 9) {
  const layout = collageLayout(count);
  if (!layout) throw new Error("Chọn 4, 6 hoặc 9 ảnh để ghép.");
  const width = 1080, height = format === "portrait" ? 1350 : 1080;
  const margin = 56, gap = 32, footer = 64;
  return { ...layout, width, height, margin, gap, footer, logoWidth: 160, logoHeight: 48, cellWidth: Math.floor((width - margin * 2 - gap * (layout.columns - 1)) / layout.columns), cellHeight: Math.floor((height - margin * 2 - footer - gap * (layout.rows - 1)) / layout.rows) };
}

export function collageCrop(width: number, height: number, targetWidth: number, targetHeight: number, cell: Pick<CollageCell, "zoom" | "x" | "y">) {
  const ratio = targetWidth / targetHeight;
  const cropWidth = Math.max(1, Math.min(width, Math.round(Math.min(width, height * ratio) / cell.zoom)));
  const cropHeight = Math.max(1, Math.min(height, Math.round(cropWidth / ratio)));
  return { width: cropWidth, height: cropHeight, left: Math.round((width - cropWidth) * cell.x / 100), top: Math.round((height - cropHeight) * cell.y / 100) };
}
