import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { applyCoverImageTone } from "./cover-image-tone";
import {
  normalizeCoverImageTone,
  DEFAULT_COVER_IMAGE_TONE,
} from "../shared/cover-image-tone";
import { parseCoverImageAdjustment } from "../shared/parse-cover-image-adjustment";

test("finite controls are bounded and old adjustments stay optional", () => {
  const tone = normalizeCoverImageTone({
    brightness: Infinity,
    contrast: 100,
    saturation: -1,
    shadows: NaN,
    sharpen: 100,
  });
  assert.equal(tone.brightness, 0);
  assert.equal(tone.contrast, 30);
  assert.equal(tone.saturation, 70);
  assert.equal(tone.shadows, 0);
  assert.equal(tone.sharpen, 20);
  assert.equal(parseCoverImageAdjustment({})!.tone, undefined);
  assert.equal(
    parseCoverImageAdjustment({ tone: { brightness: 100 } })!.tone!.brightness,
    40,
  );
});
test("neutral and unchanged baseline retain the exact source bytes", async () => {
  const source = await sharp({
    create: {
      width: 8,
      height: 8,
      channels: 4,
      background: { r: 40, g: 60, b: 80, alpha: 0.5 },
    },
  })
    .png()
    .toBuffer();
  assert.deepEqual(await applyCoverImageTone(source, undefined), source);
  assert.deepEqual(
    await applyCoverImageTone(source, DEFAULT_COVER_IMAGE_TONE),
    source,
  );
  const tone = { brightness: 30, shadows: 20, sharpen: 8 };
  assert.deepEqual(await applyCoverImageTone(source, tone, tone), source);
});
test("brightness and shadow lift visibly affect dark subject; whites and every alpha byte survive", async () => {
  const data = Buffer.from([
    30, 40, 50, 255, 70, 80, 90, 128, 255, 255, 255, 255, 20, 30, 40, 0,
  ]);
  const source = await sharp(data, {
    raw: { width: 4, height: 1, channels: 4 },
  })
    .png()
    .toBuffer();
  const bright = await sharp(
    await applyCoverImageTone(source, { brightness: 40 }),
  )
    .raw()
    .toBuffer();
  const lifted = await sharp(await applyCoverImageTone(source, { shadows: 40 }))
    .raw()
    .toBuffer();
  assert.ok(bright[0] > data[0] + 5);
  assert.ok(lifted[0] > data[0] + 10);
  for (let i = 3; i < data.length; i += 4) {
    assert.equal(bright[i], data[i]);
    assert.equal(lifted[i], data[i]);
  }
  assert.deepEqual(bright.subarray(8, 12), data.subarray(8, 12));
  assert.deepEqual(lifted.subarray(8, 12), data.subarray(8, 12));
});
test("contrast, saturation and metal detail controls change textured subject pixels", async () => {
  const raw = Buffer.alloc(20 * 20 * 4);
  for (let y = 0; y < 20; y++)
    for (let x = 0; x < 20; x++) {
      const i = (y * 20 + x) * 4;
      raw[i] = 40 + x * 5;
      raw[i + 1] = 70 + y * 4;
      raw[i + 2] = 80 + ((x + y) % 3) * 30;
      raw[i + 3] = 255;
    }
  const source = await sharp(raw, {
    raw: { width: 20, height: 20, channels: 4 },
  })
    .png()
    .toBuffer();
  for (const tone of [
    { contrast: 20 },
    { saturation: 70 },
    { metalEnhance: 15 },
    { sharpen: 15 },
  ]) {
    const result = await sharp(await applyCoverImageTone(source, tone))
      .raw()
      .toBuffer();
    assert.notDeepEqual(result, raw);
  }
});
