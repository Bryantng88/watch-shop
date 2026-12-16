/* eslint-disable @typescript-eslint/no-require-imports -- Controlled browser fixture. */
const assert = require("node:assert/strict"),
  path = require("node:path"),
  http = require("node:http");
const esbuild = require("./lib/admin-fixture-esbuild.cjs"),
  { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || "playwright");
(async () => {
  const root = process.cwd();
  const entry = `import React,{useState} from 'react';import{createRoot}from'react-dom/client';import{AdminButtonProvider}from'./src/domains/shared/ui/admin-design-contract/AdminButton';import{ADMIN_DARK_COLORS}from'./src/domains/shared/ui/admin-design-contract/admin-ui.foundation';import'./src/domains/shared/ui/admin-design-contract/AdminAppearance.css';import{WorkComments}from'./src/domains/personal-work/ui/WorkComments';import{DetachChecklistForm}from'./src/domains/personal-work/ui/DetachChecklistForm';import HomeView from './src/domains/storefront/content/HomeView';import{defaultHome,emptyImage}from'./src/domains/storefront/content/contract';import{PublicFooterContent}from'./src/domains/storefront/ui/PublicFooter';import'./src/app/(public)/storefront.css';
 const publicPage=location.search.includes('public'),home=defaultHome();home.sections=home.sections.map(s=>({...s,enabled:['about','closing'].includes(s.id)}));
 window.__comments=[];window.__posts=[];window.__splitCalls=[];window.__failComment=true;
 window.__listComments=async()=>({items:window.__comments,nextCursor:null});window.__postComment=async input=>{window.__posts.push(input);if(window.__failComment){window.__failComment=false;throw Error('Fixture gửi thất bại');}window.__comments=[{id:'comment1',body:input.body,createdAt:new Date().toISOString(),actor:{id:'actor',name:'Long',avatarUrl:null}}];return{id:'comment1'}};
 window.__split=async input=>{window.__splitCalls.push(input);if(window.__failSplit){window.__failSplit=false;throw Error('Fixture tách thất bại');}return{id:'new-work',existing:false}};
 function App(){const[result,setResult]=useState('');return publicPage?<div className="storefront-surface"><HomeView content={home} watches={[]} journal={null} images={{about:{...emptyImage(),url:'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="900" height="680"%3E%3Crect width="900" height="680" fill="%234c554d"/%3E%3Ccircle cx="450" cy="340" r="160" fill="%239aa49a"/%3E%3C/svg%3E'}}}/><PublicFooterContent general={home.general}/></div>:<AdminButtonProvider><div style={{padding:16,maxWidth:640,margin:'auto'}}><WorkComments taskItemId="parent" readOnly={false}/><form onSubmit={event=>{event.preventDefault();window.__parentSubmitted=true;}}><DetachChecklistForm work={{id:'parent',category:{key:'GENERAL'},workKind:null}} entry={{id:'entry',title:'Đầu việc lớn',isDone:false,updatedAt:'2026-12-16T00:00:00.000Z'}} categories={[{key:'GENERAL',label:'Cá nhân',domain:'GENERAL'},{key:'WATCHSHOP',label:'WatchShop',domain:'WATCHSHOP'}]} onClose={()=>{}} onCreated={async id=>{setResult(id)}}/></form><output aria-label="Kết quả tách">{result}</output></div></AdminButtonProvider>}
 if(!publicPage){document.documentElement.dataset.adminAppearance='dark';Object.entries(ADMIN_DARK_COLORS).forEach(([k,v])=>document.documentElement.style.setProperty('--admin-color-'+k,v));}createRoot(document.getElementById('root')).render(<App/>);`;
  const ports = {
    "../actions/personal-work.actions":
      "export const listWorkCommentsAction=(...args)=>window.__listComments(...args);export const postWorkCommentAction=input=>window.__postComment(input);export const detachPersonalChecklistAction=input=>window.__split(input);",
    "../content/service":
      'export const readHome=async()=>{throw Error("No live website reads in fixture")};',
    "./HomeHero": "export const HomeHero=()=>null;",
    "../ui/PublicWatchCard": "export default ()=>null;",
  };
  const built = await esbuild.build({
    adminScope: false,
    stdin: { contents: entry, resolveDir: root, loader: "tsx" },
    bundle: true,
    write: false,
    format: "iife",
    jsx: "automatic",
    plugins: [
      {
        name: "ports",
        setup(b) {
          b.onResolve({ filter: /.*/ }, (a) =>
            Object.hasOwn(ports, a.path)
              ? { path: a.path, namespace: "ports" }
              : undefined,
          );
          b.onLoad({ filter: /.*/, namespace: "ports" }, (a) => ({
            contents: ports[a.path],
            loader: "tsx",
            resolveDir: root,
          }));
        },
      },
    ],
  });
  const css = (
    await require("postcss")([
      require("tailwindcss")({
        ...require(path.join(root, "tailwind.config.js")),
        content: [
          path.join(root, "src/domains/personal-work/ui/*.tsx"),
          path.join(root, "src/domains/shared/ui/admin-design-contract/*.tsx"),
        ],
      }),
    ]).process("@tailwind base;@tailwind components;@tailwind utilities;", {
      from: undefined,
    })
  ).css;
  const server = http.createServer((_, res) => {
    res.setHeader("Content-Type", "text/html;charset=utf-8");
    res.end(
      '<meta name="viewport" content="width=device-width,initial-scale=1"><style>' +
        css +
        '</style><div id="root"></div><script>window.process={env:{}};' +
        built.outputFiles.find((f) => f.path.endsWith(".js")).text +
        "</script>",
    );
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH }
      : {}),
  });
  try {
    const page = await browser.newPage();
    const url = "http://127.0.0.1:" + server.address().port;
    await page.goto(url);
    const comment = page.getByRole("textbox", {
      name: "Viết bình luận",
      exact: true,
    });
    await comment.fill("Trao đổi ở công việc có đầu việc");
    await page
      .getByRole("button", { name: "Gửi bình luận", exact: true })
      .click();
    await page
      .getByRole("alert")
      .filter({ hasText: "Fixture gửi thất bại" })
      .waitFor();
    assert.equal(
      await comment.inputValue(),
      "Trao đổi ở công việc có đầu việc",
    );
    await page
      .getByRole("button", { name: "Gửi bình luận", exact: true })
      .click();
    await page
      .getByText("Trao đổi ở công việc có đầu việc", { exact: true })
      .waitFor();
    assert.equal(await comment.inputValue(), "");
    assert.equal(
      await page.evaluate(
        () => window.__posts[0].requestId === window.__posts[1].requestId,
      ),
      true,
      "failed send retains idempotency key",
    );
    const form = page.getByRole("region", {
      name: "Tách đầu việc thành công việc",
      exact: true,
    });
    await form
      .getByRole("textbox", { name: "Tên công việc", exact: true })
      .fill("Công việc được tách");
    await form
      .getByRole("textbox", { name: "Tên công việc", exact: true })
      .press("Enter");
    assert.equal(await page.evaluate(() => window.__splitCalls.length), 0);
    assert.equal(
      await page.evaluate(() => Boolean(window.__parentSubmitted)),
      false,
      "Enter in split title never submits the parent work form",
    );
    await page.evaluate(() => (window.__failSplit = true));
    await form
      .getByRole("button", { name: "Tách thành công việc", exact: true })
      .click();
    await form.getByRole("alert").waitFor();
    assert.equal(
      await form
        .getByRole("textbox", { name: "Tên công việc", exact: true })
        .inputValue(),
      "Công việc được tách",
    );
    await form
      .getByRole("button", { name: "Tách thành công việc", exact: true })
      .click();
    await page
      .getByLabel("Kết quả tách")
      .getByText("new-work", { exact: true })
      .waitFor();
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(url);
      await page
        .getByRole("textbox", { name: "Viết bình luận", exact: true })
        .waitFor();
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "admin overflow " + width,
      );
      await page.goto(url + "?public=1");
      await page
        .getByRole("region", { name: "Chính sách bán hàng", exact: true })
        .waitFor();
      assert.equal(await page.locator(".vg-closing").count(), 0);
      const image = await page.locator(".vg-about-image").boundingBox();
      assert.equal(image.x, 0, "about photo begins at viewport edge");
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "storefront overflow " + width,
      );
      const contact = page.getByRole("navigation", {
        name: "Kênh liên hệ Vintic",
        exact: true,
      });
      assert.equal(
        await contact
          .getByRole("link", { name: "Instagram", exact: true })
          .getAttribute("href"),
        "https://www.instagram.com/vinticwatch/",
      );
      assert.equal(
        await contact
          .getByRole("link", { name: "Facebook", exact: true })
          .getAttribute("href"),
        "https://www.facebook.com/profile.php?id=61585747980904",
      );
      assert.equal(
        await contact.getByRole("link", { name: "Zalo", exact: true }).count(),
        0,
      );
      assert.equal((await contact.innerText()).includes("↗"), false);
      const policy = page.getByRole("region", {
        name: "Chính sách bán hàng",
        exact: true,
      });
      assert.equal(await policy.getByRole("link").count(), 0);
      assert.equal(
        await policy.evaluate((el) => getComputedStyle(el).backgroundColor),
        "rgb(255, 255, 255)",
      );
      if (width < 761) {
        const copy = await page.locator(".vg-about-copy").boundingBox();
        const title = await page.locator(".vg-about-copy h2").boundingBox();
        assert(title.x >= width * 0.05, "mobile copy gutter");
        assert(copy.width <= width);
      }
    }
    console.log(
      "PASS work comment failure/retry, split review/Enter guard, official contacts/policies, full-width about and 320–1440px layout. Synthetic ports only.",
    );
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
