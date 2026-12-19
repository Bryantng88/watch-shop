import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { DEFAULT_DIAL_COLOR, normalizeDialColor } from "../shared/dial-color";
import { applyDialColorPixels } from "./dial-color-processor";
import {
  normalizeSharpImagePreset,
  processImageWithSharp,
} from "./sharp-image-processor";
const preset = {
  ...normalizeSharpImagePreset({}),
  metalEnhance: 0,
  sharpen: 0,
};
test("optional dial correction normalizes bounded finite values and leaves legacy recipes unchanged", () => {
  assert.equal(normalizeDialColor({ enabled: false }), undefined);
  assert.equal(normalizeDialColor(null), undefined);
  assert.ok(
    !JSON.stringify(normalizeSharpImagePreset({})).includes("dialColor"),
  );
  const p = normalizeDialColor({
    enabled: true,
    x: Infinity,
    y: -20,
    width: NaN,
    height: 10000,
    strength: 500,
    target: "url(secret)",
  })!;
  assert.equal(p.x, 50);
  assert.equal(p.y, 0);
  assert.equal(p.width, 40);
  assert.equal(p.height, 100);
  assert.equal(p.strength, 100);
  assert.equal(p.target, DEFAULT_DIAL_COLOR.target);
});
test("only cyan/blue pixels inside the feathered mask change; whites, red and alpha survive", () => {
  const pixels = Buffer.alloc(100 * 100 * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = 32;
    pixels[i + 1] = 62;
    pixels[i + 2] = 66;
    pixels[i + 3] = 170;
  }
  for (const [x, color] of [
    [48, [240, 240, 240]],
    [49, [210, 20, 20]],
    [50, [80, 80, 80]],
  ] as const) {
    const i = (50 * 100 + x) * 4;
    for (let c = 0; c < 3; c++) pixels[i + c] = color[c];
  }
  const before = Buffer.from(pixels),
    p = { ...DEFAULT_DIAL_COLOR, width: 60, height: 60, strength: 100 };
  const out = applyDialColorPixels(pixels, 100, 100, 4, p);
  assert.deepEqual(pixels, before, "source buffer never mutated");
  assert.notDeepEqual(
    out.subarray((50 * 100 + 53) * 4, (50 * 100 + 53) * 4 + 3),
    before.subarray((50 * 100 + 53) * 4, (50 * 100 + 53) * 4 + 3),
  );
  for (let y = 0; y < 100; y++)
    for (let x = 0; x < 100; x++) {
      const i = (y * 100 + x) * 4;
      assert.equal(out[i + 3], 170);
      if (Math.hypot(x + 0.5 - 50, y + 0.5 - 50) >= 30)
        assert.deepEqual(out.subarray(i, i + 4), before.subarray(i, i + 4));
    }
  for (const x of [48, 49, 50]) {
    const i = (50 * 100 + x) * 4;
    assert.deepEqual(out.subarray(i, i + 4), before.subarray(i, i + 4));
  }
  assert.equal(
    applyDialColorPixels(pixels, 100, 100, 4, { ...p, strength: 0 }),
    pixels,
  );
});
test("rotated non-square ellipse uses physical output pixels and retains relative lightness", () => {
  const width = 200,
    height = 100,
    data = Buffer.alloc(width * height * 3);
  for (let i = 0; i < data.length; i += 3) {
    data[i] = 32;
    data[i + 1] = 62;
    data[i + 2] = 66;
  }
  const p = {
    ...DEFAULT_DIAL_COLOR,
    width: 60,
    height: 20,
    angle: 90,
    strength: 100,
  };
  const out = applyDialColorPixels(data, width, height, 3, p);
  const point = (x: number, y: number) =>
    out.subarray((y * width + x) * 3, (y * width + x) * 3 + 3);
  assert.notDeepEqual(point(100, 75), Buffer.from([32, 62, 66]));
  assert.deepEqual(point(125, 50), Buffer.from([32, 62, 66]));
  const shaded = Buffer.from([50, 95, 105, 20, 40, 45]);
  const center = { ...p, width: 100, height: 100, angle: 0 };
  const result = applyDialColorPixels(shaded, 2, 1, 3, center);
  assert.ok(result[2] > result[5], "shading within the same dial survives");
  assert.ok(result[2] > result[1] && result[5] > result[4]);
});
test("Sharp preview/export use final crop/rotation coordinates, and disabling correction preserves bytes", async () => {
  const source = await sharp({
    create: { width: 160, height: 80, channels: 3, background: "#203e42" },
  })
    .png()
    .toBuffer();
  const legacy = await processImageWithSharp(source, preset, {
    maxDimension: 80,
  });
  const disabled = await processImageWithSharp(
    source,
    { ...preset, dialColor: undefined },
    { maxDimension: 80 },
  );
  assert.deepEqual(disabled, legacy);
  const corrected = await processImageWithSharp(
    source,
    {
      ...preset,
      cropAspect: "square",
      rotation: 90,
      dialColor: {
        ...DEFAULT_DIAL_COLOR,
        strength: 100,
        width: 80,
        height: 80,
      },
    },
    { maxDimension: 80 },
  );
  const { data, info } = await sharp(corrected)
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal(info.width, 80);
  assert.equal(info.height, 80);
  const center = (40 * 80 + 40) * 3;
  assert.ok(data[center + 2] > data[center + 1], "navy instead of green cast");
});

test("desaturated green-blue can become navy without recoloring pale blue highlights", () => {
  const p = { ...DEFAULT_DIAL_COLOR, width: 100, height: 100, strength: 100 };
  const grayTeal = Buffer.from([44, 61, 59]);
  const out = applyDialColorPixels(grayTeal, 1, 1, 3, p);
  assert.ok(
    out[2] > out[1] * 1.3,
    "strong setting reaches navy rather than remaining teal",
  );
  const highlight = Buffer.from([185, 210, 220]);
  assert.deepEqual(applyDialColorPixels(highlight, 1, 1, 3, p), highlight);
});

test("screenshot green reference visibly changes muted green dial and uses reference lightness", () => {
  const source = Buffer.from([52, 69, 58]);
  const p = {
    ...DEFAULT_DIAL_COLOR,
    width: 100,
    height: 100,
    target: "#43c789",
    strength: 60,
    brightness: -8,
  };
  const result = applyDialColorPixels(source, 1, 1, 3, p);
  assert.ok(
    result[1] - source[1] > 30,
    "visible green response at the user's settings",
  );
  const darker = applyDialColorPixels(source, 1, 1, 3, {
    ...p,
    target: "#16412d",
  });
  assert.ok(
    result[1] - darker[1] > 30,
    "reference brightness affects the actual pixels",
  );
  assert.equal(normalizeDialColor({ ...p, version: 1 })!.version, 2);
});

test("Sharp reports a misplaced mask rather than silently exporting an unchanged dial", async () => {
  const source = await sharp({
    create: { width: 20, height: 20, channels: 3, background: "#808080" },
  })
    .png()
    .toBuffer();
  await assert.rejects(
    processImageWithSharp(source, { ...preset, dialColor: DEFAULT_DIAL_COLOR }),
    /Không tìm thấy vùng dial xanh/,
  );
  await processImageWithSharp(source, {
    ...preset,
    dialColor: { ...DEFAULT_DIAL_COLOR, strength: 0 },
  });
});

test("encoded Sharp preview visibly changes green dial at the reported settings", async () => {
  const source = await sharp({
    create: { width: 100, height: 100, channels: 3, background: "#34453a" },
  })
    .png()
    .toBuffer();
  const corrected = await processImageWithSharp(
    source,
    normalizeSharpImagePreset({
      ...preset,
      dialColor: {
        ...DEFAULT_DIAL_COLOR,
        x: 43.3,
        y: 50.7,
        width: 26.1,
        height: 40,
        target: "#43c789",
      },
    }),
  );
  const { data, info } = await sharp(corrected)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const i = (51 * info.width + 43) * info.channels;
  assert.ok(
    data[i + 1] > 99,
    "JPEG output contains the correction, not just the pixel helper",
  );
  assert.ok(
    Math.abs(data[1] - 69) < 5,
    "outside the selection stays unchanged after encoding",
  );
  const normalized = normalizeSharpImagePreset({
    ...preset,
    dialColor: DEFAULT_DIAL_COLOR,
  });
  assert.equal(
    normalized.dialColor!.version,
    2,
    "normalized recipe invalidates old derivative cache",
  );
});
