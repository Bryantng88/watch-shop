/* eslint-disable @typescript-eslint/no-require-imports -- Real queue renderer with isolated external action/navigation ports. */
const assert = require("node:assert/strict"),
  http = require("node:http"),
  path = require("node:path");
const esbuild = require("./lib/admin-fixture-esbuild.cjs");
(async () => {
  const root = path.resolve(__dirname, "..");
  const entry = `import React from'react';import{createRoot}from'react-dom/client';import{QueueWorkQueue}from'./src/domains/task/ui/task-work/QueueWorkQueue';
const q=new URLSearchParams(location.search),payment=q.has('payment'),workflow=q.has('workflow');const item={id:'q1',taskItemId:'t1',targetType:payment?'PAYMENT':'WATCH',targetId:'watch1',source:'AUTO',status:'WAITING',preview:{title:'Watch mẫu',ref:'WATCH-001',status:'DRAFT'},feedbackCount:0,discussionCount:1,activityCount:1,latestActivityTitle:null,updatedAt:'2026-12-17T10:00:00Z',manualTransitions:[{actionKey:'test.start',label:'Bắt đầu',manualActionLabel:'Bắt đầu',fromState:'WAITING',toState:'IN_PROGRESS',enabled:true,reason:null},{actionKey:'test.check',label:'Kiểm tra thêm',manualActionLabel:'Kiểm tra thêm',fromState:'WAITING',toState:'IN_PROGRESS',enabled:true,reason:null}],...(payment?{payment:{status:'PENDING',direction:'OUT',type:'EXPENSE',purpose:'SERVICE',amount:300000,currency:'VND',method:'CASH',ownerType:'SERVICE',ownerRef:'SR-001',counterparty:'NCC mẫu',contact:null,createdAt:'2026-12-17T10:00:00Z',paidAt:null,itemCount:1,relatedItems:[]}}:{})};createRoot(document.getElementById('root')).render(<QueueWorkQueue taskItemId='t1' items={[item]} itemLabel='Watch' capabilities={{workflow,discussion:true}} workspaceWorkTypeKey={payment?'payment':'task'} onOpenQueueActivity={id=>window.openedActivity=id}/>);`;
  const ports = {
    "next/navigation": `export const useRouter=()=>({push(){},refresh(){},replace(){}});export const useSearchParams=()=>new URLSearchParams();`,
    "next/image": `import React from'react';export default function Image({fill,unoptimized,priority,...props}){return <img {...props}/>}`,
    "@/domains/shared/ui/work-object/WatchQuickPreviewTrigger": `import React from'react';export const WatchQuickPreviewTrigger=({children})=><>{children}</>;`,
    "@/domains/shared/ui/business/BusinessEntityPreview": `export const BusinessEntityPreviewModal=()=>null;export const useBusinessEntityPreview=()=>({open:false,preview:null,loading:false,error:null,openPreview(){},closePreview(){},refreshPreview(){}});`,
    "@/domains/shared/feedback/AppProgressProvider": `export const useAppProgress=()=>({show(){},update(){},hide(){}});`,
    "@/domains/shared/feedback/AppDialogProvider": `export const useAppDialog=()=>({confirm:async()=>true});`,
    "./use-manual-transition-feedback": `export const useManualTransitionFeedback=()=>({begin(){},success(){},failure(){},bulkResult(){}});`,
    "@/domains/task/actions/task.actions": `export const addPhotoshootReshootNoteAction=async()=>({ok:true});export const applyQueueItemManualTransitionsAction=async()=>({ok:true});export const applyQueueItemManualTransitionAction=async()=>({ok:true});export const reloadTaskItemQueueAction=async()=>({items:[]});`,
    "@/domains/task/client/operational-action.client": `export const submitOperationalBlueprintActionAction=async()=>({ok:true});`,
    "@/domains/coordination/ui/operation-delivery.client": `export const waitForOperationProjectionDeliveries=async()=>{};`,
  };
  const built = await esbuild.build({
    stdin: { contents: entry, resolveDir: root, loader: "tsx" },
    bundle: true,
    write: false,
    jsx: "automatic",
    plugins: [
      {
        name: "ports",
        setup(b) {
          b.onResolve({ filter: /.*/ }, (a) =>
            Object.hasOwn(ports, a.path)
              ? { path: a.path, namespace: "queue-test" }
              : undefined,
          );
          b.onLoad({ filter: /.*/, namespace: "queue-test" }, (a) => ({
            contents: ports[a.path],
            loader: "tsx",
            resolveDir: root,
          }));
        },
      },
    ],
  });
  const server = http.createServer((_, res) => {
    res.setHeader("content-type", "text/html;charset=utf-8");
    res.end(
      '<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script>' +
        built.outputFiles.find((x) => x.path.endsWith(".js")).text +
        "</script>",
    );
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { chromium } = require(
      process.env.PLAYWRIGHT_MODULE_PATH || "playwright",
    ),
    browser = await chromium.launch();
  try {
    const page = await browser.newPage(),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    for (const payment of [false, true])
      for (const workflow of [false, true]) {
        await page.goto(
          "http://127.0.0.1:" +
            server.address().port +
            "/?" +
            (payment ? "payment&" : "") +
            (workflow ? "workflow" : ""),
        );
        const table = page.getByRole("table", { name: "Watch", exact: true });
        await table.waitFor();
        assert.equal(
          await table.locator("thead th").count(),
          6 + (payment ? 3 : 0) + (workflow ? 1 : 0),
        );
        assert.equal(await table.locator("tbody tr").count(), 1);
        assert.equal(
          await table.locator("tbody tr > td").count(),
          6 + (payment ? 3 : 0) + (workflow ? 1 : 0),
        );
        assert.equal(await table.locator("tbody tr > :not(td)").count(), 0);
        await table
          .locator("tbody td")
          .nth(4 + (payment ? 3 : 0) + (workflow ? 1 : 0))
          .getByRole("button")
          .click();
        assert.equal(await page.evaluate(() => window.openedActivity), "q1");
        if (!payment) {
          await table
            .getByRole("checkbox", { name: "Select visible items" })
            .check();
          assert(
            await table
              .getByRole("checkbox", { name: "Select Watch mẫu" })
              .isChecked(),
          );
        }
        if (workflow) {
          const more = table.getByRole("button", {
            name: "More workflow actions",
            exact: true,
          });
          await more.click();
          const popup = page.getByRole("dialog", {
            name: "More workflow actions",
            exact: true,
          });
          await popup.waitFor();
          assert.equal(await table.getByRole("dialog").count(), 0);
          assert(
            await popup
              .getByRole("button", { name: "Kiểm tra thêm", exact: true })
              .isVisible(),
          );
          await popup.press("Escape");
          assert.equal(await popup.count(), 0);
        }
        for (const width of [390, 1440]) {
          await page.setViewportSize({ width, height: 900 });
          assert(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          );
        }
      }
    assert.deepEqual(errors, []);
    console.log(
      "PASS actual queue: payment/non-payment × workflow/no-workflow columns aligned; valid table rows, eligible bulk checkbox, activity callback, scroll contained 390/1440, no hydration errors.",
    );
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
