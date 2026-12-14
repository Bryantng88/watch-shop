import assert from "node:assert/strict";
import test from "node:test";

import sharp from "sharp";

import { DEFAULT_COVER_IMAGE_ADJUSTMENT } from "@/domains/watch/shared/cover-image-adjustment";
import { composeAdjustedStorefrontCover, composeBasicStorefrontCover } from "./process-watch-cover-with-sharp.application";

test("custom shadow sliders affect pixels and zero opacity removes only the shadow", async () => {
  const cutout = await sharp({ create: { width: 80, height: 160, channels: 4, background: { r: 80, g: 100, b: 120, alpha: 1 } } }).png().toBuffer();
  const settings = { ...DEFAULT_COVER_IMAGE_ADJUSTMENT, zoomPercent: 70, shadowDistance: 5.5, shadowBlur: 8, shadowOpacity: 28 };
  const render = (adjustment: typeof settings) => composeAdjustedStorefrontCover(cutout, adjustment, 0, false, true, 80, true, { width: 320, height: 600 });
  const custom = await render(settings);
  const invisible = await render({ ...settings, shadowOpacity: 0 });
  const none = await render({ ...settings, shadowMode: "none" });
  assert.notDeepEqual(custom, invisible);
  assert.deepEqual(invisible, none);
  assert.notDeepEqual(custom, await render({ ...settings, shadowDistance: 12 }));
  assert.notDeepEqual(custom, await render({ ...settings, shadowBlur: 2 }));
});

test("Sharp zoom 100 fits an opaque subject into the storefront cover", async () => {
  const source = await sharp({
    create: {
      width: 2048,
      height: 3840,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    },
  })
    .composite([{
      input: {
        create: {
          width: 200,
          height: 400,
          channels: 4,
          background: { r: 10, g: 10, b: 10, alpha: 1 },
        },
      },
      left: 924,
      top: 1720,
    }])
    .png()
    .toBuffer();

  const result = await composeAdjustedStorefrontCover(
    source,
    DEFAULT_COVER_IMAGE_ADJUSTMENT,
    0,
    false,
    false,
    100,
  );
  const fittedSubject = await sharp(result)
    .trim({ background: { r: 255, g: 255, b: 255, alpha: 1 }, threshold: 12 })
    .toBuffer({ resolveWithObject: true });

  assert.ok(fittedSubject.info.width >= 1_800, `expected fitted width, got ${fittedSubject.info.width}`);
  assert.equal(fittedSubject.info.height, 3_840);
});

test("Sharp neutral re-edit preserves the previously rendered canvas", async () => {
  const source = await sharp({
    create: {
      width: 2048,
      height: 3840,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    },
  })
    .composite([{
      input: {
        create: {
          width: 640,
          height: 1280,
          channels: 4,
          background: { r: 25, g: 25, b: 25, alpha: 1 },
        },
      },
      left: 900,
      top: 1100,
    }])
    .png()
    .toBuffer();

  const result = await composeAdjustedStorefrontCover(
    source,
    DEFAULT_COVER_IMAGE_ADJUSTMENT,
    0,
    false,
    true,
    100,
  );
  const [sourcePixels, resultPixels] = await Promise.all([
    sharp(source).raw().toBuffer(),
    sharp(result).raw().toBuffer(),
  ]);

  assert.deepEqual(resultPixels, sourcePixels);
});

test("adjusting an alpha cutout renders a faint shadow and none removes it without changing the subject", async () => {
  const cutout = await sharp({ create: { width: 120, height: 220, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: { create: { width: 100, height: 200, channels: 4, background: { r: 30, g: 80, b: 110, alpha: 1 } } }, left: 10, top: 10 }]).png().toBuffer();
  const adjustment = { ...DEFAULT_COVER_IMAGE_ADJUSTMENT, zoomPercent: 80 };
  const soft = await composeAdjustedStorefrontCover(cutout, adjustment, 0, false, true, 80, true);
  const none = await composeAdjustedStorefrontCover(cutout, { ...adjustment, shadowMode: "none" }, 0, false, true, 80, true);
  const [softPixels, nonePixels] = await Promise.all([sharp(soft).raw().toBuffer(), sharp(none).raw().toBuffer()]);
  let changedBackgroundPixels = 0, maxDarkening = 0;
  for (let index = 0; index < nonePixels.length; index += 4) {
    if (nonePixels[index] === 255 && nonePixels[index + 1] === 255 && nonePixels[index + 2] === 255) {
      const difference = 255 - softPixels[index];
      if (difference > 0) changedBackgroundPixels++;
      maxDarkening = Math.max(maxDarkening, difference);
    }
  }
  assert.ok(changedBackgroundPixels > 0, "shadow must exist outside the subject");
  assert.ok(maxDarkening >= 8 && maxDarkening <= 40, `soft shadow must be visible but gentle, darkening=${maxDarkening}`);
  const center = { left: 1024, top: 1900, width: 1, height: 1 };
  assert.deepEqual(await sharp(soft).extract(center).raw().toBuffer(), await sharp(none).extract(center).raw().toBuffer());
});

test("alpha shadows remain bounded when a zoomed subject touches every canvas edge", async () => {
  const cutout = await sharp({ create: { width: 120, height: 220, channels: 4, background: { r: 30, g: 80, b: 110, alpha: 1 } } }).png().toBuffer();
  const output = await composeAdjustedStorefrontCover(cutout, { ...DEFAULT_COVER_IMAGE_ADJUSTMENT, zoomPercent: 200, backgroundMode: "transparent", shadowMode: "floating" }, 0, false, true, 80, true);
  const metadata = await sharp(output).metadata();
  assert.equal(metadata.width, 2048);
  assert.equal(metadata.height, 3840);
  assert.equal(metadata.hasAlpha, true);
});

test("a fresh rembg cover and an unchanged Sharp edit share the same composition", async () => {
  const cutout = await sharp({ create: { width: 100, height: 200, channels: 4, background: { r: 30, g: 80, b: 110, alpha: 1 } } }).png().toBuffer();
  const initial = await composeBasicStorefrontCover(cutout);
  const edited = await composeAdjustedStorefrontCover(cutout, { ...DEFAULT_COVER_IMAGE_ADJUSTMENT, zoomPercent: 80, shadowMode: "soft" }, 0, false, true, 80, true);
  assert.deepEqual(await sharp(initial).raw().toBuffer(), await sharp(edited).raw().toBuffer());
});

test("live preview renders directly on the small canvas with the same subject geometry", async () => {
  const cutout = await sharp({ create: { width: 100, height: 200, channels: 4, background: { r: 30, g: 80, b: 110, alpha: 1 } } }).png().toBuffer();
  const preview = await composeAdjustedStorefrontCover(cutout, { ...DEFAULT_COVER_IMAGE_ADJUSTMENT, zoomPercent: 80, shadowMode: "soft" }, 0, false, true, 80, true, { width: 320, height: 600 });
  const meta = await sharp(preview).metadata();
  assert.equal(meta.width, 320); assert.equal(meta.height, 600);
  assert.deepEqual([...await sharp(preview).extract({ left: 160, top: 300, width: 1, height: 1 }).raw().toBuffer()], [30, 80, 110, 255]);
});

test("small preview retains a visible soft shadow instead of rounding alpha away", async () => {
  const cutout = await sharp({ create: { width: 100, height: 200, channels: 4, background: { r: 30, g: 80, b: 110, alpha: 1 } } }).png().toBuffer();
  const settings = { ...DEFAULT_COVER_IMAGE_ADJUSTMENT, zoomPercent: 80 };
  const render = (shadowMode: "soft" | "none") => composeAdjustedStorefrontCover(cutout, { ...settings, shadowMode }, 0, false, true, 80, true, { width: 320, height: 600 });
  const [soft, none] = await Promise.all([render("soft"), render("none")]);
  const [a,b] = await Promise.all([sharp(soft).raw().toBuffer(),sharp(none).raw().toBuffer()]);
  let maximum = 0, pixels = 0;
  for(let i=0;i<b.length;i+=4) if(b[i]===255 && b[i+1]===255 && b[i+2]===255) { const d=255-a[i]; maximum=Math.max(maximum,d); if(d>=4)pixels++; }
  assert.ok(maximum>=8 && maximum<=40, `preview darkening=${maximum}`);
  assert.ok(pixels>100, `visible shadow pixels=${pixels}`);
});
test("rembg composition applies requested rotation exactly once", async () => {
  const cutout = await sharp({ create: { width: 100, height: 200, channels: 4, background: { r: 30, g: 80, b: 110, alpha: 1 } } }).png().toBuffer();
  const adjustment = { ...DEFAULT_COVER_IMAGE_ADJUSTMENT, zoomPercent: 80, orientationDegrees: 90 as const, flipHorizontal: true };
  const afterRembg = await composeBasicStorefrontCover(cutout, adjustment);
  const afterSharp = await composeAdjustedStorefrontCover(cutout, adjustment, 90, true, true, 80, true);
  assert.deepEqual(await sharp(afterRembg).raw().toBuffer(),await sharp(afterSharp).raw().toBuffer());
  const bounds=await sharp(afterRembg).trim({background:"white",threshold:40}).toBuffer({resolveWithObject:true});
  assert.ok(bounds.info.width>bounds.info.height,"portrait cutout must remain rotated to landscape");
});
