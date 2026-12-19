/* eslint-disable @typescript-eslint/no-require-imports -- Synthetic browser regression using the actual vendor portal. */
const assert = require("node:assert/strict"),
  path = require("node:path"),
  fs = require("node:fs/promises"),
  http = require("node:http");
const root = path.resolve(__dirname, ".."),
  bundleTool = require("./lib/admin-fixture-esbuild.cjs");
const { chromium } = require(
  process.env.PLAYWRIGHT_MODULE_PATH || "playwright",
);
(async () => {
  const entry = `import React from 'react';import{createRoot}from'react-dom/client';import Workspace from './src/domains/contacts/ui/VendorReconciliationWorkspace';import Account from './src/domains/service/ui/vendor-portal/VendorTechnicalAccountPanel';createRoot(document.getElementById('root')).render(location.pathname==='/account'?<Account vendorId="v1" eligible technicalEligible={false}/>:<Workspace/>);`;
  const bundle = await bundleTool.build({
    stdin: { contents: entry, resolveDir: root, loader: "tsx" },
    bundle: true,
    format: "iife",
    write: false,
    jsx: "automatic",
  });
  const css = (
    await require("postcss")([
      require("tailwindcss")({
        ...require(path.join(root, "tailwind.config.js")),
        content: [path.join(root, "src/**/*.{ts,tsx}")],
      }),
    ]).process("@tailwind base;@tailwind components;@tailwind utilities;", {
      from: undefined,
    })
  ).css;
  const base = {
    vendorName: "NCC mẫu",
    customerLinked: true,
    asOf: "2026-12-13T09:00:00Z",
    pageSize: 20,
    total: 21,
    summaries: [
      {
        currency: "VND",
        direction: "OUT",
        remaining: 700000,
        unpriced: 1,
        count: 2,
      },
      {
        currency: "VND",
        direction: "IN",
        remaining: 1400000,
        unpriced: 0,
        count: 1,
      },
    ],
    items: [
      {
        id: "a",
        reference: "PN-001",
        kind: "ACQUISITION",
        action: "BUY_FROM_VENDOR",
        date: "2026-12-12T03:00:00Z",
        direction: "OUT",
        currency: "VND",
        total: 1000000,
        paid: 300000,
        remaining: 700000,
        watches: [
          {
            id: "i",
            imageUrl: "/api/vendor/reconciliation/ACQUISITION/a/items/i/image",
            title: "Đồng hồ minh hoạ có mua và bán",
            sku: "DEMO-001",
            quantity: 1,
            unitPrice: 500000,
            lineTotal: 500000,
            currency: "VND",
          },
          {
            id: "i2",
            imageUrl: "/api/vendor/reconciliation/ACQUISITION/a/items/i2/image",
            title: "Seiko mẫu",
            sku: "SEI-001",
            quantity: 1,
            unitPrice: 500000,
            lineTotal: 500000,
            currency: "VND",
          },
        ],
        watchCount: 2,
      },
      {
        id: "u",
        reference: "SR-002",
        kind: "TECHNICAL_ISSUE",
        action: "TECHNICAL_SERVICE",
        date: "2026-12-12T03:00:00Z",
        direction: "OUT",
        currency: "VND",
        total: null,
        paid: 0,
        remaining: null,
        watches: [],
        watchCount: 0,
      },
    ],
  };
  base.items.push({
    id: "o",
    reference: "OD-001",
    kind: "ORDER",
    action: "SELL_TO_VENDOR",
    date: "2026-12-13T03:00:00Z",
    direction: "IN",
    currency: "VND",
    total: 2000000,
    paid: 600000,
    remaining: 1400000,
    watches: [
      {
        id: "oi",
        imageUrl: "/api/vendor/reconciliation/ORDER/o/items/oi/image",
        title: "Đồng hồ minh hoạ có mua và bán",
        sku: "DEMO-001",
        quantity: 1,
        unitPrice: 500000,
        lineTotal: 500000,
        currency: "VND",
      },
    ],
    watchCount: 1,
  });
  const thumbnail = await fs.readFile(path.join(root, "public/temp_watch.jpg"));
  let status = 200,
    hold = false,
    requests = [],
    writes = [];
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://fixture");
    if (
      url.pathname.startsWith("/api/vendor/reconciliation/") &&
      url.pathname.endsWith("/image")
    ) {
      if (url.pathname.includes("/items/i2/")) {
        res.statusCode = 404;
        return res.end();
      }
      res.setHeader("Content-Type", "image/jpeg");
      res.setHeader("Cache-Control", "private, no-store");
      return res.end(thumbnail);
    }
    if (url.pathname === "/bundle.js") {
      res.setHeader("Content-Type", "application/javascript");
      return res.end(
        bundle.outputFiles.find((f) => f.path.endsWith(".js")).text,
      );
    }
    res.setHeader("Content-Type", "application/json");
    if (url.pathname === "/api/vendor/reconciliation") {
      requests.push(Object.fromEntries(url.searchParams));
      if (hold) await new Promise((r) => setTimeout(r, 150));
      res.statusCode = status;
      return res.end(
        JSON.stringify(
          status === 200
            ? {
                ...base,
                ...(url.searchParams.has("documentId")
                  ? {
                      items: base.items.filter(
                        (row) => row.id === url.searchParams.get("documentId"),
                      ),
                      detail: {
                        paymentTotal: 2,
                        paymentPage: 1,
                        paymentPageSize: 20,
                        payments: [
                          {
                            id: "receipt-paid",
                            reference: "PT-001",
                            amount: 300000,
                            currency: "VND",
                            status: "PAID",
                            method: "BANK_TRANSFER",
                            paidAt: "2026-12-12T04:00:00Z",
                            createdAt: "2026-12-11T04:00:00Z",
                            counted: true,
                          },
                          {
                            id: "receipt-open",
                            reference: "PT-002",
                            amount: 700000,
                            currency: "VND",
                            status: "UNPAID",
                            method: "CASH",
                            paidAt: null,
                            createdAt: "2026-12-11T04:00:00Z",
                            counted: false,
                          },
                        ],
                      },
                    }
                  : {}),
                query: {
                  page: Number(url.searchParams.get("page")),
                  view: url.searchParams.get("view"),
                  source: url.searchParams.get("source"),
                  direction: url.searchParams.get("direction"),
                  q: url.searchParams.get("q"),
                },
              }
            : { message: "Chưa được cấp quyền đối chiếu công nợ." },
        ),
      );
    }
    if (url.pathname.endsWith("/technical-access")) {
      if (req.method === "GET")
        return res.end(
          JSON.stringify({ account: null, canManageReconciliation: true }),
        );
      let body = "";
      for await (const c of req) body += c;
      writes.push(JSON.parse(body));
      res.statusCode = 400;
      return res.end(JSON.stringify({ message: "Giữ bản nhập để kiểm tra." }));
    }
    if (url.pathname === "/api/admin/contacts")
      return res.end(
        JSON.stringify({
          items: [
            {
              id: "customer1",
              name: "Khách hàng được chọn rõ ràng",
              phone: "0900000000",
            },
          ],
        }),
      );
    res.setHeader("Content-Type", "text/html");
    res.end(
      '<meta name="viewport" content="width=device-width,initial-scale=1"><style>' +
        css +
        '</style><div id="root"></div><script src="/bundle.js"></script>',
    );
  });
  await new Promise((r) =>
    server.listen(
      Number(process.env.VENDOR_RECONCILIATION_PREVIEW_PORT || 0),
      "127.0.0.1",
      r,
    ),
  );
  if (process.env.VENDOR_RECONCILIATION_PREVIEW_PORT) {
    console.log("Preview http://127.0.0.1:" + server.address().port);
    return;
  }
  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      ...(process.env.CHROMIUM_EXECUTABLE
        ? { executablePath: process.env.CHROMIUM_EXECUTABLE }
        : {}),
    });
    const page = await browser.newPage(),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const origin = "http://127.0.0.1:" + server.address().port;
    const shots =
      process.env.VENDOR_RECONCILIATION_SCREENSHOTS ||
      path.join(root, "outputs/vendor-reconciliation");
    await fs.mkdir(shots, { recursive: true });
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(origin);
      await page.getByText("PN-001", { exact: true }).waitFor();
      await page.waitForFunction(
        () =>
          document.querySelector('[aria-label="Watch trong PN-001"] img')
            ?.naturalWidth > 0,
      );
      await page.waitForFunction(
        () =>
          document.querySelectorAll('[aria-label="Watch trong PN-001"] img')[1]
            ?.hidden === true,
      );
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "no horizontal overflow " + width,
      );
      assert.equal(
        await page.getByText("Shop mua từ NCC mẫu", { exact: true }).count(),
        2,
      );
      assert.equal(
        await page.getByText("Shop bán cho NCC mẫu", { exact: true }).count(),
        1,
      );
      assert.equal(
        await page.locator('[aria-label="Watch trong PN-001"] li').count(),
        2,
      );
      await page.getByText("Seiko mẫu", { exact: false }).waitFor();
      await page.screenshot({
        path: path.join(shots, "vendor-reconciliation-" + width + ".png"),
        fullPage: true,
      });
      await page
        .getByRole("button", { name: "Đối chiếu PN-001", exact: true })
        .click();
      await page
        .getByRole("dialog")
        .getByText("PT-001", { exact: true })
        .waitFor();
      assert.equal(
        await page
          .getByRole("dialog")
          .getByText("Chưa ghi nhận", { exact: true })
          .count(),
        1,
      );
      await page
        .getByRole("dialog")
        .getByText("Đã tính vào số thanh toán", { exact: true })
        .waitFor();
      assert.equal(
        await page
          .getByRole("dialog")
          .getByTitle("Chưa thanh toán", { exact: true })
          .count(),
        1,
      );
      assert.equal(
        await page
          .getByRole("dialog")
          .getByRole("button", { name: /Xác nhận|Hoàn tất/ })
          .count(),
        0,
      );
      await page.screenshot({
        path: path.join(
          shots,
          "vendor-reconciliation-detail-" + width + ".png",
        ),
        fullPage: true,
      });
      await page
        .getByRole("button", { name: "Đóng hộp thoại", exact: true })
        .click();
    }
    await page
      .getByLabel("Loại giao dịch", { exact: true })
      .selectOption("ORDER");
    await page.waitForFunction(
      () =>
        document
          .querySelector('[aria-label="Danh sách đối chiếu"]')
          .getAttribute("aria-busy") === "false",
    );
    assert.equal(requests.at(-1).source, "ORDER");
    assert.equal(requests.at(-1).page, "1");
    await page.getByRole("button", { name: "Trang sau" }).click();
    await page.waitForFunction(
      () =>
        document
          .querySelector('[aria-label="Danh sách đối chiếu"]')
          .getAttribute("aria-busy") === "false",
    );
    assert.equal(requests.at(-1).page, "2");
    status = 403;
    hold = true;
    await page.getByRole("button", { name: "Tải lại", exact: true }).click();
    await page.getByRole("alert").waitFor();
    assert.equal(await page.getByText("PN-001", { exact: true }).count(), 0);
    await page.getByRole("button", { name: "Thử lại", exact: true }).waitFor();
    status = 200;
    await page.getByRole("button", { name: "Thử lại", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector('[role="alert"]'));
    await page.goto(origin + "/account");
    await page
      .getByRole("checkbox", { name: "Cho phép đối chiếu công nợ" })
      .waitFor();
    await page
      .getByRole("textbox", { name: "Tên đăng nhập", exact: true })
      .fill("vendor1");
    await page
      .getByLabel("Mật khẩu đăng nhập", { exact: true })
      .fill("secret-fixture");
    await page
      .getByRole("checkbox", { name: "Cho phép đối chiếu công nợ" })
      .check();
    await page.getByRole("button", { name: "Tìm", exact: true }).click();
    await page.getByLabel("Khách hàng liên kết").selectOption("customer1");
    await page
      .getByRole("button", { name: "Tạo tài khoản", exact: true })
      .click();
    await page.getByRole("alert").waitFor();
    assert.equal(writes.at(-1).reconciliation, true);
    assert.equal(writes.at(-1).customerId, "customer1");
    assert.equal(
      await page
        .getByRole("textbox", { name: "Tên đăng nhập", exact: true })
        .inputValue(),
      "vendor1",
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS reconciliation UI 320/390/768/1440: full inline watch lists, buy/sell actions, private images/fallback, filters, pagination, error/retry, explicit financial grant and customer selection, draft retention.",
    );
  } finally {
    await browser?.close();
    await new Promise((r) => server.close(r));
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
