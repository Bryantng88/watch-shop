/* eslint-disable @typescript-eslint/no-require-imports -- Browser tests exercise actual shared components and business adapters. */
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const http = require("node:http");
const bundle = require("./lib/admin-fixture-esbuild.cjs");
const root = path.resolve(__dirname, "..");
const entry = `
import React,{useState,useEffect} from 'react';import{createRoot}from'react-dom/client';
import{AdminDataTable}from'./src/domains/shared/ui/admin-design-contract/AdminDataTable';
import{AdminFormSection,AdminFormFields,AdminFormActions}from'./src/domains/shared/ui/admin-design-contract/AdminFormSection';
import{AdminButton}from'./src/domains/shared/ui/admin-design-contract/AdminButton';
import{ADMIN_DARK_COLORS}from'./src/domains/shared/ui/admin-design-contract/admin-ui.foundation';
import PaymentTable from'./src/domains/payment/ui/PaymentTable';
import LegacyPaymentTable from'./src/domains/payment/payment/ui/PaymentTable';
import ShipmentTable from'./src/domains/shipment/ui/list/ShipmentListTable';
import './src/domains/shared/ui/admin-design-contract/AdminAppearance.css';
window.theme=dark=>{document.documentElement.dataset.adminAppearance=dark?'dark':'simple';for(const[k,v]of Object.entries(ADMIN_DARK_COLORS))dark?document.documentElement.style.setProperty('--admin-color-'+k,v):document.documentElement.style.removeProperty('--admin-color-'+k)};
function RowInput({id}){useEffect(()=>{window.mounts=(window.mounts||0)+1;},[]);return <input aria-label={'Draft '+id} defaultValue='' className='border border-slate-200 rounded-lg px-3 py-2 w-full'/>}
function App(){const[selected,setSelected]=useState(new Set(['outside'])),[items,setItems]=useState([{id:'a',name:'Seiko'},{id:'b',name:'Citizen'},{id:'c',name:'Locked',locked:true}]),[busy,setBusy]=useState(false),[error,setError]=useState(false),[expanded,setExpanded]=useState(null),[open,setOpen]=useState(true),[revision,setRevision]=useState(0);
const[payments,setPayments]=useState([{id:'p1',refNo:'PAY-001',amount:300000,direction:'OUT',status:'PENDING',currency:'VND',method:'BANK_TRANSFER'}]);
const props={payments,setPayments,owner:{id:'o',type:'ORDER',direction:'IN',listEndpoint:'/unused'},allowComplete:true,onReload:async()=>{},onCompletePayment:async payload=>{window.complete=payload},onCancelPayment:async payload=>{window.cancel=payload}};
const Payment=location.search.includes('legacy')?LegacyPaymentTable:PaymentTable;
return <main style={{maxWidth:1200,margin:'auto',padding:16}}><h1>Component bảng và form dùng chung</h1><nav style={{display:'flex',gap:8,flexWrap:'wrap',margin:'16px 0'}}><button onClick={()=>window.theme(false)}>Simple</button><button onClick={()=>window.theme(true)}>Midnight</button><button onClick={()=>setBusy(!busy)}>Busy</button><button onClick={()=>setError(!error)}>Error</button><button onClick={()=>setItems([])}>Empty</button><button onClick={()=>setItems(x=>[...x].reverse())}>Reverse</button><button onClick={()=>setRevision(x=>x+1)}>Refresh</button></nav><output data-testid='selection'>{[...selected].sort().join(',')}</output><output data-testid='revision'>{revision}</output>
<AdminDataTable testId='table' label='Danh sách mẫu' items={items} rowKey={item=>item.id} loading={busy} error={error?'Không đọc được dữ liệu':null} onRetry={()=>setError(false)} mobile='stack' selection={{selectedKeys:selected,onChange:setSelected,isDisabled:item=>item.locked,label:item=>'Chọn '+item.name}} columns={[{key:'identity',label:'Đồng hồ',primary:true,cell:item=><strong>{item.name}</strong>},{key:'draft',label:'Ghi chú',width:300,cell:item=><RowInput id={item.id}/>},{key:'actions',label:'Thao tác',width:130,align:'end',sticky:true,cell:item=><AdminButton variant='secondary' density='compact' onClick={()=>setExpanded(expanded===item.id?null:item.id)}>Mở {item.id}</AdminButton>}]} renderExpandedRow={item=>expanded===item.id?<label>Thông tin thêm <input aria-label='Expanded draft' defaultValue=''/></label>:null}/>
<div style={{marginTop:24}}><AdminFormSection title='Thông tin phiếu' description='Một khung thống nhất cho các form' open={open} onToggle={()=>setOpen(!open)} actions={<AdminButton variant='quiet' onClick={()=>setRevision(x=>x+1)}>Thao tác phụ</AdminButton>}><form onSubmit={e=>{e.preventDefault();window.formSaved=true}}><AdminFormFields><label>Tên phiếu<input aria-label='Tên phiếu' required className='border border-slate-200 w-full'/></label><label>Ghi chú<input aria-label='Ghi chú phiếu' className='border border-slate-200 w-full'/></label></AdminFormFields><AdminFormActions><AdminButton type='submit' variant='primary'>Lưu phiếu</AdminButton></AdminFormActions></form></AdminFormSection></div>
<div style={{marginTop:24}}><Payment {...props}/></div>
<div style={{marginTop:24}}><ShipmentTable items={[{id:'ship1',refNo:'SHIP-001',orderId:'order1',orderRefNo:'DH-001',status:'READY',customerName:'Người nhận',shipPhone:'0900000000',shipAddress:'1 đường mẫu',shipCity:'HCM',shippingAmount:30000,updatedAt:'2026-12-17T10:00:00Z'}]} total={1} page={1} totalPages={1} pathname='/shipments' searchParams={new URLSearchParams()} onEdit={item=>window.shipmentEdit=item.id}/></div></main>}
window.theme(true);createRoot(document.getElementById('root')).render(<App/>);`;
(async () => {
  const built = await bundle.build({
    stdin: { contents: entry, resolveDir: root, loader: "tsx" },
    bundle: true,
    write: false,
    jsx: "automatic",
  });
  const css = (
    await require("postcss")([
      require("tailwindcss")({
        ...require("../tailwind.config.js"),
        content: [
          { raw: entry, extension: "tsx" },
          path.join(root, "src/domains/shared/ui/**/*.tsx"),
          path.join(root, "src/domains/payment/**/*.tsx"),
          path.join(root, "src/domains/shipment/ui/**/*.tsx"),
        ],
      }),
    ]).process(
      await fs.readFile(path.join(root, "src/app/globals.css"), "utf8"),
      { from: path.join(root, "src/app/globals.css") },
    )
  ).css;
  const server = http.createServer((_, res) => {
    res.setHeader("content-type", "text/html;charset=utf-8");
    res.end(
      '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bảng và form dùng chung</title><style>' +
        css +
        '</style><div id="root"></div><script>' +
        built.outputFiles.find((x) => x.path.endsWith(".js")).text +
        "</script>",
    );
  });
  await new Promise((r) =>
    server.listen(Number(process.env.TABLE_PREVIEW_PORT || 0), "127.0.0.1", r),
  );
  const url = "http://127.0.0.1:" + server.address().port;
  if (process.env.TABLE_PREVIEW_PORT) {
    console.log(url);
    return;
  }
  const { chromium } = require(
      process.env.PLAYWRIGHT_MODULE_PATH || "playwright",
    ),
    browser = await chromium.launch();
  try {
    const page = await browser.newPage({
        viewport: { width: 1440, height: 1000 },
      }),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(url);
    const table = page.getByTestId("table"),
      pageCheck = table.getByRole("checkbox", {
        name: "Chọn các mục trên trang",
      });
    await pageCheck.check();
    assert.equal(
      await page.getByTestId("selection").textContent(),
      "a,b,outside",
    );
    assert(
      await table.getByRole("checkbox", { name: "Chọn Locked" }).isDisabled(),
    );
    await table.getByRole("checkbox", { name: "Chọn Seiko" }).uncheck();
    assert(await pageCheck.evaluate((el) => el.indeterminate));
    await pageCheck.check();
    await pageCheck.uncheck();
    assert.equal(await page.getByTestId("selection").textContent(), "outside");
    await table.getByLabel("Draft a").fill("Giữ nội dung đang sửa");
    await page.getByRole("button", { name: "Reverse", exact: true }).click();
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    assert.equal(
      await table.getByLabel("Draft a").inputValue(),
      "Giữ nội dung đang sửa",
    );
    assert.equal(await page.evaluate(() => window.mounts), 3);
    await table.getByRole("button", { name: "Mở a", exact: true }).click();
    await page.getByLabel("Expanded draft").fill("Nháp mở rộng");
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    assert.equal(
      await page.getByLabel("Expanded draft").inputValue(),
      "Nháp mở rộng",
    );
    assert.equal(
      await table.locator("tr[data-expanded] td").getAttribute("colspan"),
      "4",
    );
    await page.getByRole("button", { name: "Busy", exact: true }).click();
    assert(await pageCheck.isDisabled());
    assert.equal(await table.getAttribute("aria-busy"), "true");
    await page.getByRole("button", { name: "Busy", exact: true }).click();
    for (const dark of [false, true]) {
      await page.evaluate((d) => window.theme(d), dark);
      const row = table.locator("tbody tr:not([data-expanded])").first(),
        sticky = row.locator("td").last();
      await row.locator("td").nth(1).hover();
      assert.equal(
        await sticky.evaluate((el) => getComputedStyle(el).backgroundColor),
        await row.evaluate((el) => getComputedStyle(el).backgroundColor),
      );
      await sticky.getByRole("button").focus();
      assert.equal(
        await sticky.evaluate((el) => getComputedStyle(el).backgroundColor),
        await row.evaluate((el) => getComputedStyle(el).backgroundColor),
      );
      assert.equal(
        await row.evaluate((el) => getComputedStyle(el).borderBottomColor),
        dark ? "rgba(0, 0, 0, 0)" : "rgb(241, 245, 249)",
      );
    }
    const form = page.locator("[data-admin-form-section]");
    await form
      .getByRole("button", { name: "Thao tác phụ", exact: true })
      .click();
    assert.equal(await page.evaluate(() => window.formSaved), undefined);
    await form.getByLabel("Tên phiếu", { exact: true }).fill("PN mẫu");
    await form.getByRole("button", { name: "Lưu phiếu", exact: true }).click();
    assert.equal(await page.evaluate(() => window.formSaved), true);
    await form.getByRole("button", { name: "Thu gọn Thông tin phiếu" }).click();
    assert.equal(
      await form.getByLabel("Tên phiếu", { exact: true }).count(),
      0,
    );
    await form.getByRole("button", { name: "Mở rộng Thông tin phiếu" }).click();
    // Actual payment form: parent refresh must preserve the open draft; callbacks and amount direction remain unchanged.
    for (const legacy of [false, true]) {
      await page.goto(url + (legacy ? "?legacy" : ""));
      const payments = page.getByRole("table", {
        name: "Danh sách payment",
        exact: true,
      });
      assert(
        await payments.getByText("-300.000 VND", { exact: true }).isVisible(),
      );
      await payments
        .getByRole("button", { name: "Hoàn tất", exact: true })
        .click();
      await page.getByPlaceholder("Mã tham chiếu / đối soát").fill("REF-1");
      await page.getByPlaceholder("Ghi chú hoàn tất").fill("Đã kiểm tra");
      await page.getByRole("button", { name: "Refresh", exact: true }).click();
      assert.equal(
        await page.getByPlaceholder("Mã tham chiếu / đối soát").inputValue(),
        "REF-1",
      );
      await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
      await page.waitForFunction(() => window.complete);
      assert.deepEqual(await page.evaluate(() => window.complete), {
        paymentId: "p1",
        reference: "REF-1",
        note: "Đã kiểm tra",
      });
    }
    // Hook-based adapter retains portal menus inside the shared scrolling table.
    const shipment = page.getByRole("table", {
      name: "Danh sách giao hàng",
      exact: true,
    });
    await shipment.getByRole("button").last().click();
    const edit = page
      .getByRole("button", { name: "Chỉnh shipment", exact: true })
      .last();
    await edit.click();
    assert.equal(await page.evaluate(() => window.shipmentEdit), "ship1");
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "page overflow " + width,
      );
      if (width < 768) {
        const cells = table.locator("tbody tr").first().locator("td");
        assert.equal(
          await cells
            .nth(2)
            .evaluate((el) => getComputedStyle(el, "::before").content),
          '"Ghi chú"',
        );
      }
    }
    await page.getByRole("button", { name: "Error", exact: true }).click();
    assert(await table.getByRole("alert").isVisible());
    await table.getByRole("button", { name: "Thử lại", exact: true }).click();
    await page.getByRole("button", { name: "Empty", exact: true }).click();
    assert(
      await table
        .getByText("Không có mục phù hợp.", { exact: true })
        .isVisible(),
    );
    await page.getByRole("button", { name: "Busy", exact: true }).click();
    assert(await table.getByText("Đang tải…", { exact: true }).isVisible());
    assert.deepEqual(errors, []);
    console.log(
      "PASS shared table/form: eligible/off-page/mixed selection, stable row and expanded drafts, busy/error/retry/empty, Light/Midnight sticky hover/focus, mobile stack/scroll, actual Payment adapters and Shipment action portal.",
    );
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
