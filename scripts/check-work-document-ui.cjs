/* eslint-disable @typescript-eslint/no-require-imports -- Real document controls/renderers with synthetic owner-checked HTTP and confirmation ports. */
const assert = require("node:assert/strict"),
  fs = require("node:fs/promises"),
  path = require("node:path"),
  http = require("node:http");
const esbuild = require("./lib/admin-fixture-esbuild.cjs"),
  fixture = require("./lib/work-document-fixtures.cjs");
const { chromium } = require(
  process.env.PLAYWRIGHT_MODULE_PATH || "playwright",
);
(async () => {
  const root = path.resolve(__dirname, "..");
  const entry = `import React from'react';import{createRoot}from'react-dom/client';import{WorkDocumentAttachments}from'./src/domains/work-media/ui/WorkDocumentAttachments';window.__writes=[];window.__removed=0;window.__fail=false;window.__denied=false;window.__confirm=false;window.__html=0;const native=window.fetch;let items=['docx','xlsx','pdf'].map(format=>({id:format+'-1',name:'Private.'+format,format,state:'READY',url:'/api/admin/personal-work/files/'+format+'-1',sizeBytes:2048}));window.fetch=async(url,options={})=>{if(window.__html)return new Response('<html>Error</html>',{status:window.__html});if(options.method==='POST'){window.__writes.push(options.body.get('uploadId'));if(window.__fail)return new Response(JSON.stringify({error:'Lỗi tải giả lập'}),{status:503});return new Response(JSON.stringify({ok:true}));}if(options.method==='DELETE'){window.__removed++;items=items.filter(item=>!String(url).endsWith(item.id));return new Response(JSON.stringify({ok:true}));}if(String(url).includes('/files/'))return native(url,options);return new Response(JSON.stringify(window.__denied?{error:'Không có quyền xem tài liệu'}:{items,canEdit:!location.search.includes('viewer'),limit:20}),{status:window.__denied?403:200});};createRoot(document.getElementById('root')).render(<main className="mx-auto max-w-2xl p-4"><h1 className="text-lg font-bold">Tài liệu công việc</h1><input aria-label="Bản nháp công việc" defaultValue="Ghi chú chưa lưu"/><WorkDocumentAttachments workId="work-fixture"/></main>);`;
  const bundle = await esbuild.build({
    stdin: { contents: entry, loader: "tsx", resolveDir: root },
    bundle: true,
    write: false,
    format: "esm",
    jsx: "automatic",
    target: "es2022",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "ports",
        setup(build) {
          build.onResolve({ filter: /^@\/domains\/shared\/feedback$/ }, () => ({
            path: "dialog",
            namespace: "port",
          }));
          build.onLoad({ filter: /.*/, namespace: "port" }, () => ({
            contents:
              "export const useAppDialog=()=>({confirm:async()=>window.__confirm});",
            loader: "ts",
          }));
        },
      },
    ],
  });
  const worker = await esbuild.build({
    entryPoints: [
      path.join(root, "src/domains/work-media/ui/work-spreadsheet.worker.ts"),
    ],
    bundle: true,
    write: false,
    format: "iife",
    platform: "browser",
    target: "es2022",
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const css = (
    await require("postcss")([
      require("tailwindcss")({
        ...require(path.join(root, "tailwind.config.js")),
        content: [path.join(root, "src/**/*.{ts,tsx}")],
        corePlugins: { preflight: true },
      }),
    ]).process(
      await fs.readFile(path.join(root, "src/app/globals.css"), "utf8"),
      { from: undefined },
    )
  ).css;
  const mimes = {
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    pdf: "application/pdf",
  };
  const server = http.createServer(async (req, res) => {
    const format = /\/files\/(docx|xlsx|pdf)-1/.exec(req.url)?.[1];
    if (format) {
      res.setHeader("Content-Type", mimes[format]);
      return res.end(fixture[format]());
    }
    if (req.url === "/work-spreadsheet.worker.ts") {
      res.setHeader("Content-Type", "text/javascript");
      return res.end(worker.outputFiles[0].text);
    }
    if (req.url === "/pdfjs-dist/build/pdf.worker.min.mjs") {
      res.setHeader("Content-Type", "text/javascript");
      return res.end(
        await fs.readFile(
          path.join(root, "node_modules/pdfjs-dist/build/pdf.worker.min.mjs"),
        ),
      );
    }
    res.setHeader(
      "Content-Type",
      req.url === "/app.js" ? "text/javascript" : "text/html;charset=utf-8",
    );
    res.end(
      req.url === "/app.js"
        ? bundle.outputFiles.find((file) => file.path.endsWith(".js")).text
        : `<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body style="margin:0"><div id="root" class="admin-ui"></div><script type="module" src="/app.js"></script></body></html>`,
    );
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.CHROMIUM_EXECUTABLE }
      : {}),
    args: ["--no-sandbox"],
  });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.setDefaultTimeout(20000);
    const origin = "http://127.0.0.1:" + server.address().port;
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(origin);
      await page
        .getByRole("button", { name: "Xem Private.docx", exact: true })
        .waitFor();
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    const initial = page.url();
    await page
      .getByRole("button", { name: "Xem Private.docx", exact: true })
      .click();
    const dialog = page.getByRole("dialog", {
      name: "Private.docx",
      exact: true,
    });
    await dialog.waitFor();
    await page
      .frameLocator('iframe[title="Nội dung Word chỉ đọc"]')
      .getByText("Private work document fixture", { exact: true })
      .waitFor();
    assert.equal(page.url(), initial);
    assert.equal(await dialog.locator("iframe").getAttribute("sandbox"), "");
    assert.equal(
      await page.getByLabel("Bản nháp công việc").inputValue(),
      "Ghi chú chưa lưu",
    );
    await page.getByRole("button", { name: "Phóng to", exact: true }).click();
    await page.getByText("125%", { exact: true }).waitFor();
    await page
      .getByRole("button", { name: "Đóng tài liệu", exact: true })
      .click();
    await dialog.waitFor({ state: "detached" });
    assert.equal(
      await page
        .getByRole("button", { name: "Xem Private.docx", exact: true })
        .evaluate((node) => node === document.activeElement),
      true,
    );
    await page
      .getByRole("button", { name: "Xem Private.xlsx", exact: true })
      .click();
    await page
      .getByRole("region", { name: "Nội dung bảng tính" })
      .getByText("Private spreadsheet", { exact: true })
      .waitFor();
    await page
      .getByText("<img src=x onerror=alert(1)>", { exact: true })
      .waitFor();
    assert.equal(
      await page.getByRole("dialog").locator("table img").count(),
      0,
    );
    await page.getByRole("button", { name: "Cột sau", exact: true }).click();
    await page.getByText("Column 201", { exact: true }).waitFor();
    await page.getByLabel("Sheet", { exact: true }).selectOption("1");
    await page.getByText("Second sheet", { exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page
      .getByRole("button", { name: "Xem Private.pdf", exact: true })
      .click();
    await page.getByText("Trang 1/1", { exact: true }).waitFor();
    await page.waitForFunction(() => {
      const canvas = document.querySelector("canvas");
      return (
        canvas &&
        canvas.width > 0 &&
        canvas.height > 0 &&
        !document.body.textContent.includes("Đang hiển thị trang…")
      );
    });
    assert.equal(await page.getByRole("alert").count(), 0);
    assert.ok(
      await page
        .getByRole("dialog")
        .evaluate((node) => node.getBoundingClientRect().width <= innerWidth),
    );
    const out =
      process.env.WORK_DOCUMENT_SCREENSHOTS || "/tmp/work-document-preview";
    await fs.mkdir(out, { recursive: true });
    await page.screenshot({ path: path.join(out, "pdf-mobile.png") });
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
    await page.evaluate(() => (window.__fail = true));
    await page.locator("input[type=file]").setInputFiles({
      name: "test.pdf",
      mimeType: "application/pdf",
      buffer: fixture.pdf(),
    });
    await page.getByRole("alert").waitFor();
    const receipt = await page.evaluate(() => window.__writes[0]);
    await page.evaluate(() => (window.__fail = false));
    await page.getByRole("button", { name: "Thử lại", exact: true }).click();
    await page.waitForFunction(() => window.__writes.length === 2);
    assert.equal(await page.evaluate(() => window.__writes[1]), receipt);
    await page
      .getByRole("button", { name: "Gỡ Private.docx", exact: true })
      .click();
    assert.equal(await page.evaluate(() => window.__removed), 0);
    await page.evaluate(() => (window.__confirm = true));
    await page
      .getByRole("button", { name: "Gỡ Private.docx", exact: true })
      .click();
    await page.waitForFunction(() => window.__removed === 1);
    await page.evaluate(() => {
      window.__denied = true;
      window.dispatchEvent(new Event("focus"));
    });
    await page.getByRole("alert").waitFor();
    assert.equal(
      await page
        .getByRole("button", { name: "Thêm file", exact: true })
        .count(),
      0,
    );
    assert.equal(
      await page
        .getByRole("button", { name: "Xem Private.xlsx", exact: true })
        .count(),
      0,
    );
    await page.goto(origin + "?viewer");
    await page
      .getByRole("button", { name: "Xem Private.docx", exact: true })
      .waitFor();
    assert.equal(
      await page
        .getByRole("button", { name: "Thêm file", exact: true })
        .count(),
      0,
    );
    assert.equal(
      await page
        .getByRole("button", { name: "Gỡ Private.docx", exact: true })
        .count(),
      0,
    );
    await page
      .getByRole("button", { name: "Xem Private.docx", exact: true })
      .click();
    await page
      .frameLocator("iframe")
      .getByText("Private work document fixture", { exact: true })
      .waitFor();
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.screenshot({ path: path.join(out, "word-desktop.png") });
    await page
      .getByRole("button", { name: "Đóng tài liệu", exact: true })
      .click();
    assert.deepEqual(errors, []);
    console.log(
      "PASS real DOCX/XLSX/PDF rendering, sheet switching, text-only spreadsheet cells, PDF canvas, in-app mobile/desktop dialog, draft/focus, retry receipts and viewer/revoked-access controls. Business HTTP is a fixture port.",
    );
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
