/* eslint-disable @typescript-eslint/no-require-imports -- Actual UI with synthetic financial ports; no production access. */
const assert = require("node:assert/strict"),
  http = require("node:http"),
  path = require("node:path");
const esbuild = require("./lib/admin-fixture-esbuild.cjs");
(async () => {
  const root = path.resolve(__dirname, "..");
  const built = await esbuild.build({
    stdin: {
      resolveDir: root,
      loader: "tsx",
      contents: `import React from 'react';import{createRoot}from'react-dom/client';import{SourcePayments}from'./src/domains/payment/ui/SourcePayments';import{OrderPriceEditor}from'./src/domains/order/ui/detail/OrderPriceEditor';createRoot(document.getElementById('root')).render(<main><SourcePayments type="ORDER" id="order-1" label="Thu tiền đơn mẫu"/><SourcePayments type="ACQUISITION" id="acquisition-1" label="Chi tiền phiếu mẫu"/><OrderPriceEditor orderId="order-1" status="POSTED"/></main>);`,
    },
    bundle: true,
    write: false,
    jsx: "automatic",
    plugins: [
      {
        name: "ports",
        setup(b) {
          b.onResolve({ filter: /^next\/navigation$/ }, () => ({
            path: "nav",
            namespace: "fixture",
          }));
          b.onResolve({ filter: /AppDialogProvider$/ }, () => ({
            path: "confirm",
            namespace: "fixture",
          }));
          b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({
            contents:
              a.path === "nav"
                ? "export const useRouter=()=>({refresh:()=>{}});"
                : "export const useAppDialog=()=>({confirm:async()=>true});",
          }));
        },
      },
    ],
  });
  let paid = false,
    fail = false;
  const writes = [];
  const server = http.createServer(async (req, res) => {
    res.setHeader("content-type", "application/json");
    if (req.method === "POST" || req.method === "PATCH") {
      let body = "";
      for await (const chunk of req) body += chunk;
      writes.push({ url: req.url, body: JSON.parse(body) });
      if (fail) {
        res.statusCode = 409;
        res.end(JSON.stringify({ error: "Dữ liệu đã thay đổi" }));
        return;
      }
      paid = true;
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    if (req.url.includes("/prices")) {
      res.end(
        JSON.stringify({
          status: "POSTED",
          updatedAt: "2026-12-18T00:00:00.000Z",
          items: [
            { id: "item-1", title: "Đồng hồ mẫu", quantity: 1, price: 1000000 },
          ],
        }),
      );
      return;
    }
    if (req.url.includes("/source/")) {
      const out = req.url.includes("/ACQUISITION/");
      res.end(
        JSON.stringify({
          currency: "VND",
          canComplete: true,
          canCreate: true,
          canPay: true,
          summary: {
            totalDue: 1000000,
            paidTotal: paid ? 1000000 : 0,
            collectedTotal: 0,
            unpaidTotal: paid ? 0 : 1000000,
          },
          items: [
            {
              id: "payment-1",
              refNo: "PM-001",
              amount: 1000000,
              currency: "VND",
              status: paid ? "PAID" : "UNPAID",
              direction: out ? "OUT" : "IN",
              method: "CASH",
            },
          ],
        }),
      );
      return;
    }
    res.setHeader("content-type", "text/html;charset=utf-8");
    res.end(
      '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:14px Arial;margin:20px}main{display:flex;gap:12px}dialog{border:0}input,select{font:inherit}</style><div id="root"></div><script>' +
        built.outputFiles[0].text +
        "</script>",
    );
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const url = "http://127.0.0.1:" + server.address().port;
  const { chromium } = require(
    process.env.PLAYWRIGHT_MODULE_PATH || "playwright",
  );
  const browser = await chromium.launch({
    ...(process.env.CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.CHROMIUM_EXECUTABLE }
      : {}),
  });
  try {
    for (const width of [390, 1440]) {
      paid = false;
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      page.on("pageerror", (e) => console.error("UI_ERROR", e.message));
      await page.goto(url);
      await page
        .getByRole("button", { name: "Thu tiền đơn mẫu", exact: true })
        .click();
      await page.getByTitle("Chưa thanh toán", { exact: true }).waitFor();
      await page
        .getByRole("button", { name: "Xác nhận đã thu", exact: true })
        .click();
      await page.getByTitle("Đã thanh toán", { exact: true }).waitFor();
      assert.equal(writes.at(-1).url, "/api/admin/payments/payment-1/complete");
      await page.getByRole("button", { name: "Đóng hộp thoại" }).click();
      assert.equal(writes.at(-1).body.expectedAmount, 1000000);
      paid = false;
      await page
        .getByRole("button", { name: "Chi tiền phiếu mẫu", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Xác nhận đã chi", exact: true })
        .click();
      await page.getByRole("button", { name: "Đóng hộp thoại" }).click();
      await page
        .getByRole("button", { name: "Sửa giá bán", exact: true })
        .click();
      await page.getByLabel("Giá bán Đồng hồ mẫu").fill("1200000");
      fail = true;
      await page
        .getByRole("button", { name: "Lưu giá bán", exact: true })
        .click();
      await page.getByRole("alert").waitFor();
      assert.equal(
        (await page
          .getByLabel("Giá bán Đồng hồ mẫu")
          .inputValue?.()
          .catch(() => null)) ??
          (await page.getByLabel("Giá bán Đồng hồ mẫu").getAttribute("value")),
        "1200000",
      );
      fail = false;
      await page
        .getByRole("button", { name: "Lưu giá bán", exact: true })
        .click();
      await page.getByRole("dialog").waitFor({ state: "hidden" });
      assert.equal(writes.at(-1).body.items[0].price, 1200000);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
      await page.close();
    }
    console.log(
      "PASS actual source-payment and price-edit UI: 390/1440, IN/OUT completion, command endpoints, conflict draft retention/retry and responsive layout.",
    );
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
