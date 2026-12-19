/* eslint-disable @typescript-eslint/no-require-imports -- Actual work UI with synthetic actions; verify creation-date layout and timestamp source. */
const assert = require("node:assert/strict"),
  http = require("node:http"),
  fs = require("node:fs/promises"),
  path = require("node:path");
const { buildFixture } = require("./smoke-work-responsive-ui.cjs");
(async () => {
  const previewToolbar = process.env.WORK_DATE_PREVIEW_PORT
    ? '<nav style="padding:12px 24px;display:flex;gap:16px;font:12px Arial"><span>Preview · dữ liệu mẫu</span><button onclick="document.documentElement.dataset.adminAppearance=\'simple\'">Simple</button><button onclick="document.documentElement.dataset.adminAppearance=\'dark\'">Midnight Blue</button></nav>'
    : "";
  const root = path.resolve(__dirname, ".."),
    built = await buildFixture();
  const foundation = require("typescript").transpileModule(
    await fs.readFile(
      path.join(
        root,
        "src/domains/shared/ui/admin-design-contract/admin-ui.foundation.ts",
      ),
      "utf8",
    ),
    { compilerOptions: { module: require("typescript").ModuleKind.CommonJS } },
  ).outputText;
  const paletteModule = { exports: {} };
  new Function("exports", foundation)(paletteModule.exports);
  const paletteCss = `html[data-admin-appearance="dark"] {${Object.entries(
    paletteModule.exports.ADMIN_DARK_COLORS,
  )
    .map(([key, value]) => `--admin-color-${key}:${value};`)
    .join("")}}`;
  const css =
    (
      await require("postcss")([
        require("tailwindcss")({
          ...require("../tailwind.config.js"),
          content: [path.join(root, "src/**/*.{ts,tsx}")],
        }),
      ]).process(
        await fs.readFile(path.join(root, "src/app/globals.css"), "utf8"),
        { from: path.join(root, "src/app/globals.css") },
      )
    ).css +
    (await fs.readFile(
      path.join(
        root,
        "src/domains/shared/ui/admin-design-contract/AdminAppearance.css",
      ),
      "utf8",
    ));
  const server = http.createServer((req, res) => {
    if (req.url.startsWith("/api/")) {
      res.setHeader("content-type", "application/json");
      return res.end(JSON.stringify({ items: [], limit: 20, canEdit: true }));
    }
    res.setHeader("content-type", "text/html;charset=utf-8");
    res.end(
      '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Công việc · Ngày tạo</title><style>' +
        css +
        paletteCss +
        "</style>" +
        previewToolbar +
        '<div id="root"></div><script>' +
        built.js +
        "</script>",
    );
  });
  await new Promise((r) =>
    server.listen(
      Number(process.env.WORK_DATE_PREVIEW_PORT || 0),
      "127.0.0.1",
      r,
    ),
  );
  const url = "http://127.0.0.1:" + server.address().port;
  if (process.env.WORK_DATE_PREVIEW_PORT) {
    console.log(url + "/?view=list");
    return;
  }
  const { chromium } = require(
      process.env.PLAYWRIGHT_MODULE_PATH || "playwright",
    ),
    browser = await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
  try {
    const page = await browser.newPage(),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(url + "/?view=list");
    await page.locator("[data-work-row]").first().waitFor();
    const timestamps = await page
      .locator("[data-work-row]")
      .evaluateAll((rows) =>
        rows.map((row) => ({
          id: row.dataset.workRow,
          created: row
            .querySelector("[data-work-created-at] time")
            ?.getAttribute("datetime"),
        })),
      );
    const source = await page.evaluate(() =>
      Object.fromEntries(
        window.__fixture.items.map((item) => [item.id, item.createdAt]),
      ),
    );
    for (const row of timestamps)
      assert.equal(
        row.created,
        new Date(source[row.id]).toISOString(),
        "creation time belongs to " + row.id,
      );
    for (const mode of ["simple", "dark"]) {
      await page.evaluate(
        (mode) => (document.documentElement.dataset.adminAppearance = mode),
        mode,
      );
      for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          "no page overflow " + width,
        );
        const row = page.locator("[data-work-row]").first(),
          date = row.locator("[data-work-created-at]");
        assert.equal(await row.locator("[data-work-meta]").getByText(/^Tạo /).count(),0,"creation date is not duplicated in metadata");
        assert.equal(await date.locator("time").evaluate(el => getComputedStyle(el).color), await row.getByRole("button", { name: /^Mở CV/ }).evaluate(el => getComputedStyle(el).color), "creation date has title contrast");
        if (width < 520) {
          assert.equal(
            await page
              .locator("[data-work-list-columns]")
              .evaluate((el) => getComputedStyle(el).display),
            "none",
          );
          assert(await date.getByText("Ngày tạo", { exact: true }).isVisible());
        } else {
          const heading = await page
              .locator("[data-work-list-columns] > span")
              .last()
              .boundingBox(),
            box = await date.boundingBox(),
            title = await row
              .getByRole("button", { name: /^Mở CV/ })
              .boundingBox();
          assert(
            Math.abs(heading.x + heading.width - box.x - box.width) < 2,
            "column header aligns",
          );
          assert(
            title.x + title.width <= box.x,
            "title does not collide with creation date",
          );
          const second = await page
            .locator("[data-work-row]")
            .nth(1)
            .locator("[data-work-created-at]")
            .boundingBox();
          assert(
            Math.abs(second.x + second.width - box.x - box.width) < 2,
            "creation values align across rows",
          );
        }
      }
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(url + "/?full=1");
    await page.locator("[data-work-row]").first().waitFor();
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "split calendar layout stays contained",
    );
    await page
      .locator("[data-work-row]")
      .first()
      .getByRole("button", { name: /^Mở CV/ })
      .click();
    await page.getByRole("dialog").waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "PASS creation date: actual createdAt timestamps, fixed aligned desktop column, metadata on narrow panes, title separation, Light/Midnight, 320/390/768/1440, split calendar and detail opening.",
    );
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
