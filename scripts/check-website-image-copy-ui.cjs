/* eslint-disable @typescript-eslint/no-require-imports -- Isolated browser fixture. */
const assert = require("node:assert/strict");
const path = require("node:path");
const http = require("node:http");
const esbuild = require("./lib/admin-fixture-esbuild.cjs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || "playwright");
(async () => {
  const root = path.resolve(__dirname, "..");
  const source = `import React from "react";import{createRoot}from"react-dom/client";
import MediaPickerMulti from "./src/components/media/MediaPickerMulti";
import{CopyWatchImageToWebsite}from"./src/domains/storefront/ui/CopyWatchImageToWebsite";
const image="data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="gray"/></svg>');
const items=[{key:"media/men/edit/Ảnh 1.jpg",url:image,name:"sample-one"},{key:"media/men/edit/Ảnh 2.jpg",url:image,name:"sample-two"}];
window.__changes={pool:0,gallery:0};
createRoot(document.getElementById("root")).render(<MediaPickerMulti chosenValue={[]} selectedValue={items} onChosenChange={()=>window.__changes.pool++} onSelectedChange={()=>window.__changes.gallery++} renderSelectedImageAction={item=><CopyWatchImageToWebsite productId="sample-watch" storageKey={item.key}/>}/>);`;
  const ports = { name:"toast-port", setup(build) { build.onResolve({filter:/AppToastProvider$/},()=>({path:"toast",namespace:"port"}));build.onLoad({filter:/.*/,namespace:"port"},()=>({loader:"tsx",contents:'export const useNotify=()=>({success(value){window.__toast={kind:"success",...value}},error(value){window.__toast={kind:"error",...value}}});'})); } };
  const bundle = await esbuild.build({stdin:{contents:source,loader:"tsx",resolveDir:root},bundle:true,write:false,jsx:"automatic",plugins:[ports]});
  const js=bundle.outputFiles.find(file=>file.path.endsWith(".js")).text;
  const requests=[];
  const server=http.createServer((req,res)=>{
    if(req.method==="POST"){
      let text="";req.on("data",data=>{text+=data});req.on("end",()=>{const body=JSON.parse(text);requests.push({url:req.url,body});res.setHeader("content-type","application/json");if(body.storageKey.includes("Ảnh 2")){res.statusCode=503;res.end(JSON.stringify({error:"Storage unavailable"}));}else res.end(JSON.stringify({item:{key:"storefront/editorial/"+ "a".repeat(64)+".jpg",width:2400,height:1600,alreadyCopied:false}}));});return;
    }
    res.setHeader("content-type","text/html");res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script>'+js+'</script>');
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
  try {
    const page=await browser.newPage();const errors=[];page.on("pageerror",error=>errors.push(error.message));
    for(const width of [320,390,768,1440]){
      requests.length=0;await page.setViewportSize({width,height:900});await page.goto("http://127.0.0.1:"+server.address().port);
      const copy=page.getByRole("button",{name:"Sao chép ảnh sang thư viện website",exact:true});
      await copy.first().click();await page.waitForFunction(()=>window.__toast?.kind==="success");
      assert.equal(requests.length,1);assert.equal(requests[0].url,"/api/admin/watches/sample-watch/website-image");assert.equal(requests[0].body.storageKey,"media/men/edit/Ảnh 1.jpg");
      assert.deepEqual(await page.evaluate(()=>window.__changes),{pool:0,gallery:0});
      assert.equal(await page.getByRole("link",{name:"Mở thư viện ảnh website",exact:true}).getAttribute("href"),"/admin/storefront/media");
      await page.getByRole("button",{name:"Sao chép ảnh sang thư viện website",exact:true}).click();await page.waitForFunction(()=>window.__toast?.kind==="error");
      assert.deepEqual(await page.evaluate(()=>window.__changes),{pool:0,gallery:0});
      assert.equal(await page.getByRole("button",{name:"Xóa sample-one",exact:true}).count(),1);
      assert.equal(await page.getByRole("button",{name:"Xóa sample-two",exact:true}).count(),1);
      assert.equal(requests.length,2);
    }
    assert.deepEqual(errors,[]);console.log("PASS website copy UI: exact selected source, website-only endpoint, success/error never change gallery/pool callbacks, retained images");
  } finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1});
