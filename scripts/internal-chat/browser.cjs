/* eslint-disable @typescript-eslint/no-require-imports -- Standalone browser acceptance runner. */
const { build } = require("../lib/admin-fixture-esbuild.cjs");
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");
(async () => {
  const root = path.resolve(__dirname, "../..");
  const result = await build({
    stdin: {
      contents: `import React from 'react';import {createRoot} from 'react-dom/client';import {WorkChatLayout} from './src/domains/internal-chat/ui/WorkChatLayout';import {InternalChatDock} from './src/domains/internal-chat/ui/InternalChatDock';import {ADMIN_DARK_COLORS} from './src/domains/shared/ui/admin-design-contract/admin-ui.foundation';import {sharedChatStore} from './src/domains/internal-chat/ui/chat-store';for(const [k,v] of Object.entries(ADMIN_DARK_COLORS))document.documentElement.style.setProperty('--admin-color-'+k,v);window.chatStore=sharedChatStore('long');createRoot(document.getElementById('app')).render(<><WorkChatLayout userId="long"><h1>Công việc hôm nay</h1></WorkChatLayout><InternalChatDock userId="long" live assistant={active=><section hidden={!active}>Ben hiện có · Giữ các thao tác duyệt nghiệp vụ</section>}/></>);`,
      resolveDir: root,
      loader: "tsx",
    },
    bundle: true,
    write: false,
    format: "iife",
    jsx: "automatic",
    plugins: [
      {
        name: "next-ports",
        setup(b) {
          b.onResolve({ filter: /^next\/(navigation|image)$/ }, (a) => ({
            path: a.path,
            namespace: "ports",
          }));
          b.onLoad({ filter: /.*/, namespace: "ports" }, (a) => ({
            loader: "tsx",
            resolveDir: root,
            contents: a.path.endsWith("navigation")
              ? `const p=new URLSearchParams(location.search);export const useSearchParams=()=>p;`
              : `import React from 'react';export default function Image({unoptimized,...props}){return <img {...props}/>}`,
          }));
        },
      },
    ],
  });
  const js = result.outputFiles.find((f) => f.path.endsWith(".js")).text;
  let sequence = 0,
    failOnce = false,
    readCalls = 0;
  const rows = { "room-common": [], "room-direct": [] },
    sent = [];
  const people = [
    { id: "long", name: "Long", avatarUrl: null, active: true },
    { id: "vi", name: "Vi", avatarUrl: null, active: true },
  ];
  const bootstrap = () => ({
    userId: "long",
    people,
    conversations: ["room-common", "room-direct"].map((id) => ({
      id,
      kind: id === "room-common" ? "COMMON" : "DIRECT",
      name: id === "room-common" ? "Chung" : "Vi",
      other: id === "room-common" ? null : people[1],
      latestSequence: String(sequence),
      lastReadSequence: "0",
      muted: false,
      unreadCount: 0,
      lastMessage: null,
    })),
  });
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://fixture");
    res.setHeader("Content-Type", "application/json");
    if (url.pathname === "/app.js") {
      res.setHeader("Content-Type", "text/javascript");
      return res.end(js);
    }
    if (!url.pathname.startsWith("/api/")) {
      res.setHeader("Content-Type", "text/html");
      return res.end(
        '<!doctype html><html data-admin-appearance="dark"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;background:#141c26;color:#f1f5f9;font:13px Arial;padding:25px}*{box-sizing:border-box}button{font:inherit}</style><div id="app"></div><script src="/app.js"></script>',
      );
    }
    if (req.method === "POST") {
      let raw = "";
      for await (const b of req) raw += b;
      const body = JSON.parse(raw);
      if (body.action === "send") {
        sent.push(body.input);
        let m = rows[body.input.conversationId].find(
          (m) => m.requestId === body.input.requestId,
        );
        if (!m) {
          m = {
            ...body.input,
            id: "m" + ++sequence,
            sequence: String(sequence),
            sender: people[0],
            createdAt: new Date().toISOString(),
            mentionedUserIds: body.input.mentions,
            references: [],
            replyTo: null,
            attachments: [],
          };
          rows[body.input.conversationId].push(m);
        }
        if (failOnce) {
          failOnce = false;
          res.statusCode = 503;
          return res.end(JSON.stringify({ error: "Mất phản hồi sau khi lưu" }));
        }
        return res.end(JSON.stringify({ id: m.id, sequence: m.sequence }));
      }
      if (body.action === "read") {
        readCalls++;
        return res.end(JSON.stringify({ sequence: "1" }));
      }
      if (body.action === "direct")
        return res.end(JSON.stringify({ id: "room-direct" }));
      return res.end("{}");
    }
    const id = url.searchParams.get("conversationId");
    if (id) {
      if (url.searchParams.has("receipts"))
        return res.end(
          JSON.stringify([{ person: people[1], seen: false, readAt: null }]),
        );
      const after = BigInt(url.searchParams.get("after") || "0");
      return res.end(
        JSON.stringify({
          items: rows[id].filter((m) => BigInt(m.sequence) > after),
          hasOlder: false,
          hasNewer: false,
          readStates: [],
          recipientIds: ["long", "vi"],
        }),
      );
    }
    if (url.searchParams.has("notifications")) return res.end("[]");
    res.end(JSON.stringify(bootstrap()));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (require("node:fs").existsSync("/usr/bin/chromium")
        ? "/usr/bin/chromium"
        : chromium.executablePath()),
    headless: true,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 950 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("http://127.0.0.1:" + server.address().port);
    const work = page.getByRole("region", { name: "Chat nội bộ" }).first();
    await work
      .getByRole("textbox", { name: "Nội dung tin nhắn" })
      .fill("Nháp đồng bộ");
    await page.getByRole("button", { name: "Mở Ben", exact: true }).click();
    const dock = page.getByRole("complementary", { name: "Hộp hội thoại Ben" });
    await dock.getByRole("textbox", { name: "Nội dung tin nhắn" }).waitFor();
    assert.equal(await dock.getByRole("textbox").inputValue(), "Nháp đồng bộ");
    await dock.getByRole("textbox").fill("Gửi từ Ben");
    await dock
      .getByRole("button", { name: "Gửi tin nhắn", exact: true })
      .click();
    await work
      .getByText("Gửi từ Ben", { exact: true })
      .waitFor({ state: "attached" });
    assert.equal(rows["room-common"].length, 1);
    await dock.getByRole("button", { name: "Riêng", exact: true }).click();
    await dock
      .getByRole("button", { name: "Nhắn riêng với Vi", exact: true })
      .click();
    await dock.getByRole("textbox").fill("Nháp riêng");
    await dock.getByRole("button", { name: "Chung", exact: true }).click();
    assert.equal(await dock.getByRole("textbox").inputValue(), "");
    await dock.getByRole("textbox").fill("Thử gửi lại");
    failOnce = true;
    await dock
      .getByRole("button", { name: "Gửi tin nhắn", exact: true })
      .click();
    await dock
      .getByRole("button", { name: "Thử gửi lại", exact: true })
      .click();
    await dock.getByRole("textbox").fill("");
    assert.equal(rows["room-common"].length, 2);
    assert.equal(sent.at(-1).requestId, sent.at(-2).requestId);
    assert.equal(await dock.locator("article").count(), 2);
    await dock
      .getByRole("button", { name: "Xem ai đã đọc tin nhắn của Long" })
      .first()
      .click();
    await page
      .getByRole("dialog", { name: "Ai đã xem tin nhắn?" })
      .getByText("Chưa xem", { exact: true })
      .waitFor();
    await page
      .getByRole("button", { name: "Đóng cửa sổ", exact: true })
      .click();
    await dock.getByRole("button", { name: "Ben", exact: true }).click();
    await dock
      .getByText("Ben hiện có · Giữ các thao tác duyệt nghiệp vụ")
      .waitFor();
    await dock.getByRole("button", { name: "Chung", exact: true }).click();
    await page.screenshot({
      path: path.join(root, ".generated/chat-desktop.png"),
    });
    for (const width of [320, 390, 760, 1024, 1540]) {
      await page.setViewportSize({ width, height: 850 });
      await page.waitForTimeout(100);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        `overflow ${width}`,
      );
      if (width === 390)
        await page.screenshot({
          path: path.join(root, ".generated/chat-mobile.png"),
        });
    }
    await page.evaluate(() => {
      document.documentElement.dataset.adminAppearance = "simple";
      document.documentElement.removeAttribute("style");
    });
    await page.screenshot({
      path: path.join(root, ".generated/chat-simple.png"),
    });
    assert.deepEqual(errors, []);
    console.log(
      "PASS shared Work/Ben chat, drafts, DMs, idempotent retry, receipts, Ben slot, 5 widths, Simple/Midnight; read requests:",
      readCalls,
    );
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
