/* eslint-disable @typescript-eslint/no-require-imports -- Isolated UI fixture. */
const assert=require("node:assert/strict"),path=require("node:path"),http=require("node:http");
const esbuild=require("./lib/admin-fixture-esbuild.cjs");
const{chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||"playwright");
(async()=>{
const root=path.resolve(__dirname,"..");
const entry=`import React from "react";import{createRoot}from"react-dom/client";import{WatchTechnicalHistory}from"./src/domains/watch/ui/operations/side/WatchTechnicalHistory";
const issue=(id,summary,status,createdAt,completedAt)=>({id,summary,status,createdAt,completedAt,isConfirmed:true,handlerName:"NCC Long",updatedAt:"2026-12-15T00:00:00Z"});
const request=(id,issues)=>({id,refNo:"SR-"+id,status:"COMPLETED",note:"Ghi chú phiếu",vendorName:null,issueCount:issues.length,activeIssueCount:0,workspaceTaskItemId:null,workspaceHref:null,updatedAt:"2026-12-15T00:00:00Z",issues});
const projection={requestCount:2,activeRequestCount:0,issueCount:3,activeIssueCount:1,requests:[request("OLD",[issue("done","Kiểm tra máy","DONE","2026-11-01T00:00:00Z","2026-11-05T00:00:00Z"),issue("legacy","Kiểm tra hồ sơ cũ","DONE",undefined,null)]),request("NEW",[issue("new","Thay kính và kiểm tra khả năng vận hành sau khi sửa chữa","IN_PROGRESS","2026-12-01T00:00:00Z",null)])]};
if(location.search.includes("empty"))projection.requests=[request("EMPTY",[])];
createRoot(document.getElementById("root")).render(<div style={{maxWidth:420,margin:"auto",padding:16}}><form onSubmit={event=>{event.preventDefault();window.__submitted=true}}><WatchTechnicalHistory projection={projection} onIssuePreview={issue=>window.__issue=issue.id} onRequestPreview={request=>window.__request=request.id}/></form></div>);`;
const bundle=await esbuild.build({stdin:{contents:entry,loader:"tsx",resolveDir:root},bundle:true,write:false,jsx:"automatic"});
const js=bundle.outputFiles.find(file=>file.path.endsWith(".js")).text;
const server=http.createServer((req,res)=>{res.setHeader("content-type","text/html");res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font-family:Arial}</style><div id="root"></div><script>'+js+'</script>')});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));const origin="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
try{const page=await browser.newPage(),errors=[];page.on("pageerror",error=>errors.push(error.message));
for(const width of[320,390,768,1440]){
await page.setViewportSize({width,height:900});await page.goto(origin);
await page.getByRole("button",{name:"Kiểm tra máy",exact:true}).waitFor();
assert.equal(await page.getByText("SR-OLD",{exact:true}).first().isVisible(),false);assert.equal(await page.getByText("SR-NEW",{exact:true}).isVisible(),false);
assert.equal(await page.getByText("IN_PROGRESS",{exact:true}).count(),0);assert.equal(await page.getByText("DONE",{exact:true}).count(),0);
assert.equal(await page.getByText("05/11/2026",{exact:true}).count(),1);assert.equal(await page.getByText("15/12/2026",{exact:true}).count(),0);assert.ok(await page.getByText("Chưa ghi nhận",{exact:true}).count()>=1);
assert.equal(await page.getByRole("list",{name:"Lịch sử các hạng mục kỹ thuật"}).locator("li").count(),3);
assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
await page.getByRole("button",{name:"Kiểm tra máy",exact:true}).click();assert.equal(await page.evaluate(()=>window.__issue),"done");assert.equal(await page.evaluate(()=>Boolean(window.__submitted)),false);
const details=page.locator("details").filter({has:page.getByText("SR-OLD",{exact:true})}).first();await details.locator("summary").click();
await page.getByText("SR-OLD",{exact:true}).first().click();assert.equal(await page.evaluate(()=>window.__request),"OLD");
}
await page.goto(origin+"/?empty");await page.getByText("Chưa có hạng mục kỹ thuật.",{exact:true}).waitFor();assert.equal(await page.getByText("SR-EMPTY",{exact:true}).isVisible(),false);assert.deepEqual(errors,[]);
console.log("PASS technical history: TI-first, hidden SR details, real dates/no updated-date fallback, preview callbacks and mobile overflow");
}finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
})().catch(error=>{console.error(error);process.exitCode=1});
