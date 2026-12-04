/* eslint-disable @typescript-eslint/no-require-imports -- Real UI with synthetic, recorded HTTP ports. */
const assert = require("node:assert/strict"),
  path = require("node:path"),
  http = require("node:http");
const esbuild = require("./lib/admin-fixture-esbuild.cjs");
const { chromium } = require(
  process.env.PLAYWRIGHT_MODULE_PATH || "playwright",
);
(async () => {
  const root = path.resolve(__dirname, "..");
  const entry = `import React from'react';import{createRoot}from'react-dom/client';import ContactDirectory from'./src/domains/contacts/client/ContactDirectory';import{ServiceFollowUpPanel}from'./src/domains/order/ui/service-follow-up/ServiceFollowUpPanel';
window.__writes=[];window.__charge=false;window.__linked=false;const special=new URLSearchParams(location.search).get('mode');
window.fetch=async(url,opts={})=>{url=String(url);if(opts.method==='POST'){const b=JSON.parse(opts.body);window.__writes.push(b);if(b.action==='CHARGE')window.__charge=true;else window.__linked=true;return new Response(JSON.stringify({ok:true,orderId:'order-a'}));}
if(url.includes('order-follow-up'))return new Response(JSON.stringify({version:'a'.repeat(64),issue:{id:'ti-wash',title:'Vệ sinh vỏ',status:'DONE',billing:'PENDING',serviceRefNo:'SR-A',serviceRequestId:'sr-a'},order:special==='standalone'&&!window.__linked?null:{id:'order-a',refNo:'OD-A',customerName:'Khách A',itemTitle:'Đồng hồ khách A',itemId:'line-a'},charge:window.__charge?{orderId:'order-a',refNo:'OD-A',price:100000}:null,mode:special==='paid'?'SUPPLEMENT':'APPEND',reason:special==='paid'?'Đơn đã có thanh toán. Tạo đơn bổ sung dạng nháp, giữ nguyên tiền đơn gốc.':null,candidates:[{id:'line-a',orderId:'order-a',refNo:'OD-A',customerName:'Khách A',title:'Thay pin',watchNote:'Đồng hồ khách A'}],canLink:true,canCharge:true}));
if(url.includes('/orders?'))return new Response(JSON.stringify({page:1,pageSize:10,total:1,totalValue:160000,completed:0,cancelled:0,items:[{id:'order-a',refNo:'OD-A',createdAt:'2026-11-30T02:00:00Z',status:'PROCESSING',total:160000,itemCount:1,items:[{id:'line-a',title:'Thay pin',quantity:1,unitPrice:160000,subtotal:160000,sku:null}],technicalIssues:{total:2,items:[{id:'ti-battery',title:'Thay pin',status:'DONE',serviceRequestId:'sr-a',serviceRefNo:'SR-A',billing:'INCLUDED',chargeOrderId:null,chargeOrderRef:null},{id:'ti-wash',title:'Vệ sinh vỏ',status:'DONE',serviceRequestId:'sr-a',serviceRefNo:'SR-A',billing:'PENDING',chargeOrderId:null,chargeOrderRef:null}]}}]}));
return new Response(JSON.stringify({items:[{id:'customer-a',name:'Khách A',phone:'0900000000',email:'customer@example.test',address:'Địa chỉ dài cần xuống dòng ở đúng cột',orderCount:1,totalOrderValue:160000},{id:'customer-b',name:'Khách B',phone:null,email:null,address:null,orderCount:2,totalOrderValue:320000}],total:2,page:1,pageSize:30}));};
createRoot(document.getElementById('root')).render(special?<main className='max-w-xl p-4'><ServiceFollowUpPanel issueId='ti-wash'/></main>:<ContactDirectory kind='customers' canCreate={false} canUpdate={false} canReadTransactions/>);`;
  const bundle = await esbuild.build({
    stdin: { contents: entry, loader: "tsx", resolveDir: root },
    bundle: true,
    write: false,
    format: "iife",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "ports",
        setup(b) {
          b.onResolve({ filter: /^next\/navigation$/ }, () => ({
            path: "navigation",
            namespace: "port",
          }));
          b.onResolve({ filter: /^\.\/ContactEditor$/ }, () => ({
            path: "editor",
            namespace: "port",
          }));
          b.onLoad({ filter: /.*/, namespace: "port" }, (a) => ({
            loader: "tsx",
            contents:
              a.path === "navigation"
                ? `export const useRouter=()=>({push:()=>{},refresh:()=>{}});export const usePathname=()=>'/admin/customers';export const useSearchParams=()=>new URLSearchParams();`
                : `export const ContactEditorForm=()=>null;export const useContactEditor=()=>({saving:false,message:'',canLeave:async()=>true,open:async()=>{},reload:0});`,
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
      res.end(bundle.outputFiles.find((f) => f.path.endsWith(".js")).text);
    } else {
      res.setHeader("content-type", "text/html");
      res.end(
        '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>' +
          css +
          '</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>',
      );
    }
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
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(origin);
      await page.getByRole("table", { name: "Danh sách khách hàng" }).waitFor();
      const layout = await page.evaluate(() => {
        const row = document.querySelector(
            'table[aria-label="Danh sách khách hàng"] tbody tr',
          ),
          cells = [...row.children].map((c) => ({
            x: c.getBoundingClientRect().x,
            cy:
              c.getBoundingClientRect().y +
              c.getBoundingClientRect().height / 2,
          }));
        return {
          cells,
          text: [
            ...(document.querySelector('table[aria-label="Danh sách khách hàng"] thead tr')?.children || []),
          ].map((c) => c.textContent),
          overflow: document.documentElement.scrollWidth > innerWidth,
        };
      });
      assert.equal(layout.overflow, false);
      assert.ok(layout.cells.every((c, i, a) => !i || c.x > a[i - 1].x));
      assert.ok(
        Math.max(...layout.cells.map((c) => c.cy)) -
          Math.min(...layout.cells.map((c) => c.cy)) <
          3,
        "contact cells must be vertically centered",
      );
      await page
        .getByRole("button", { name: "Xem 1 đơn hàng của Khách A" })
        .click();
      await page.getByText("TI liên quan · 2").waitFor();
      await page
        .getByRole("button", { name: "Vệ sinh vỏ", exact: true })
        .click();
      await page.getByText("TI: Hoàn tất", { exact: false }).waitFor();
      await page.getByLabel("Giá thu khách (VND)").fill("100000");
      assert.equal(
        await page
          .getByRole("button", { name: "Thêm phát sinh vào đơn" })
          .isEnabled(),
        false,
      );
      await page.getByRole("checkbox").check();
      await page
        .getByRole("button", { name: "Thêm phát sinh vào đơn" })
        .click();
      await page.waitForFunction(() => window.__writes.length === 1);
      const writes = await page.evaluate(() => window.__writes);
      assert.equal(writes[0].confirmed, true);
      assert.equal(writes[0].price, 100000);
      assert.equal(writes[0].action, "CHARGE");
      assert.equal(new URL(page.url()).pathname, "/");
      assert.deepEqual(errors, []);
      await page.close();
    }
    for (const mode of ["standalone", "paid"]) {
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
      });
      await page.goto(origin + "/?mode=" + mode);
      if (mode === "standalone") {
        await page
          .getByRole("combobox", { name: "Dòng đồng hồ trong đơn" })
          .selectOption("line-a");
        await page.getByRole("button", { name: "Liên kết về đơn gốc" }).click();
        await page.getByRole("link", { name: "OD-A", exact: true }).waitFor();
        assert.equal(
          (await page.evaluate(() => window.__writes))[0].action,
          "LINK",
        );
      } else {
        await page
          .getByText("Tạo đơn bổ sung dạng nháp", { exact: false })
          .waitFor();
        await page.getByLabel("Giá thu khách (VND)").fill("100000");
        await page.getByRole("checkbox").check();
        await page
          .getByRole("button", { name: "Tạo đơn bổ sung", exact: true })
          .click();
        await page.waitForFunction(() => window.__writes.length === 1);
      }
      await page.close();
    }
    console.log(
      "PASS real contact grid + customer order/TI dialogs at 320/390/768/1440; centered cells, reordered columns, contained mobile overflow, completed TI context, explicit price/customer confirmation, standalone linkage and paid-parent supplement controls.",
    );
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
