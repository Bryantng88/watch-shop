import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { collageCrop, collageGeometry, mediaCollageSchema } from "../shared/media-collage";
import { renderMediaCollage } from "./render-media-collage";
import { mediaPathPolicy } from "../core/media-path.policy";

const cells = Array.from({ length: 9 }, (_, i) => ({ key: mediaPathPolicy.canonicalOriginal({ mediaObjectId: String(i), filename: "photo.jpg" }), zoom: 1, x: 50, y: 50 }));
test("collage boundary accepts 4/6/9 safe media sources and rejects private, traversal and invalid crop data", () => {
  for (const count of [4, 6, 9]) assert.ok(mediaCollageSchema.safeParse({ cells: cells.slice(0, count) }).success);
  for (const key of ["media/work/objects/private/image.webp", cells[0].key.replace("original/", "../work/"), "https://example.com/a.jpg", cells[0].key.replace("original/", "./original/"), "/" + cells[0].key, cells[0].key.replaceAll("/", "\\")]) assert.equal(mediaCollageSchema.safeParse({ cells: cells.map((c, i) => i ? c : { ...c, key }) }).success, false, key);
  for (const count of [0, 1, 2, 3, 5, 7, 8, 10]) assert.equal(mediaCollageSchema.safeParse({ cells: Array.from({ length: count }, () => cells[0]) }).success, false);
  assert.equal(mediaCollageSchema.safeParse({ cells: cells.map(c => ({ ...c, zoom: 4 })) }).success, false);
});
test("crop bounds move across the available source and stay within tiny images", () => {
  const left = collageCrop(1000, 400, 300, 400, { zoom: 1, x: 0, y: 0 });
  const right = collageCrop(1000, 400, 300, 400, { zoom: 1, x: 100, y: 100 });
  assert.equal(left.left, 0); assert.equal(right.left + right.width, 1000);
  for (const [w, h] of [[1, 1], [10, 300], [300, 10]]) {
    const c = collageCrop(w, h, 300, 400, { zoom: 3, x: 100, y: 100 });
    assert.ok(c.width > 0 && c.height > 0 && c.left + c.width <= w && c.top + c.height <= h);
  }
});
test("renderer produces correct social dimensions, tile order, gaps, logo and distinct crops without modifying originals", async () => {
  const red = await sharp({ create: { width: 200, height: 200, channels: 3, background: "#ff0000" } }).png().toBuffer();
  const blue = await sharp({ create: { width: 200, height: 200, channels: 3, background: "#0000ff" } }).png().toBuffer();
  const logo = await sharp({ create: { width: 20, height: 20, channels: 3, background: "#000000" } }).png().toBuffer();
  for (const count of [4, 6, 9]) for (const format of ["portrait", "square"] as const) {
    const result = await renderMediaCollage({ cells: cells.slice(0, count), format, background: "white" }, [red, blue, ...Array(7).fill(red)].slice(0, count), logo);
    const g = collageGeometry(format, count);
    assert.equal(g.columns, count === 4 ? 2 : 3); assert.equal(g.rows, count === 9 ? 3 : 2);
    const { data, info } = await sharp(result).raw().toBuffer({ resolveWithObject: true });
    assert.equal(info.width, 1080); assert.equal(info.height, format === "portrait" ? 1350 : 1080);
    const pixel = (x: number, y: number) => [...data.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3)];
    assert.ok(pixel(60, 60)[0] > 240); assert.ok(pixel(g.margin + g.cellWidth + g.gap + 20, 60)[2] > 240);
    assert.ok(pixel(g.margin + (g.columns - 1) * (g.cellWidth + g.gap) + 20, g.margin + (g.rows - 1) * (g.cellHeight + g.gap) + 20)[0] > 240, "last grid cell is filled");
    assert.ok(pixel(10, 10).every(v => v > 245)); assert.ok(pixel(540, g.height - g.margin - 20).every(v => v < 10));
  }
  assert.equal((await sharp(red).metadata()).width, 200);
  const split = await sharp({ create: { width: 600, height: 100, channels: 3, background: "#ff0000" } }).composite([{ input: await sharp(blue).resize(300, 100).toBuffer(), left: 300, top: 0 }]).png().toBuffer();
  const sample = async (x: number) => {
    const buffer = await renderMediaCollage({ cells: cells.map(c => ({ ...c, x })), format: "portrait", background: "white" }, Array(9).fill(split), logo);
    return [...await sharp(buffer).extract({ left: 80, top: 80, width: 1, height: 1 }).raw().toBuffer()];
  };
  assert.ok((await sample(0))[0] > 240, "left crop retains the red half");
  assert.ok((await sample(100))[2] > 240, "right crop retains the blue half");
  await assert.rejects(renderMediaCollage({ cells, format: "portrait", background: "white" }, [red], logo));
});
