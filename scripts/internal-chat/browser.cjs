/* eslint-disable @typescript-eslint/no-require-imports -- Standalone browser acceptance runner. */
const { build } = require("../lib/admin-fixture-esbuild.cjs");
const { chromium } = require(
  process.env.PLAYWRIGHT_MODULE_PATH || "playwright",
);
const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");
const inputModule = { exports: {} };
new Function("require", "exports", "module", require("esbuild").buildSync({
  entryPoints:[path.resolve(__dirname,"../../src/domains/internal-chat/shared/chat-input.ts")],
  bundle:true,platform:"node",format:"cjs",packages:"external",write:false,
}).outputFiles[0].text)(require,inputModule.exports,inputModule);

(async () => {
  const root = path.resolve(__dirname, "../..");
  const result = await build({
    stdin: {
      contents: `import React from 'react';import {createRoot} from 'react-dom/client';import BenPwaRuntime from './src/domains/ai-assistant/BenPwaRuntime';import workStyles from './src/domains/personal-work/ui/PersonalWorkList.module.css';import {InternalChatAssistantContext} from './src/domains/internal-chat/ui/InternalChatAssistantContext';import {WorkChatLayout} from './src/domains/internal-chat/ui/WorkChatLayout';import {InternalChatDock} from './src/domains/internal-chat/ui/InternalChatDock';import {ADMIN_DARK_COLORS} from './src/domains/shared/ui/admin-design-contract/admin-ui.foundation';import {sharedChatStore} from './src/domains/internal-chat/ui/chat-store';for(const [k,v] of Object.entries(ADMIN_DARK_COLORS))document.documentElement.style.setProperty('--admin-color-'+k,v);window.chatStore=sharedChatStore('long');createRoot(document.getElementById('app')).render(<><InternalChatAssistantContext.Provider value={active=><section hidden={!active}>Ben trong khu vực chat công việc</section>}><WorkChatLayout userId="long" canViewWork={!location.search.includes("chatOnly=1")}><h1>Công việc hôm nay</h1>{location.search.includes("shell=1")&&<div className={workStyles.workspaceWorkBody}><section className={workStyles.pane}><div role="list" aria-label="Danh sách kiểm tra cuộn" className={workStyles.listViewport}>{Array.from({length:60},(_,i)=><div key={i} style={{height:50}}>Công việc {i+1}</div>)}</div></section></div>}</WorkChatLayout>{location.search.includes("shell=1")&&<BenPwaRuntime/>}</InternalChatAssistantContext.Provider><InternalChatDock userId="long" live assistant={active=><section hidden={!active}>Ben hiện có · Giữ các thao tác duyệt nghiệp vụ</section>}/></>);`,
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
  const businessFixture=process.env.CHAT_PREVIEW_PORT?await require("../lib/mobile-business-fixture.cjs").buildMobileBusinessFixture():null;
  let js = result.outputFiles.find((f) => f.path.endsWith(".js")).text;
  let previewCss = "";
  if (process.env.CHAT_PREVIEW_PORT) {
    const fixture =
      await require("../smoke-work-responsive-ui.cjs").buildFixture({
        sharedChat: true,
      });
    js = fixture.js;
    const fs = require("node:fs");
    previewCss =
      (
        await require("postcss")([
          require("tailwindcss")({
            ...require("../../tailwind.config.js"),
            content: [path.join(root, "src/**/*.{ts,tsx}")],
          }),
        ]).process(
          fs.readFileSync(path.join(root, "src/app/globals.css"), "utf8"),
          { from: path.join(root, "src/app/globals.css") },
        )
      ).css +
      fixture.css +
      fs.readFileSync(
        path.join(
          root,
          "src/domains/shared/ui/admin-design-contract/AdminAppearance.css",
        ),
        "utf8",
      );
    const m = { exports: {} };
    new Function(
      "exports",
      require("typescript").transpileModule(
        fs.readFileSync(
          path.join(
            root,
            "src/domains/shared/ui/admin-design-contract/admin-ui.foundation.ts",
          ),
          "utf8",
        ),
        {
          compilerOptions: {
            module: require("typescript").ModuleKind.CommonJS,
          },
        },
      ).outputText,
    )(m.exports);
    previewCss += `html[data-admin-appearance="simple"]{${Object.entries(m.exports.ADMIN_UI_FOUNDATION.colors).map(([k,v]) => `--admin-color-${k}:${v.match(/,\s*([^,)]+)\)$/)?.[1] || v}!important;`).join("")}}`;
    previewCss += `html[data-admin-appearance="dark"]{${Object.entries(
      m.exports.ADMIN_DARK_COLORS,
    )
      .map(([k, v]) => `--admin-color-${k}:${v};`)
      .join("")}}`;
  }
  let sequence = 0,
    failOnce = false,
    readCalls = 0;
  const rows = { "room-common": [], "room-direct": [] },
    sent = [];
  const people = [
    { id: "long", name: "Long", position:"Quản trị", avatarUrl: "avatars/long.png", active: true },
    { id: "vi", name: "Vi", position:"Media", avatarUrl: "avatars/missing.png", active: true },
  ];
  if (process.env.CHAT_PREVIEW_PORT) {
    rows["room-common"].push(
      ...[
        "Mình đã cập nhật thông tin đồng hồ trong công việc.",
        "Mình kiểm tra rồi, trao đổi tiếp ở đây nhé.",
      ].map((body, i) => ({
        id: "preview-" + i,
        sequence: String(++sequence),
        requestId: "preview-" + i,
        conversationId: "room-common",
        body,
        sender: people[i],
        createdAt: new Date(Date.now() - (2 - i) * 60000).toISOString(),
        mentionedUserIds: [],
        references: [],
        attachments: [],
        replyTo: null,
      })),
    );
  }
  if(process.env.CHAT_PREVIEW_PORT) people.push({id:"an",name:"An",avatarUrl:null,active:true},{id:"dat",name:"Đạt",avatarUrl:null,active:true});
  if(process.env.CHAT_PREVIEW_PORT)people.push({id:"minh",name:"Minh",avatarUrl:null,active:true});
  if(process.env.CHAT_PREVIEW_PORT)rows["room-common"][0].references=[
    {type:"WATCH",id:"watch-seiko",title:"Seiko Alba Tank",href:"/admin/watches/watch-seiko",available:true},
    {type:"ORDER",id:"order-seiko",title:"Đơn hàng Seiko",href:"/admin/orders/order-seiko",available:true},
    {type:"WORK",id:"work-seiko",title:"Kiểm tra Seiko",href:"/admin/personal-work?item=work-seiko",available:true},
    {type:"SERVICE",id:"service-seiko",title:"Vệ sinh Seiko",href:"/admin/services/service-seiko",available:true},
  ];
  const privatePeople=new Map([["room-direct","vi"],["room-vault","long"]]);
  rows["room-vault"]=[];
  if(process.env.CHAT_PREVIEW_PORT)rows["room-direct"].push({id:"private-preview",sequence:"1",conversationId:"room-direct",sender:people[1],requestId:"private-preview",body:"Mình đã nhận ảnh đồng hồ, sẽ kiểm tra trong hôm nay.",createdAt:new Date(Date.now()-20*60000).toISOString(),mentionedUserIds:[],references:[],attachments:[],replyTo:null});
  let benScenario="shared";
  let groupName="Vintic", groupMembers=people.filter(p=>p.id!=="minh").map(p=>p.id),groupVersion=0;
  const groupPolicies=Object.fromEntries(groupMembers.map(id=>[id,"FULL"]));
  const createdGroups=[];
  const bootstrap = () => ({
    canCreateGroup:true,isChatAdmin:true,
    managedGroups:[{id:"room-common",name:groupName,memberIds:groupMembers,members:groupMembers.map(userId=>({userId,historyPolicy:groupPolicies[userId]||"FROM_JOIN",joinedAt:"2026-12-18T00:00:00.000Z",source:"INITIAL"})),canGrantHistory:true,version:groupVersion},...createdGroups],
    managedGroup: {canGrantHistory:true,id:"room-common",name:groupName,memberIds:groupMembers,members:groupMembers.map(userId=>({userId,historyPolicy:groupPolicies[userId]||"FROM_JOIN",joinedAt:"2026-12-18T00:00:00.000Z",source:"INITIAL"})),version:groupVersion},
    userId: "long",
    people,
    conversations: ["room-common", ...privatePeople.keys(),...createdGroups.map(g=>g.id)].map((id) => ({
      id,
      isVault:id==="room-vault",
      kind: id === "room-common"||createdGroups.some(g=>g.id===id) ? "COMMON" : "DIRECT",
      memberIds: id === "room-common" ? groupMembers : createdGroups.find(g=>g.id===id)?.memberIds,
      accessRevision: id === "room-common" ? "membership:"+groupVersion : "direct",
      historyPolicy:"FULL",
      name: id === "room-vault" ? "Kho ri\u00eang" : id === "room-common" ? groupName : createdGroups.find(g=>g.id===id)?.name||people.find(p=>p.id===privatePeople.get(id))?.name||"Thành viên",
      other: id === "room-common" ? null : people.find(p=>p.id===privatePeople.get(id)),
      latestSequence: String(sequence),
      lastReadSequence: "0",
      muted: false,
      unreadCount: 0,
      lastMessage: rows[id].length ? {body:rows[id].at(-1).body,senderName:rows[id].at(-1).sender?.name||"Thành viên",createdAt:rows[id].at(-1).createdAt}:null,
    })),
  });
  const vaultFiles=new Map();
  const mediaFiles=new Map(),mediaBytes=new Map();let failedUpload=false;
  let rawAvatarRequests=0;
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://fixture");
    res.setHeader("Content-Type", "application/json");
    if(url.pathname==="/ben/avatar.jpg"){res.setHeader("Content-Type","image/jpeg");return res.end(require("node:fs").readFileSync(path.join(root,"public/ben/avatar.jpg")));}
    if(url.pathname==="/fixture-watch.jpg"){res.setHeader("content-type","image/jpeg");return res.end(require("node:fs").readFileSync(process.env.CHAT_PREVIEW_IMAGE_PATH||path.join(root,"public/temp_watch.jpg")));}
    if(url.pathname.startsWith("/avatars/")){rawAvatarRequests++;res.statusCode=404;return res.end();}
    if(url.pathname==="/api/media/sign"){
      if(url.searchParams.get("key")!=="avatars/long.png"){res.statusCode=404;return res.end();}
      res.setHeader("Content-Type","image/svg+xml");return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" rx="16" fill="#2563eb"/><circle cx="16" cy="16" r="8" fill="#fff"/></svg>');
    }
    if(url.pathname==="/business.js"&&businessFixture){res.setHeader("Content-Type","text/javascript");return res.end(businessFixture.js);}
    if (url.pathname === "/app.js") {
      res.setHeader("Content-Type", "text/javascript");
      return res.end(js);
    }
    if(process.env.CHAT_PREVIEW_PORT && url.pathname === "/mobile") {
      // Remote phone viewers block nested frames. Render the responsive fixture directly.
      res.writeHead(302,{Location:"/?full=1&appearance=simple&phone=1"});
      return res.end();
    }
    if (process.env.CHAT_PREVIEW_PORT && !url.pathname.startsWith("/api/")) {
      if(url.searchParams.has("ben"))benScenario=url.searchParams.get("ben");
      res.setHeader("Content-Type", "text/html;charset=utf-8");
      return res.end(
        `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${previewCss}${businessFixture?.css||""} body{margin:0}*{box-sizing:border-box}${(url.searchParams.has("phone")||url.pathname.startsWith("/admin/"))?"body > nav,body > div:not(#root){display:none!important}":""}</style><nav style="padding:8px 24px;font:12px Arial;display:flex;gap:16px;background:var(--admin-color-softSurface)">Preview · dữ liệu mẫu · Ben mô phỏng <button onclick="document.documentElement.dataset.adminAppearance='dark'">Midnight</button><button onclick="document.documentElement.dataset.adminAppearance='simple'">Light</button></nav><div style="padding:6px 24px;font:12px Arial;color:var(--admin-color-muted)">Thử @Ben trong nhóm hoặc chat riêng · <a href="?full=1&ben=shared">Cùng quyền</a> · <a href="?full=1&ben=private">Có người thiếu quyền xem</a> · <a href="?full=1&ben=denied">Người gọi thiếu quyền</a></div><div id="root"></div><script>document.documentElement.dataset.adminAppearance=(new URLSearchParams(location.search).get("appearance")==="simple"||location.pathname.startsWith("/admin/"))?"simple":"dark";</script><script src="${["/admin/ben/watches","/admin/ben/media","/admin/services/technician"].includes(url.pathname)?"/business.js":"/app.js"}"></script>`,
      );
    }
    if (url.searchParams.has("shell")) {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.end('<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;font:13px Arial}#shell{height:100dvh;display:flex;flex-direction:column;overflow:hidden}#topbar{height:64px;flex:none}main{min-height:0;flex:1;overflow:hidden}#app{padding:16px} @media(max-width:760px){#topbar{display:none}#app{padding:0}}</style><div id="shell"><header id="topbar">Admin</header><main><div id="app"></div></main></div><script src="/app.js"></script>');
    }
    if (!url.pathname.startsWith("/api/")) {
      res.setHeader("Content-Type", "text/html");
      return res.end(
        '<!doctype html><html data-admin-appearance="dark"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;background:#141c26;color:#f1f5f9;font:13px Arial;padding:25px}*{box-sizing:border-box}button{font:inherit}</style><div id="app"></div><script src="/app.js"></script>',
      );
    }
    if(url.pathname==="/api/admin/internal-chat/vault"){
      if(req.method==="POST"){
        const chunks=[];for await(const chunk of req)chunks.push(chunk);
        const form=await new Response(Buffer.concat(chunks),{headers:{"content-type":req.headers["content-type"]}}).formData(),file=form.get("file"),id=form.get("uploadId");
        const result={id,name:file.name,mimeType:file.type,size:file.size,ready:true,createdAt:new Date().toISOString(),url:"/fixture-watch.jpg"};vaultFiles.set(id,result);return res.end(JSON.stringify(result));
      }
      return res.end(JSON.stringify({quotaBytes:256*1048576,usedBytes:[...vaultFiles.values()].reduce((sum,file)=>sum+file.size,0),total:vaultFiles.size,items:[...vaultFiles.values()],nextCursor:null}));
    }
    if(url.pathname.includes("/internal-chat/files")) {
      if(req.method==="POST") {
        const chunks=[];for await(const chunk of req)chunks.push(chunk);
        const form=await new Response(Buffer.concat(chunks),{headers:{"content-type":req.headers["content-type"]}}).formData();
        const file=form.get("file"),id=form.get("uploadId");
        if(file.name==="phone.png")await new Promise(resolve=>setTimeout(resolve,200));
        if(file.name.includes("retry")&&!failedUpload){failedUpload=true;res.statusCode=503;return res.end(JSON.stringify({error:"Mạng tạm ngắt. Thử tải lại."}));}
        const attachment={id,name:file.name,mimeType:file.type,size:file.size,url:"/api/admin/internal-chat/files/"+id};mediaFiles.set(id,attachment);mediaBytes.set(id,Buffer.from(await file.arrayBuffer()));
        return res.end(JSON.stringify(attachment));
      }
      const id=url.pathname.split("/").at(-1);
      if(req.method==="DELETE"){mediaFiles.delete(id);mediaBytes.delete(id);return res.end(JSON.stringify({ok:true}));}
      const file=mediaFiles.get(id);if(!file){res.statusCode=404;return res.end();}res.setHeader("Content-Type",file.mimeType);return res.end(mediaBytes.get(id));
    }
    if (req.method === "POST") {
      let raw = "";
      for await (const b of req) raw += b;
      const body = JSON.parse(raw);
      if(body.action === "createGroup") { const group={id:"group-"+body.input.requestId,name:body.input.name,memberIds:["long",...body.input.memberIds],canGrantHistory:true,version:0};createdGroups.push(group);rows[group.id]=[];return res.end(JSON.stringify({id:group.id})); }
      if(body.action === "group") { groupName=body.input.name;groupMembers=body.input.memberIds;Object.assign(groupPolicies,body.input.historyByUser||{});groupVersion++;return res.end(JSON.stringify({id:"room-common"})); }
      if (body.action === "send") {
        inputModule.exports.sendChatInput.parse(body.input);
        sent.push(body.input);
        let m = rows[body.input.conversationId].find(
          (m) => m.requestId === body.input.requestId,
        );
        if (!m) {
          const source = rows[body.input.conversationId].find(message => message.id === body.input.replyToId);
          m = {
            ...body.input,
            id: "m" + ++sequence,
            sequence: String(sequence),
            sender: people[0],
            createdAt: new Date().toISOString(),
            mentionedUserIds: body.input.mentions,
            references: [],
            replyTo: source ? {id:source.id,body:source.body.slice(0,300),senderName:source.sender?.name || "Thành viên"} : null,
            attachments: body.input.attachmentIds.map(id=>mediaFiles.get(id)),
          };
          rows[body.input.conversationId].push(m);
          if(/(^|\s)@Ben(?=$|[\s,:])/i.test(m.body)) {
            const privateResult=benScenario==="private";
            rows[body.input.conversationId].push({id:"ben-m"+ ++sequence,sequence:String(sequence),conversationId:body.input.conversationId,requestId:"ben:"+m.requestId,sender:null,createdAt:new Date().toISOString(),body:privateResult?"Kết quả này cần quyền xem riêng. Người đã gọi Ben có thể mở kết quả để xem hoặc duyệt đề xuất.":benScenario==="denied"?"Người gọi chưa có quyền thực hiện thao tác này. Chưa thay đổi dữ liệu.":"Mình có thể giúp bạn rà soát. Bạn muốn kiểm tra đồng hồ hay công việc nào?",mentionedUserIds:[],references:[],attachments:[],replyTo:{id:m.id,body:m.body,senderName:"Long"},ben:{sourceMessageId:m.id,status:"COMPLETED",privateResult,privateConversationId:"11111111-1111-4111-8111-111111111111"}});
          }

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
    const references = [
      { type: "WORK", id: "work-seiko", title: "Kiểm tra Seiko trước khi giao", code: "CV-85", href: "/admin/personal-work?item=work-seiko", available: true },
      { type: "WATCH", id: "watch-seiko", title: "Seiko Alba Tank", code: "SEI-001", href: "/admin/watches/watch-seiko", available: true },
      { type: "ORDER", id: "order-seiko", title: "Nguyễn An · Seiko", code: "DH-20261218-001", href: "/admin/orders/order-seiko", available: true },
      { type: "SERVICE", id: "service-seiko", title: "Vệ sinh Seiko Alba Tank", code: "SR-20261218-001", href: "/admin/services/service-seiko", available: true },
    ];
    if(url.searchParams.has("referenceDetail")){
      const reference=references.find(r=>r.type===url.searchParams.get("referenceDetail")&&r.id===url.searchParams.get("referenceId"));
      if(!reference){res.statusCode=404;return res.end(JSON.stringify({error:"Nghiệp vụ không khả dụng."}));}
      const watch=reference.type==="WATCH";
      if(reference.type==="ORDER")return res.end(JSON.stringify({reference:{...reference,title:"Đơn hàng Nguyễn An"},code:reference.code,status:"Đang xử lý",amount:{label:"Tiền hàng",value:"4.800.000 ₫"},facts:[{label:"Khách hàng",value:"Nguyễn An"},{label:"Thanh toán",value:"Chưa thanh toán"},{label:"Ngày tạo",value:"20/12/2026 · 08:30"}],items:[{title:"Seiko type 2 mặt xanh",detail:"1 × 4.800.000 ₫",imageUrl:"/fixture-watch.jpg"}]}));
      if(reference.type==="WORK")return res.end(JSON.stringify({reference,code:reference.code,status:"Đang làm",facts:[{label:"Người xử lý",value:"Đạt"},{label:"Tiến độ",value:"33%"},{label:"Hạn hoàn thành",value:"20/12/2026 · 17:00"}],images:[{url:"/fixture-watch.jpg",label:"Ảnh kiểm tra đồng hồ"}],items:[{title:"Kiểm tra tình trạng máy",done:true},{title:"Chụp ảnh kiểm tra trước khi giao",done:false},{title:"Xác nhận và bàn giao",done:false}]}));
      return res.end(JSON.stringify({reference:watch?{...reference,title:"Seiko type 2 mặt xanh"}:reference,code:reference.code,status:"Đang làm kỹ thuật",amount:watch?{label:"Giá bán",value:"4.800.000 ₫"}:undefined,imageUrl:watch?"/fixture-watch.jpg":undefined,images:watch?[{url:"/fixture-watch.jpg",label:"Đồng hồ mẫu"}]:undefined,facts:[{label:"Thương hiệu",value:"Seiko"},{label:"Người xử lý",value:"Đạt"}],sections:watch?[{title:"Thông số đồng hồ",facts:[{label:"Bộ máy",value:"Quartz"},{label:"Reference",value:"7430"},{label:"Kích thước",value:"28 mm"},{label:"Mặt số",value:"Xanh"}]},{title:"Tình trạng vận hành",facts:[{label:"Kỹ thuật",value:"Đang làm kỹ thuật"},{label:"Kho",value:"Còn hàng"}]}]:[],items:watch?[]:[{title:"Thông tin mẫu dành riêng cho điện thoại",detail:"Giữ cuộc trò chuyện ở phía sau",imageUrl:reference.type==="ORDER"?"/fixture-watch.jpg":undefined}]}));
    }
    if (url.searchParams.has("referenceSearch")) {
      const q = url.searchParams.get("referenceSearch").toLowerCase();
      return res.end(JSON.stringify(references.filter(r => (!url.searchParams.has("referenceKind") || r.type === url.searchParams.get("referenceKind")) && (r.title + " " + r.code).toLowerCase().includes(q))));
    }
    if (url.searchParams.has("referenceType")) return res.end(JSON.stringify(references.find(r => r.type === url.searchParams.get("referenceType") && r.id === url.searchParams.get("referenceId")) || { available: false }));
    if(url.searchParams.has("storage"))return res.end(JSON.stringify({files:42,bytes:20480000,pendingFiles:3,pendingBytes:3400000,expiredDrafts:1,queuedDeletions:0,policy:{draftRetentionDays:7,unfinishedUploadHours:24,pendingBytesPerUser:67108864,messageWindow:150}}));
    if(url.searchParams.has("groupAudit"))return res.end(JSON.stringify([{id:"event-1",action:"ADDED",actorName:"Long",subjectName:"Vi",createdAt:new Date().toISOString(),details:{historyPolicy:"FROM_JOIN"}},{id:"event-0",action:"INITIALIZED",actorName:"Hệ thống",subjectName:null,createdAt:new Date().toISOString(),details:{}}]));
    if(url.searchParams.has("history")){const room=rows[url.searchParams.get("conversationId")]||[];const kind=url.searchParams.get("history"),q=(url.searchParams.get("q")||"").toLowerCase();return res.end(JSON.stringify({items:kind==="search"?room.filter(m=>m.body.toLowerCase().includes(q)).map(m=>({id:m.id,messageId:m.id,title:m.body,subtitle:m.sender?.name||"Thành viên",createdAt:m.createdAt})):[],nextCursor:null}));}
    const id = url.searchParams.get("conversationId");
    if (id) {
      if (url.searchParams.has("receiptMessage")) return res.end(JSON.stringify(Object.fromEntries(url.searchParams.getAll("receiptMessage").map(messageId=>[messageId,[{person:people[1],seen:false,readAt:null}]]))));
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
  await new Promise((r) =>
    server.listen(Number(process.env.CHAT_PREVIEW_PORT || 0), "127.0.0.1", r),
  );
  if (process.env.CHAT_PREVIEW_PORT) {
    console.log("http://127.0.0.1:" + server.address().port);
    return;
  }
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
    const layout = page.locator("[data-chat-workspace]");
    const navigation = page.getByRole("complementary", {
      name: "Menu hội thoại",
    });
    await navigation
      .getByRole("button", { name: "Vintic", exact: true })
      .waitFor();
    const positions = await layout
      .locator(":scope > div:not([role=separator])")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getBoundingClientRect().x),
      );
    assert(positions[0] < positions[1], "chat precedes work");
    const widths = await layout
      .locator(":scope > div:not([role=separator])")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getBoundingClientRect().width),
      );
    assert(widths[0] > widths[1], "chat owns the larger pane");
    assert.equal(await navigation.getByRole("button", { name: "Ben", exact: true }).count(),0,"Ben is activated through mentions, not a person in the roster");
    assert.equal(await navigation.getByRole("textbox").count(),0,"no people search in the conversation roster");
    await page.evaluate(()=>window.chatStore.select("ben-review"));
    await page.getByRole("region", { name: "Chat nội bộ" }).first().getByRole("textbox", { name: "Nội dung tin nhắn" }).waitFor();
    assert.equal(await page.evaluate(()=>window.chatStore.getSnapshot().selected), "room-vault", "legacy review entry opens the current private vault");
    assert.equal(await page.getByText("Ben trong khu vực chat công việc").count(), 0, "retired Ben workspace is never mounted");
    assert.equal(
      await page
        .getByRole("complementary", { name: "Hộp hội thoại Ben" })
        .isVisible(),
      false,
      "workspace Ben does not open a second dock",
    );
    await navigation
      .getByRole("button", { name: "Vintic", exact: true })
      .click();
    const work = page.getByRole("region", { name: "Chat nội bộ" }).first();
    const mentionComposer=work.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true});
    await mentionComposer.fill("@Vi xem giúp nhé");
    assert.deepEqual(await page.evaluate(()=>window.chatStore.draft("room-common").mentions),["vi"],"typed exact name resolves to the participant");
    assert.equal(await work.getByRole("button",{name:"Đóng gợi ý",exact:true}).count(),0,"completed typed mention closes suggestions");
    await mentionComposer.fill("Nhờ @V");
    await work.locator('[class*=pickerRow]').filter({hasText:/Vi$/}).click();
    assert.equal(await mentionComposer.inputValue(),"Nhờ @Vi ","selected person replaces the partial query");
    assert.equal(await work.getByRole("button",{name:"Đóng gợi ý",exact:true}).count(),0,"selection closes suggestions");
    assert.deepEqual(await page.evaluate(()=>window.chatStore.draft("room-common").mentions),["vi"]);
    await mentionComposer.fill("Không nhắc ai");
    assert.deepEqual(await page.evaluate(()=>window.chatStore.draft("room-common").mentions),[],"deleting mention clears its recipient");

    await work
      .getByRole("textbox", { name: "Nội dung tin nhắn" })
      .fill("Nháp đồng bộ");
    await work.getByRole("button",{name:"Ẩn công việc",exact:true}).click();
    assert.equal(await page.getByRole("heading",{name:"Công việc hôm nay",exact:true}).isVisible(),false);
    await work.getByRole("button",{name:"Hiển thị công việc",exact:true}).click();
    assert.equal(await page.getByRole("heading",{name:"Công việc hôm nay",exact:true}).isVisible(),true);
    await page.getByRole("button", { name: "Mở Ben", exact: true }).click();
    const dock = page.getByRole("complementary", { name: "Hộp hội thoại Ben" });
    await dock.getByRole("textbox", { name: "Nội dung tin nhắn" }).waitFor();
    assert.equal(await dock.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true}).inputValue(), "Nháp đồng bộ");
    await dock.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true}).fill("Gửi từ Ben");
    await dock
      .getByRole("button", { name: "Gửi tin nhắn", exact: true })
      .click();
    await work.locator("article")
      .getByText("Gửi từ Ben", { exact: true })
      .waitFor({ state: "attached" });
    assert.equal(rows["room-common"].length, 1);
    assert.equal(await work.locator("article[data-own=true]").count(),1,"own messages have right-side ownership");
    assert.equal(await work.locator("article[data-own=true]").evaluate(el=>getComputedStyle(el).flexDirection),"row-reverse");
    assert.equal(await work.locator("article[data-own=true] b").count(),0,"sender name is not repeated above own message");
    assert.equal(await work.locator('article[data-own=true] [role="img"]').count(),0,"outgoing messages do not reserve a viewer avatar column");
    const missingAvatar=dock.getByRole("button",{name:"Nhắn riêng với Vi",exact:true}).getByRole("img",{name:"Vi",exact:true});
    await missingAvatar.getByText("V",{exact:true}).waitFor();
    assert.equal(await missingAvatar.locator("img").count(),0,"an unavailable image retains the initials fallback");
    assert.equal(rawAvatarRequests,0,"chat never requests a storage key as a relative page URL");
    await dock
      .getByRole("button", { name: "Nhắn riêng với Vi", exact: true })
      .click();
    await dock.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true}).fill("Nháp riêng");
    await dock.getByRole("button", { name: "Vintic", exact: true }).click();
    assert.equal(await dock.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true}).inputValue(), "");
    await dock.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true}).fill("Thử gửi lại");
    failOnce = true;
    await dock
      .getByRole("button", { name: "Gửi tin nhắn", exact: true })
      .click();
    await dock
      .getByRole("button", { name: "Thử gửi lại", exact: true })
      .click();
    await dock.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true}).fill("");
    assert.equal(rows["room-common"].length, 2);
    assert.equal(sent.at(-1).requestId, sent.at(-2).requestId);
    assert.equal(await dock.locator("article").count(), 2);
    await dock.locator("article").first().hover();
    assert.equal(await dock.locator("article time").count(),1,"nearby messages by one sender share a timestamp");
    assert.equal(await dock.locator("article > [role=group] time").count(),1,"a burst ends with one timestamp inside its final bubble");
    assert.equal(await dock.locator("article").first().locator("time").count(),0,"earlier bubbles in the same burst do not repeat the time");
    await dock
      .getByRole("group", { name: "Thao tác tin nhắn của Long" })
      .first()
      .press("Enter");
    await page.getByRole("button",{name:"Xem chi tiết",exact:true}).click();
    await page
      .getByRole("dialog", { name: "Ai đã xem tin nhắn?" })
      .getByText("Chưa xem", { exact: true })
      .waitFor();
    await page
      .getByRole("button", { name: "Đóng cửa sổ", exact: true })
      .click();
    await page.evaluate(()=>window.chatStore.select("ben-review"));
    await dock.getByRole("textbox", { name: "Nội dung tin nhắn" }).waitFor();
    assert.equal(await page.evaluate(()=>window.chatStore.getSnapshot().selected), "room-vault", "dock uses the same current vault");
    assert.equal(await dock.getByText("Ben hiện có · Giữ các thao tác duyệt nghiệp vụ").count(), 0, "dock never mounts the retired assistant");
    await dock.getByRole("button", { name: "Vintic", exact: true }).click();
    await page.screenshot({
      path: path.join(root, ".generated/chat-desktop.png"),
    });
    await dock.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true}).fill("Xem giúp @watch");
    const search = dock.getByRole("textbox",{name:"Tìm nghiệp vụ",exact:true});
    await search.waitFor();
    await dock.getByRole("button",{name:"Seiko Alba Tank Đồng hồ · SEI-001",exact:true}).waitFor();
    await search.fill("khong-co-ket-qua");
    await dock.getByText("Không có kết quả phù hợp trong phạm vi bạn được xem.").waitFor();
    await search.fill("Seiko");
    await dock.getByRole("button",{name:"Seiko Alba Tank Đồng hồ · SEI-001",exact:true}).waitFor();
    await search.press("Enter");
    await search.waitFor({state:"hidden"});
    await dock.getByText("Seiko Alba Tank", {exact:true}).waitFor();
    assert.equal(await search.count(),0,"selection attaches inline without a modal");
    assert.equal(await dock.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true}).inputValue(),"Xem giúp ","only the @watch trigger is replaced");
    for(const token of ["order","task"]){
      await dock.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true}).fill("@"+token);
      await search.waitFor();await search.press("Escape");await search.waitFor({state:"hidden"});
      assert.equal(await search.count(),0,"Escape returns to the composer");
    }
    await dock.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true}).fill("");
    await dock.getByRole("button",{name:"Tìm trong hội thoại",exact:true}).click();
    const historyDialog=page.getByRole("dialog",{name:"Tìm & xem lại hội thoại",exact:true});
    await historyDialog.getByRole("textbox",{name:"Tìm trong hội thoại",exact:true}).fill("Gửi từ Ben");
    await historyDialog.getByText("Gửi từ Ben",{exact:true}).waitFor();
    await historyDialog.getByRole("button",{name:"Tệp đã chia sẻ",exact:true}).click();
    await historyDialog.getByText("Chưa có nội dung phù hợp.").waitFor();
    await page.getByRole("button",{name:"Đóng cửa sổ",exact:true}).click();
    await dock.getByRole("button",{name:"Tùy chọn nhóm Vintic",exact:true}).click();
    await page.getByRole("menuitem",{name:"Dung lượng chat",exact:true}).click();
    await page.getByRole("dialog",{name:"Lưu trữ hội thoại",exact:true}).getByText("Giữ nguyên tin nhắn và tệp đã gửi.").waitFor();
    await page.getByRole("button",{name:"Đóng cửa sổ",exact:true}).click();
    await dock.getByRole("button",{name:"Tùy chọn nhóm Vintic",exact:true}).click();
    await page.getByRole("menuitem",{name:"Quản lý nhóm",exact:true}).click();
    const groupEditor=page.getByRole("dialog",{name:"Quản lý nhóm",exact:true});
    await groupEditor.getByRole("button",{name:"Nhật ký thay đổi",exact:true}).click();
    await groupEditor.getByText("Thêm thành viên · Vi",{exact:true}).waitFor();
    await groupEditor.getByRole("button",{name:"Thành viên & quyền",exact:true}).click();
    assert.equal(await groupEditor.getByRole("combobox",{name:"Quyền lịch sử của Vi"}).inputValue(),"FULL");
    await groupEditor.getByRole("textbox",{name:"Tên nhóm"}).fill("Đội Vintic");
    await groupEditor.getByRole("checkbox",{name:"Vi",exact:true}).uncheck();
    assert.equal(await groupEditor.getByRole("checkbox",{name:"Long · Bạn",exact:true}).isEnabled(),false);
    await groupEditor.getByRole("button",{name:"Lưu thay đổi",exact:true}).click();
    await navigation.getByRole("button",{name:"Đội Vintic",exact:true}).waitFor();
    assert.deepEqual(groupMembers,["long"]);
    assert.equal(await navigation.getByRole("button",{name:"Nhắn riêng với Vi",exact:true}).count(),1,"removed group members remain available for private chat");
    await dock.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true}).fill("@Ben xem giúp CV-85");
    await dock.getByRole("button",{name:"Gửi tin nhắn",exact:true}).click();
    await dock.getByRole("article",{name:"Tin nhắn của Ben",exact:true}).waitFor();
    assert.equal(await dock.getByRole("article",{name:"Tin nhắn của Ben",exact:true}).locator("img[alt=Ben]").getAttribute("src"),"/ben/avatar.jpg");
    assert.equal(rows["room-common"].filter(m=>m.ben).length,1,"one mention creates one reply in its source group");
    await dock.getByRole("button",{name:"Nhắn riêng với Vi",exact:true}).click();
    await dock.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true}).fill("@Ben giúp mình kiểm tra");
    await dock.getByRole("button",{name:"Gửi tin nhắn",exact:true}).click();
    await dock.getByRole("article",{name:"Tin nhắn của Ben",exact:true}).waitFor();
    assert.equal(await dock.getByRole("article",{name:"Tin nhắn của Ben",exact:true}).locator("img[alt=Ben]").getAttribute("src"),"/ben/avatar.jpg");
    assert.equal(rows["room-direct"].filter(m=>m.ben).length,1,"direct mention stays in the direct thread");
    assert.equal(rows["room-common"].filter(m=>m.ben).length,1,"direct invocation never broadcasts to the group");
    const original = rows["room-direct"].find(message => message.sender?.id === "long");
    await dock.getByRole("article",{name:"Tin nhắn của Long",exact:true}).first().hover();
    await dock.getByRole("article",{name:"Tin nhắn của Long",exact:true}).first().getByRole("button",{name:"Trả lời tin nhắn",exact:true}).click();
    await dock.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true}).fill("Đã kiểm tra theo tin gốc");
    await dock.getByRole("button",{name:"Gửi tin nhắn",exact:true}).click();
    const response = dock.locator("article").filter({hasText:"Đã kiểm tra theo tin gốc"});
    await response.locator("[data-chat-reply-context]").getByText(original.body,{exact:true}).waitFor();
    assert.equal(sent.at(-1).replyToId,original.id,"reply sends the source id");
    assert.equal(rows["room-direct"].at(-1).replyTo.id,original.id,"saved reply retains its source");
    await page.evaluate(()=>window.chatStore.select("room-common"));
    await dock.getByRole("button",{name:"Nhắn riêng với Vi",exact:true}).click();
    await response.locator("[data-chat-reply-context]").getByText(original.body,{exact:true}).waitFor();
    const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aHz8AAAAASUVORK5CYII=","base64");
    assert.equal(await dock.getByLabel("Chụp ảnh bằng camera",{exact:true}).getAttribute("capture"),"environment");
    await dock.getByLabel("Chọn ảnh hoặc tệp",{exact:true}).setInputFiles([{name:"phone.png",mimeType:"image/png",buffer:png},{name:"retry.png",mimeType:"image/png",buffer:png}]);
    await page.evaluate(()=>window.chatStore.select("room-common"));
    await page.evaluate(()=>window.chatStore.select("room-direct"));
    await dock.getByRole("button",{name:"Bỏ tệp phone.png",exact:true}).waitFor();
    await dock.getByRole("button",{name:"Thử tải lại retry.png",exact:true}).waitFor();
    assert.equal(await dock.getByRole("button",{name:"Gửi tin nhắn",exact:true}).isDisabled(),true,"failed image cannot be silently omitted from Send");
    assert.equal(await work.getByRole("button",{name:"Gửi tin nhắn",exact:true}).isDisabled(),true,"upload blocking is shared between Work and dock");
    await dock.getByRole("button",{name:"Thử tải lại retry.png",exact:true}).click();
    await dock.getByRole("button",{name:"Bỏ tệp retry.png",exact:true}).waitFor();
    assert.equal(await dock.getByLabel("Ảnh và tệp đang chuẩn bị").count(),0);
    assert.equal(await dock.getByRole("img",{name:"phone.png",exact:true}).count(),1,"uploaded images remain visible before send");
    await dock.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true}).evaluate((el,b64)=>{const raw=atob(b64),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0)),data=new DataTransfer();data.items.add(new File([bytes],"pasted.png",{type:"image/png"}));el.dispatchEvent(new ClipboardEvent("paste",{clipboardData:data,bubbles:true,cancelable:true}));},png.toString("base64"));
    await dock.getByRole("button",{name:"Bỏ tệp pasted.png",exact:true}).waitFor();
    await dock.getByRole("button",{name:"Gửi tin nhắn",exact:true}).click();
    await dock.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true}).fill("Ảnh đã gửi");
    assert.equal(sent.at(-1).attachmentIds.length,3,"multi-select and pasted files are sent only after explicit Send");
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
    await page.close();
    const unavailable=await browser.newPage({viewport:{width:390,height:844}});
    let failBootstrap=true,releaseBootstrap;
    const bootstrapGate=new Promise(resolve=>{releaseBootstrap=resolve;});
    await unavailable.route("**/api/admin/internal-chat",async route=>{
      if(failBootstrap){await bootstrapGate;return route.fulfill({status:500,contentType:"application/json",body:JSON.stringify({error:"Chưa tải được danh sách hội thoại."})});}
      return route.continue();
    });
    await unavailable.goto("http://127.0.0.1:"+server.address().port+"/?full=1");
    const unavailableRoster=unavailable.getByRole("complementary",{name:"Menu hội thoại"});
    await unavailableRoster.getByRole("status").getByText("Đang tải hội thoại…",{exact:true}).waitFor();
    releaseBootstrap();
    await unavailableRoster.getByRole("alert").getByText("Chưa tải được danh sách hội thoại.",{exact:true}).waitFor();
    failBootstrap=false;
    await unavailableRoster.getByRole("button",{name:"Thử tải lại hội thoại",exact:true}).click();
    await unavailableRoster.getByRole("button",{name:groupName,exact:true}).waitFor();
    assert.equal(await unavailableRoster.getByRole("alert").count(),0,"successful retry clears the roster error without opening a hidden thread");
    await unavailable.close();
    for (const viewport of [{width:1440,height:900},{width:1024,height:600},{width:390,height:844}]) {
      const shell=await browser.newPage({viewport});
      await shell.goto("http://127.0.0.1:"+server.address().port+"/?shell=1");
      await shell.getByRole("button",{name:groupName,exact:true}).waitFor();
      assert.equal(await shell.getByRole("button",{name:"Cài ứng dụng",exact:true}).count(),0,"installation is not a persistent floating action");
      await shell.evaluate(()=>window.dispatchEvent(new Event("ben-open-install")));
      await shell.getByRole("button",{name:"Cài ứng dụng",exact:true}).waitFor();
      assert.ok(await shell.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1),"install prompt and workspace must not create document scrolling");
      await shell.getByRole("button",{name:"Cài ứng dụng",exact:true}).click();
      await shell.getByRole("button",{name:"Đóng hướng dẫn",exact:true}).waitFor();
      assert.ok(await shell.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1),"expanded install help must not push the shell down");
      await shell.getByRole("button",{name:"Đóng hướng dẫn",exact:true}).click();
      if(viewport.width>760){
        const list=shell.getByRole("list",{name:"Danh sách kiểm tra cuộn"});
        if(!await list.isVisible())await shell.getByRole("button",{name:"Hiển thị công việc",exact:true}).click();
        const overflow=await list.evaluate(el=>({inner:getComputedStyle(el).overflowY,owner:getComputedStyle(el.parentElement.parentElement).overflowY,scroll:el.parentElement.parentElement.scrollHeight>el.parentElement.parentElement.clientHeight}));
        assert.equal(overflow.inner,"visible");assert.equal(overflow.owner,"auto");assert.ok(overflow.scroll,"long work list owns one scroll region");
      }
      await shell.close();
    }
    for(const width of [390,1280]) {
      const chatOnly=await browser.newPage({viewport:{width,height:844}});
      await chatOnly.goto("http://127.0.0.1:"+server.address().port+"/?full=1&chatOnly=1");
      const roster=chatOnly.getByRole("navigation",{name:"Danh sách hội thoại",exact:true});
      await roster.getByRole("button",{name:groupName,exact:true}).waitFor();
      if(width<=760)await roster.getByRole("button",{name:groupName,exact:true}).click();
      await chatOnly.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true}).waitFor();
      assert.equal(await chatOnly.getByLabel("Khu vực công việc",{exact:true}).count(),0,"chat-only staff never mounts the Work pane");
      assert.equal(await chatOnly.getByRole("button",{name:/^(Ẩn|Hiển thị) công việc$/}).count(),0);
      await chatOnly.close();
    }
    const phoneDetail=await browser.newPage({viewport:{width:390,height:844}});
    const linkedRefs=[
      {type:"WATCH",id:"watch-seiko",title:"Seiko Alba Tank",href:"/admin/watches/watch-seiko",available:true},
      {type:"ORDER",id:"order-seiko",title:"Đơn hàng Seiko",href:"/admin/orders/order-seiko",available:true},
      {type:"WORK",id:"work-seiko",title:"Kiểm tra Seiko",href:"/admin/personal-work?item=work-seiko",available:true},
      {type:"SERVICE",id:"service-seiko",title:"Vệ sinh Seiko",href:"/admin/services/service-seiko",available:true},
    ];
    await phoneDetail.route("**/api/admin/internal-chat?**",async route=>{
      const url=new URL(route.request().url());
      if(url.searchParams.has("conversationId")&&!url.searchParams.has("receipts")&&!url.searchParams.has("receiptMessage")){
        const response=await route.fetch(),page=await response.json();
        if(page.items?.length)page.items[0].references=linkedRefs;
        return route.fulfill({response,json:page});
      }
      return route.continue();
    });
    await phoneDetail.goto("http://127.0.0.1:"+server.address().port+"/?full=1");
    await phoneDetail.getByRole("navigation",{name:"Danh sách hội thoại",exact:true}).getByRole("button",{name:groupName,exact:true}).click();
    const detailDraft=phoneDetail.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true});await detailDraft.fill("Giữ bản nháp khi xem nghiệp vụ");
    for(const reference of linkedRefs){
      await phoneDetail.locator(`a[href="${reference.href}"]`).first().click();
      const detail=phoneDetail.getByRole("dialog");
      if(reference.type==="WATCH"){
        await detail.getByRole("heading",{name:"Thông số đồng hồ",exact:true}).waitFor();
        assert.equal(await detail.getByRole("button",{name:/^Chọn ảnh/}).count(),0,"one photo is not repeated in a gallery");
        assert.equal(await detail.locator("img").count(),1,"single product image renders once");
        const hero=detail.getByRole("button",{name:"Phóng to ảnh 1",exact:true});assert.ok((await hero.boundingBox()).height>=210);
        await hero.click();await detail.getByRole("region",{name:"Ảnh phóng lớn",exact:true}).waitFor();
        await detail.getByRole("button",{name:"Đóng ảnh phóng lớn",exact:true}).click();
        await detail.getByRole("heading",{name:"Thông số đồng hồ",exact:true}).waitFor();
      }else await detail.getByRole("heading",{level:1}).waitFor();
      if(reference.type==="WORK")assert.ok((await detail.getByRole("button",{name:"Phóng to ảnh 1",exact:true}).boundingBox()).y>(await detail.getByRole("heading",{name:"Đầu việc",exact:true}).boundingBox()).y,"work checklist appears before its attachments");
      const box=await detail.boundingBox();assert.equal(box.width,390);assert.equal(box.height,844);
      assert.ok((await phoneDetail.url()).endsWith("/?full=1"),"opening a business reference does not navigate to desktop");
      await detail.getByRole("button",{name:"Quay lại cuộc trò chuyện",exact:true}).click();
      assert.equal(await detailDraft.inputValue(),"Giữ bản nháp khi xem nghiệp vụ");
    }
    await phoneDetail.close();
    const feedback=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    let allowOpen;const heldOpen=new Promise(resolve=>allowOpen=resolve);
    await feedback.route("**/api/admin/internal-chat?**",async route=>{
      const url=new URL(route.request().url());
      if(url.searchParams.get("conversationId")==="room-direct")await heldOpen;
      await route.continue();
    });
    await feedback.goto("http://127.0.0.1:"+server.address().port+"/?full=1");
    const peer=feedback.getByRole("navigation",{name:"Danh sách hội thoại",exact:true}).getByRole("button",{name:"Nhắn riêng với Vi",exact:true});
    await peer.waitFor();
    assert.equal((await peer.getByRole("img",{name:"Vi",exact:true}).first().boundingBox()).height,56,"mobile peer avatar is larger");
    assert.ok((await peer.boundingBox()).height<=76,"larger avatars do not create taller rows");
    const groupTitle=feedback.getByRole("navigation",{name:"Danh sách hội thoại",exact:true}).getByRole("button",{name:groupName,exact:true}).locator("b");
    assert.equal((await groupTitle.boundingBox()).x,(await peer.locator("b").boundingBox()).x,"group and peer names align on the same title column");
    const idle=await peer.evaluate(el=>getComputedStyle(el).backgroundColor);
    const peerBox=await peer.boundingBox();await feedback.mouse.move(peerBox.x+peerBox.width/2,peerBox.y+peerBox.height/2);await feedback.mouse.down();
    await feedback.waitForFunction(idle=>{const row=document.querySelector('[aria-label="Nhắn riêng với Vi"]');return getComputedStyle(row).backgroundColor!==idle;},idle);
    await feedback.mouse.up();
    await feedback.waitForFunction(()=>document.querySelector('[aria-label="Nhắn riêng với Vi"]')?.getAttribute('aria-busy')==='true');
    await feedback.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true}).waitFor({timeout:3000});
    assert.equal(await peer.isVisible(),false,"the thread opens immediately instead of holding the roster during history loading");
    await feedback.getByRole("status",{name:"Đang tải tin nhắn",exact:true}).waitFor({timeout:3000});
    allowOpen();await feedback.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true}).waitFor();
    const compactInput=feedback.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true});
    const inputBox=await compactInput.boundingBox();
    assert.ok(inputBox.height<=44,"mobile composer starts as one line");
    const sendButton=feedback.getByRole("button",{name:"Gửi tin nhắn",exact:true});
    assert.ok(Math.abs((await sendButton.boundingBox()).y-inputBox.y)<=8,"send and input share one row");
    await compactInput.fill("Dòng đầu\nDòng thứ hai\nDòng thứ ba");
    assert.ok((await compactInput.boundingBox()).height>inputBox.height,"composer grows for multiple lines");
    await compactInput.fill("Kiểm tra gửi không chờ tải lại");
    let holdRefresh=false,releaseRefresh;
    const refreshGate=new Promise(resolve=>releaseRefresh=resolve);
    await feedback.unroute("**/api/admin/internal-chat?**");
    await feedback.route("**/api/admin/internal-chat**",async route=>{
      if(route.request().method()==="POST"&&route.request().postDataJSON()?.action==="send")holdRefresh=true;
      else if(holdRefresh&&route.request().method()==="GET")await refreshGate;
      await route.continue();
    });
    await sendButton.click();
    await compactInput.waitFor({state:"visible"});
    await feedback.waitForFunction(()=>{const el=document.querySelector('textarea[aria-label="Nội dung tin nhắn"]');return el&&!el.disabled&&el.value==="";});
    await compactInput.fill("Bản nháp tiếp theo");
    releaseRefresh();
    assert.equal(await compactInput.inputValue(),"Bản nháp tiếp theo","background refresh preserves the next draft");
    await feedback.close();
    const emptyRoster=await browser.newPage({viewport:{width:320,height:844}});
    await emptyRoster.route("**/api/admin/internal-chat",route=>route.fulfill({contentType:"application/json",body:JSON.stringify({userId:"long",people:[people[0]],conversations:[],managedGroup:null})}));
    await emptyRoster.goto("http://127.0.0.1:"+server.address().port+"/?full=1");
    await emptyRoster.getByRole("status").getByText("Chưa có hội thoại khả dụng.",{exact:true}).waitFor();
    await emptyRoster.close();
    for(const width of [320,390]) {
      const mobile=await browser.newPage({viewport:{width,height:844}});
      await mobile.goto("http://127.0.0.1:"+server.address().port+"/?full=1");
      const roster=mobile.getByRole("navigation",{name:"Danh sách hội thoại",exact:true});
      await roster.getByRole("button",{name:groupName,exact:true}).waitFor();
      assert.equal(await mobile.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true}).isVisible(),false,"mobile opens the roster, not an auto-selected thread");
      assert.equal(await roster.getByRole("button",{name:/^Tùy chọn nhóm/}).count(),0,"group options are absent from the conversation list");
      assert.ok(!(await roster.innerText()).includes("Nhắn riêng"),"people without message previews have no redundant private-chat subtitle");
      const remainingMembers=people.filter(person=>groupMembers.includes(person.id)).length-2;
      if(remainingMembers>0)assert.ok((await roster.getByRole("button",{name:groupName,exact:true}).innerText()).includes(`+${remainingMembers}`),"group stack shows exact remaining member count");
      await roster.getByRole("button",{name:groupName,exact:true}).click();
      const composer=mobile.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true});
      assert.equal(await mobile.getByRole("button",{name:/^(Ẩn|Hiển thị) công việc$/}).count(),0,"mobile thread uses business navigation instead of a duplicate work toggle");
      assert.equal(await mobile.getByRole("button",{name:/^(Bật|Tắt) thông báo cuộc hội thoại$/}).count(),0,"do not replace the removed toggle with another header action");
      await composer.waitFor();
      const messageBody=mobile.locator("article[data-message-id]").first().locator('[class*="body"]');
      assert.equal(await messageBody.evaluate(el=>getComputedStyle(el).fontSize),"16px","mobile messages use readable text");
      const roomWidth=await composer.evaluate(el=>{
        const room=el.closest('[class*="workspaceChat"]');
        return {room:room.getBoundingClientRect().width,panel:room.parentElement.getBoundingClientRect().width,header:room.querySelector('[class*="roomHeader"]').getBoundingClientRect().width};
      });
      assert.ok(Math.abs(roomWidth.room-roomWidth.panel)<=1,"conversation fills its mobile flex panel");
      assert.ok(roomWidth.header>=width-50,"mobile header fills the available phone width");
      await mobile.getByRole("button",{name:"Tùy chọn nhóm "+groupName,exact:true}).click();
      await mobile.getByRole("menuitem",{name:"Quản lý nhóm",exact:true}).waitFor();
      await mobile.keyboard.press("Escape");
      await composer.fill("Nháp giữ khi quay lại");
      assert.equal(await roster.isVisible(),false,"thread uses its own screen");
      await mobile.getByRole("button",{name:"Về danh sách hội thoại",exact:true}).click();
      await roster.getByRole("button",{name:groupName,exact:true}).waitFor();
      assert.equal(await composer.isVisible(),false);
      await roster.getByRole("button",{name:groupName,exact:true}).click();
      assert.equal(await composer.inputValue(),"Nháp giữ khi quay lại");
      const box=await composer.boundingBox();assert.ok(box.y>=0&&box.y+box.height<=844,"composer fits inside the mobile viewport");
      await mobile.getByRole("button",{name:"Về danh sách hội thoại",exact:true}).click();
      await mobile.getByRole("link",{name:"Công việc",exact:true}).click();
      await mobile.getByRole("heading",{name:"Công việc hôm nay",exact:true}).waitFor();
      await mobile.getByRole("link",{name:/^Tin nhắn/}).click();
      await roster.getByRole("button",{name:groupName,exact:true}).waitFor();
      assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await mobile.screenshot({path:path.join(root,`.generated/chat-mobile-roster-${width}.png`)});
      if(width===390){
        await mobile.getByRole("button",{name:"Kho ri\u00eang",exact:true}).click();
        await mobile.locator('[class*="roomHeader"]:visible').getByText("Ch\u1ec9 m\u00ecnh b\u1ea1n",{exact:true}).waitFor();
        assert.equal(await mobile.getByRole("progressbar",{name:"Dung l\u01b0\u1ee3ng \u0111\u00e3 s\u1eed d\u1ee5ng"}).count(),0,"vault opens the transcript before storage information");
        const vaultInput=mobile.getByRole("textbox",{name:"N\u1ed9i dung tin nh\u1eafn",exact:true});
        await vaultInput.fill("Ghi chu kho rieng trong workspace");
        await mobile.getByRole("button",{name:"G\u1eedi tin nh\u1eafn",exact:true}).click();
        await mobile.locator("article:visible").filter({hasText:"Ghi chu kho rieng trong workspace"}).waitFor();
        await mobile.getByRole("button",{name:"Th\u00f4ng tin Kho ri\u00eang",exact:true}).click();
        const vault=mobile.getByRole("dialog",{name:"Th\u00f4ng tin Kho ri\u00eang",exact:true});
        await vault.getByRole("progressbar",{name:"Dung l\u01b0\u1ee3ng \u0111\u00e3 s\u1eed d\u1ee5ng"}).waitFor();
        await vault.locator('input[type="file"]:not([capture])').setInputFiles({name:"sample.jpg",mimeType:"image/jpeg",buffer:require('node:fs').readFileSync(path.join(root,"public/temp_watch.jpg"))});
        await vault.getByText("sample.jpg",{exact:true}).waitFor();
        assert.equal(await vault.getByRole("button",{name:"Ch\u1ee5p \u1ea3nh",exact:true}).isEnabled(),true);
        await mobile.screenshot({path:path.join(root,'.generated/personal-vault-mobile.png')});
        await vault.getByRole("button",{name:"\u0110\u00f3ng c\u1eeda s\u1ed5",exact:true}).click();
        await mobile.getByRole("button",{name:"V\u1ec1 danh s\u00e1ch h\u1ed9i tho\u1ea1i",exact:true}).click();
        await mobile.getByRole("button",{name:"Thao tác khu vực",exact:true}).click();await mobile.getByRole("button",{name:"T\u1ea1o nh\u00f3m",exact:true}).click();
        const create=mobile.getByRole("dialog",{name:"T\u1ea1o nh\u00f3m",exact:true});
        await create.getByRole("textbox",{name:"T\u00ean nh\u00f3m"}).fill("Media team");
        await create.getByRole("button",{name:"T\u1ea1o nh\u00f3m",exact:true}).click();
        await mobile.getByRole("button",{name:"T\u00f9y ch\u1ecdn nh\u00f3m Media team",exact:true}).waitFor();
      }
      await mobile.close();
    }

    // Conversation navigation remains immediate even when history or direct creation is slow.
    const switching=await browser.newPage({viewport:{width:390,height:844}});
    const an={id:"an",name:"An",position:"Bán hàng",avatarUrl:null,active:true};
    let releaseHistory,releaseDirect,createdAn=false;
    await switching.route("**/api/admin/internal-chat*",async route=>{
      const request=route.request(),url=new URL(request.url());
      if(request.method()==="POST"){
        const body=request.postDataJSON();
        if(body.action==="direct"){
          await new Promise(resolve=>{releaseDirect=resolve;});createdAn=true;
          return route.fulfill({json:{id:"room-an"}});
        }
        return route.fulfill({json:{sequence:"0"}});
      }
      if(url.searchParams.get("conversationId")==="room-direct"&&!releaseHistory)await new Promise(resolve=>{releaseHistory=resolve;});
      if(url.searchParams.has("conversationId"))return route.fulfill({json:{items:[],hasOlder:false,hasNewer:false,readStates:[],recipientIds:["long","vi"]}});
      const data=bootstrap();data.people=[...people,an];
      if(createdAn)data.conversations.push({id:"room-an",kind:"DIRECT",name:"An",other:an,latestSequence:"0",lastReadSequence:"0",muted:false,unreadCount:0,lastMessage:null});
      return route.fulfill({json:data});
    });
    await switching.goto("http://127.0.0.1:"+server.address().port+"/?full=1");
    const switchRoster=switching.getByRole("navigation",{name:"Danh sách hội thoại",exact:true});
    await switchRoster.getByRole("button",{name:"Nhắn riêng với Vi",exact:true}).waitFor();
    assert.ok((await switchRoster.getByRole("button",{name:"Nhắn riêng với Vi",exact:true}).innerText()).includes("(Media)"));
    await switchRoster.getByRole("button",{name:"Nhắn riêng với Vi",exact:true}).click();
    await switching.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true}).waitFor({timeout:3000});
    await switching.getByRole("status",{name:"Đang tải tin nhắn",exact:true}).waitFor({timeout:3000});
    assert.equal(await switching.getByRole("button",{name:"Về danh sách hội thoại",exact:true}).isVisible(),true,"history fetch does not delay entering a direct thread");
    releaseHistory();
    await switching.getByRole("button",{name:"Về danh sách hội thoại",exact:true}).click();
    await switchRoster.getByRole("button",{name:"Nhắn riêng với An",exact:true}).click();
    await switching.waitForFunction(()=>document.querySelector('[data-opening="true"]'));
    await switching.setViewportSize({width:1280,height:844});
    await switching.getByRole("status").filter({hasText:"Đang mở hội thoại"}).waitFor();
    assert.equal(await switching.getByRole("textbox",{name:"Nội dung tin nhắn",exact:true}).count(),0,"the previous recipient composer is hidden while opening a new direct room");
    await switchRoster.getByRole("button",{name:groupName,exact:true}).click();
    releaseDirect();
    await switching.waitForFunction(()=>window.chatStore.getSnapshot().bootstrap.conversations.some(c=>c.id==="room-an"));
    assert.equal(await switching.evaluate(()=>window.chatStore.getSnapshot().selected),"room-common","a slow direct request cannot steal the newer group selection");
    releaseDirect=undefined;
    await switching.evaluate(()=>{window.testOpened=false;window.pendingDirect=window.chatStore.direct("an",{onSelected:()=>{window.testOpened=true;}});});
    await switching.waitForTimeout(100);
    await switching.evaluate(()=>window.chatStore.select("room-direct"));
    releaseDirect();
    await switching.evaluate(()=>window.pendingDirect);
    assert.equal(await switching.evaluate(()=>window.chatStore.getSnapshot().selected),"room-direct","another host selecting a conversation supersedes the old direct request");
    assert.equal(await switching.evaluate(()=>window.testOpened),false);
    await switching.screenshot({path:path.join(root,".generated/chat-switching-mobile.png")});
    await switching.close();
    assert.deepEqual(errors, []);
    console.log(
      "PASS shared Work/Ben chat, role labels, burst timestamps, immediate thread entry, latest-intent navigation, drafts, DMs, idempotent retry, receipts, Ben slot, 5 widths, Simple/Midnight; read requests:",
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

