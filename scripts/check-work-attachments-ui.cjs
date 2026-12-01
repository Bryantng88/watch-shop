/* eslint-disable @typescript-eslint/no-require-imports -- Real combined toolbar/components with synthetic owner-scoped HTTP and confirmation ports. */
const assert = require("node:assert/strict"),
  path = require("node:path"),
  http = require("node:http");
const esbuild = require("./lib/admin-fixture-esbuild.cjs");
const { chromium } = require(
  process.env.PLAYWRIGHT_MODULE_PATH || "playwright",
);
(async () => {
  const root = path.resolve(__dirname, "..");
  const entry = `import React from'react';import{createRoot}from'react-dom/client';import{WorkAttachments}from'./src/domains/work-media/ui/WorkAttachments';window.__confirm=false;window.__writes=[];window.__fail=false;let images=[],files=[];window.fetch=async(url,o={})=>{const image=String(url).includes('/images'),items=image?images:files;if(o.method==='POST'){const file=o.body.get('file');window.__writes.push({kind:image?'image':'document',id:o.body.get('uploadId'),name:file.name});if(window.__fail)return new Response(JSON.stringify({error:'Lỗi thử nghiệm, vui lòng thử lại.'}),{status:503});if(image)images=[{id:'photo',name:file.name,state:'READY',url:'/api/admin/personal-work/images/photo'}];else files=[{id:'document',name:file.name,format:'pdf',state:'READY',sizeBytes:1024,url:'/api/admin/personal-work/files/document'}];return new Response(JSON.stringify({ok:true}));}if(o.method==='DELETE'){if(image)images=[];else files=[];return new Response(JSON.stringify({ok:true}));}return new Response(JSON.stringify({items,canEdit:!location.search.includes('viewer'),limit:20}));};createRoot(document.getElementById('root')).render(<main className='mx-auto max-w-2xl p-4'><input aria-label='Bản nháp công việc' defaultValue='Ghi chú chưa lưu'/><WorkAttachments workId='fixture-work'/></main>);`;
  const bundle = await esbuild.build({
    stdin: { contents: entry, loader: "tsx", resolveDir: root },
    bundle: true,
    write: false,
    format: "esm",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "confirm",
        setup(b) {
          b.onResolve({ filter: /^@\/domains\/shared\/feedback$/ }, () => ({
            path: "confirm",
            namespace: "port",
          }));
          b.onLoad({ filter: /.*/, namespace: "port" }, () => ({
            contents:
              "export const useAppDialog=()=>({confirm:async()=>window.__confirm});",
          }));
        },
      },
    ],
  });
  const css = (
    await require("postcss")([
      require("tailwindcss")({
        ...require(path.join(root, "tailwind.config.js")),
        content: [path.join(root, "src/**/*.{ts,tsx}")],
        corePlugins: { preflight: true },
      }),
    ]).process("@tailwind base;@tailwind components;@tailwind utilities;", {
      from: undefined,
    })
  ).css;
  const server = http.createServer((req, res) => {
    if (req.url === "/app.js") {
      res.setHeader("content-type", "text/javascript");
      return res.end(
        bundle.outputFiles.find((f) => f.path.endsWith(".js")).text,
      );
    }
    if (req.url.startsWith("/api/admin/personal-work/images/photo")) {
      res.setHeader("content-type", "image/png");
      return res.end(
        Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1i0AAAAASUVORK5CYII=",
          "base64",
        ),
      );
    }
    res.setHeader("content-type", "text/html");
    res.end(
      '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>' +
        css +
        '</style><div id="root"></div><script type="module" src="/app.js"></script>',
    );
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const origin = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.CHROMIUM_EXECUTABLE }
      : {}),
  });
  try {
    for (const width of [320, 390, 768, 1440]) {
      const page = await browser.newPage({
        viewport: { width, height: 900 },
        hasTouch: width < 500,
        isMobile: width < 500,
      });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(origin);
      const toolbar = page.getByRole("region", {
          name: "Đính kèm công việc",
          exact: true,
        }),
        photo = toolbar.getByRole("button", { name: "Thêm ảnh", exact: true }),
        doc = toolbar.getByRole("button", { name: "Thêm file", exact: true });
      await photo.waitFor();
      await page.waitForFunction(() => {
        const b = document.querySelector('[aria-label="Thêm ảnh"]');
        return b && !b.disabled;
      });
      const boxes = await Promise.all([photo.boundingBox(), doc.boundingBox()]);
      assert.ok(
        Math.abs(boxes[0].y - boxes[1].y) < 1,
        "upload actions share one row",
      );
      assert.ok(
        boxes.every(
          (box) =>
            box.width >= (width < 500 ? 44 : 32) &&
            box.height >= (width < 500 ? 44 : 32),
        ),
      );
      assert.equal(await photo.innerText(), "");
      assert.equal(await doc.innerText(), "");
      assert.equal(
        (await toolbar.innerText()).trim(),
        "Đính kèm",
        "empty state has no duplicate headings/explanations",
      );
      assert.match(await photo.getAttribute("title"), /JPEG\/PNG\/WebP/);
      assert.match(await doc.getAttribute("title"), /DOCX\/XLSX\/PDF/);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
      const png = {
        name: "Ảnh minh chứng.png",
        mimeType: "image/png",
        buffer: Buffer.from("image-fixture"),
      };
      let chooser = page.waitForEvent("filechooser");
      await photo.click();
      await (await chooser).setFiles(png);
      await toolbar
        .getByRole("button", { name: "Xem Ảnh minh chứng.png", exact: true })
        .waitFor();
      assert.match(await photo.getAttribute("title"), /1\/20/);
      await page.evaluate(() => (window.__fail = true));
      chooser = page.waitForEvent("filechooser");
      await doc.click();
      await (
        await chooser
      ).setFiles({
        name: "Báo cáo.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.7 fixture"),
      });
      await toolbar.getByRole("alert").waitFor();
      await page.evaluate(() => (window.__fail = false));
      await toolbar
        .getByRole("button", { name: "Thử lại", exact: true })
        .click();
      await toolbar
        .getByRole("button", { name: "Xem Báo cáo.pdf", exact: true })
        .waitFor();
      const writes = await page.evaluate(() => window.__writes);
      assert.equal(writes[0].kind, "image");
      assert.equal(writes[1].kind, "document");
      assert.equal(
        writes[1].id,
        writes[2].id,
        "document retry retains receipt ID",
      );
      assert.equal(
        await page.getByLabel("Bản nháp công việc").inputValue(),
        "Ghi chú chưa lưu",
      );
      await toolbar
        .getByRole("button", { name: "Gỡ Báo cáo.pdf", exact: true })
        .click();
      assert.equal(
        await toolbar
          .getByRole("button", { name: "Xem Báo cáo.pdf", exact: true })
          .count(),
        1,
      );
      await page.evaluate(() => (window.__confirm = true));
      await toolbar
        .getByRole("button", { name: "Gỡ Báo cáo.pdf", exact: true })
        .click();
      await toolbar
        .getByRole("button", { name: "Xem Báo cáo.pdf", exact: true })
        .waitFor({ state: "detached" });
      assert.deepEqual(errors, []);
      await page.close();
    }
    const viewer = await browser.newPage();
    await viewer.goto(origin + "/?viewer");
    await viewer
      .getByRole("region", { name: "Đính kèm công việc", exact: true })
      .waitFor();
    await viewer.waitForFunction(
      () => !document.querySelector('[aria-label="Thêm ảnh"]'),
    );
    assert.equal(
      await viewer.getByRole("button", { name: /Thêm ảnh|Thêm file/ }).count(),
      0,
    );
    await viewer.close();
    console.log(
      "PASS combined attachment toolbar at 320/390/768/1440: one icon-only row, compact empty state, real file choosers, profile-specific uploads, stable retry ID, confirmed removal, preserved draft and viewer permissions.",
    );
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
