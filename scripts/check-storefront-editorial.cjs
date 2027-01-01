/* eslint-disable @typescript-eslint/no-require-imports -- Real public UI with isolated synthetic media/API ports. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require(
  process.env.PLAYWRIGHT_MODULE_PATH || 'playwright'
);
const {
  createStorefrontEditorialFixture,
} = require('./lib/storefront-editorial-fixture.cjs');

(async () => {
  const { server, requests } = await createStorefrontEditorialFixture();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {}),
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const screenshots = process.env.STOREFRONT_EDITORIAL_SCREENSHOTS;
  const errors = [];
  try {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    for (const width of [320, 390, 768, 1440, 1920]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(origin, { waitUntil: 'networkidle' });
      for (const theme of ['light', 'charcoal']) {
        await page.evaluate((value) => window.__setHomeTheme(value), theme);
        await page.waitForFunction(
          (value) =>
            document
              .querySelector('.vg-hero')
              .classList.contains('vg-hero--charcoal') ===
            (value === 'charcoal'),
          theme
        );
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth
          ),
          `Home overflow ${width}/${theme}`
        );
        const geometry = await page.locator('.vg-hero').evaluate((element) => {
          const box = element.getBoundingClientRect(),
            header = document
              .querySelector('.vg-header')
              .getBoundingClientRect();
          const image = element
            .querySelector('.vg-hero-image')
            .getBoundingClientRect();
          const copy = element
            .querySelector('.vg-hero-copy')
            .getBoundingClientRect();
          return {
            height: box.height,
            headerBottom: header.bottom,
            top: box.top,
            imageX: image.x,
            copyRight: copy.right,
            copyBottom: copy.bottom,
            imageY: image.y,
          };
        });
        assert.ok(
          geometry.height < 900,
          'the editorial opening stays bounded instead of becoming a fullscreen background'
        );
        assert.ok(Math.abs(geometry.top - geometry.headerBottom) < 2);
        if (width > 640)
          assert.ok(
            geometry.imageX >= geometry.copyRight - 1,
            'desktop keeps distinct photo and copy columns'
          );
        else
          assert.ok(
            geometry.imageY >= geometry.copyBottom - 1,
            'phone stacks the photo below readable copy'
          );
        assert.equal(
          await page.locator('#selection .storefront-card').count(),
          4
        );
        assert.equal(
          await page
            .locator('.vg-featured-explore a[href="/products?style=DRESS"]')
            .count(),
          1
        );
        assert.equal(
          await page.locator('.vg-hero-spotlight').getAttribute('href'),
          '/products/champagne'
        );
        assert.equal(await page.locator('.vg-discovery-strip > *').count(), 3);
        assert.equal(
          await page.locator('#collections .vg-collection').count(),
          3
        );
      }
      await page.goto(origin + '/products/champagne', {
        waitUntil: 'networkidle',
      });
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth
        ),
        `Product overflow ${width}`
      );
      assert.equal(
        await page.locator('.vpd-mobile-bar').isVisible(),
        width <= 800
      );
      assert.equal(await page.locator('h1').count(), 1);
      const composition = await page.evaluate(() => {
        const title = document
          .querySelector('.vpd-heading')
          .getBoundingClientRect();
        const gallery = document
          .querySelector('.vpd-gallery')
          .getBoundingClientRect();
        const rail = document
          .querySelector('.vpd-gallery-thumbs')
          .getBoundingClientRect();
        const photo = document
          .querySelector('.vpd-gallery-main')
          .getBoundingClientRect();
        return {
          titleBottom: title.bottom,
          titleX: title.x,
          galleryTop: gallery.top,
          galleryRight: gallery.right,
          railRight: rail.right,
          photoX: photo.x,
        };
      });
      if (width <= 800)
        assert.ok(
          composition.titleBottom <= composition.galleryTop,
          'phone introduces the watch before the gallery'
        );
      else {
        assert.ok(
          composition.titleX >= composition.galleryRight,
          'desktop places the watch heading beside the gallery'
        );
        assert.ok(
          composition.railRight <= composition.photoX,
          'desktop uses an independent thumbnail rail'
        );
      }
      assert.equal(
        await page.locator('.vpd-condition-list article').count(),
        3
      );
      const summary = await page.locator('.vpd-summary').innerText();
      assert.match(summary, /4\.800\.000/);
      await page.locator('.vpd-gallery-thumb').nth(1).click();
      assert.equal(
        await page
          .locator('.vpd-gallery-thumb')
          .nth(1)
          .getAttribute('aria-pressed'),
        'true'
      );
      await page
        .getByRole('button', { name: 'Phóng to ảnh đồng hồ', exact: true })
        .click();
      assert.equal(await page.locator('dialog').isVisible(), true);
      await page.getByRole('button', { name: 'Phóng to', exact: true }).click();
      await page.getByRole('button', { name: 'Phóng to', exact: true }).click();
      assert.equal(await page.locator('dialog output').innerText(), '200%');
      await page
        .getByRole('button', { name: 'Ảnh tiếp theo', exact: true })
        .click();
      assert.equal(await page.locator('dialog output').innerText(), '100%');
      assert.ok(
        await page
          .locator('dialog')
          .evaluate((element) => element.scrollWidth <= element.clientWidth)
      );
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('dialog').isVisible(), false);
      assert.equal(
        await page
          .locator('.vpd-gallery-main')
          .evaluate((element) => document.activeElement === element),
        true
      );
      if (screenshots && [390, 1440].includes(width)) {
        await fs.mkdir(screenshots, { recursive: true });
        await page.screenshot({
          path: path.join(screenshots, 'product-' + width + '.png'),
          fullPage: true,
        });
        await page.goto(origin, { waitUntil: 'networkidle' });
        await page.screenshot({
          path: path.join(screenshots, 'home-' + width + '.png'),
          fullPage: true,
        });
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(origin, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('.vg-closing').count(), 0);
    await page.evaluate(() =>
      window.__setHomeContent((content) => ({
        ...content,
        sections: content.sections.map((section) =>
          ['hero', 'collections'].includes(section.id)
            ? { ...section, enabled: false }
            : section
        ),
      }))
    );
    await page.waitForFunction(() => !document.querySelector('.vg-hero'));
    assert.equal(await page.locator('.vg-hero-spotlight').count(), 0);
    assert.equal(await page.locator('#collections').count(), 0);
    await page.goto(origin + '/products/champagne?images=9&long=1', {
      waitUntil: 'networkidle',
    });
    assert.equal(
      await page.locator('.vpd-gallery-thumb').count(),
      9,
      'approved gallery is not silently truncated to six images'
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    );
    const last = page.locator('.vpd-gallery-thumb').last();
    await last.click();
    await page.keyboard.press('Home');
    assert.equal(
      await page
        .locator('.vpd-gallery-thumb')
        .first()
        .getAttribute('aria-pressed'),
      'true'
    );
    await page.keyboard.press('End');
    assert.equal(await last.getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('ArrowDown');
    assert.equal(
      await page
        .locator('.vpd-gallery-thumb')
        .first()
        .getAttribute('aria-pressed'),
      'true'
    );
    await page.keyboard.press('ArrowUp');
    assert.equal(await last.getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('ArrowRight');
    assert.equal(
      await page
        .locator('.vpd-gallery-thumb')
        .first()
        .getAttribute('aria-pressed'),
      'true'
    );
    const writesBefore = requests.filter(
      (request) =>
        request.path === '/api/public/request-cart' && request.method === 'POST'
    ).length;
    await page.locator('.vpd-mobile-action button').click();
    await page.waitForFunction(
      () => document.querySelector('.vg-cart span')?.textContent === '1'
    );
    await page.waitForTimeout(80);
    assert.equal(
      requests.filter(
        (request) =>
          request.path === '/api/public/request-cart' &&
          request.method === 'POST'
      ).length,
      writesBefore + 1
    );
    const toastBox = await page
      .locator('div[role="status"].fixed')
      .boundingBox();
    const actionBox = await page.locator('.vpd-mobile-bar').boundingBox();
    assert.ok(
      toastBox.y + toastBox.height <= actionBox.y,
      'cart feedback leaves mobile actions accessible'
    );
    await page.setViewportSize({ width: 1440, height: 1000 });
    assert.match(await page.locator('.vpd-purchase').innerText(), /Đã thêm/);
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await page.locator('.vg-cart span').innerText(), '1');
    for (const availability of ['HOLD', 'SOLD']) {
      await page.goto(
        origin + '/products/champagne?availability=' + availability,
        { waitUntil: 'networkidle' }
      );
      assert.equal(await page.locator('.vpd-purchase form').count(), 0);
      assert.equal(await page.locator('.vpd-mobile-action form').count(), 0);
    }
    await page.goto(origin + '/products/champagne?contact=1', {
      waitUntil: 'networkidle',
    });
    assert.equal(await page.locator('.vpd-price').innerText(), 'Liên hệ');
    assert.equal(
      await page.locator('.vpd-mobile-bar strong').innerText(),
      'Liên hệ'
    );
    assert.equal(await page.locator('.vpd-purchase form').count(), 0);
    await page.goto(
      origin + '/products/champagne?sparse=1&contact=1&locale=en',
      { waitUntil: 'networkidle' }
    );
    assert.equal(await page.locator('.vpd-price').innerText(), 'Contact');
    assert.equal(await page.locator('.vpd-specs').count(), 0);
    assert.equal(await page.locator('.vpd-story').count(), 0);
    assert.equal(await page.locator('.vpd-gallery-main').count(), 1);
    await page.goto(origin, { waitUntil: 'networkidle' });
    await page
      .locator('#selection .storefront-card')
      .first()
      .getByRole('link')
      .click();
    await page.waitForURL('**/products/champagne');
    assert.match(await page.locator('h1').innerText(), /Champagne/);
    assert.deepEqual(errors, []);
    await context.close();
    console.log(
      'PASS storefront editorial: real Home/Product/Header/Footer/Cart, editorial hero and collection navigation in both themes, 320–1920px, responsive heading/gallery rail, zoom/keyboard/focus, hidden-price/stock/empty data, locale, one cart POST and responsive synchronization.'
    );
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
