/* eslint-disable @typescript-eslint/no-require-imports -- Browser fixture uses real UI with isolated HTTP ports. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const esbuild = require('./lib/admin-fixture-esbuild.cjs');
const sharp = require('sharp');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
(async () => {
  const root = path.resolve(__dirname, '..');
  const keys = Array.from({length:9}, (_, i) => `media/objects/${i}/original/image.jpg`);
  const entry = `import React,{useState} from 'react';import{createRoot}from'react-dom/client';import Collage from './src/domains/media-post/ui/MediaCollageDialog';import Editor from './src/domains/media-post/ui/MediaPostEditor';import {isMultiWatchThemePost} from './src/domains/media-post/shared/media-post-collage-eligibility';const images=${JSON.stringify(keys)}.map(key=>({key}));function App(){const[open,setOpen]=useState(false),[added,setAdded]=useState('');return <main className="p-4"><button onClick={()=>setOpen(true)}>Ghép ảnh</button><p>{added}</p>{open&&<Collage postId="post-fixture" images={images} canAdd onClose={()=>setOpen(false)} onAdd={item=>{setAdded(item.key);setOpen(false)}}/>}</main>}const kind=new URLSearchParams(location.search).get('kind');const thematic=kind==='theme'||kind==='single';const watches=kind==='single'?[{watchId:'w1'}]:[{watchId:'w1'},{watchId:'w2'}];createRoot(document.getElementById('root')).render(location.pathname==='/editor'?<Editor mediaPostId='post-fixture' initialAssets={images} initialContent={{title:'Fixture',hook:'',brief:'',caption:'',body:'',hashtags:'',postTargetIds:[]}} bindingId={null} publishBindingId={null} initialProgress={{content:false,image:true}} postTargets={[]} canComposeCollage={isMultiWatchThemePost(thematic?{theme:{label:'Seiko'}}:{},watches)}/>:<App/>);`;
  const bundle = await esbuild.build({stdin:{contents:entry,loader:'tsx',resolveDir:root},bundle:true,write:false,format:'iife',jsx:'automatic',plugins:[{name:'action-ports',setup(build){
    build.onResolve({filter:/^next\/navigation$|^@\/domains\/media-post\/actions$|^@\/domains\/task\/actions\/task.actions$/},args=>({path:args.path,namespace:'action-ports'}));
    build.onLoad({filter:/.*/,namespace:'action-ports'},args=>({loader:'js',contents:args.path==='next/navigation'?'export const useRouter=()=>({refresh(){}});':'export const removeMediaFromPostAction=async()=>{},reorderMediaPostAssetsAction=async()=>{},selectMediaForPostAction=async()=>{},updateMediaPostContentAction=async()=>{},applyQueueItemManualTransitionAction=async()=>({});'}));
  }}]});
  const css = (await require('postcss')([require('tailwindcss')({...require(path.join(root,'tailwind.config.js')),content:[path.join(root,'src/**/*.{ts,tsx}')],corePlugins:{preflight:true}})]).process(await fs.readFile(path.join(root,'src/app/globals.css'),'utf8'),{from:undefined})).css;
  const image = await sharp({create:{width:200,height:250,channels:3,background:'#b6a189'}}).jpeg().toBuffer();
  const calls=[];
  let fail=false,busy=0;
  const server=http.createServer((req,res)=>{
    if(req.url.startsWith('/api/media/browse')) {res.setHeader('content-type','application/json');return res.end(JSON.stringify({folders:[],files:keys.map(key=>({key,url:'/api/media/sign?key='+encodeURIComponent(key)})),truncated:false}));}
    if(req.url.startsWith('/api/media/sign')) {res.setHeader('content-type','image/jpeg');return res.end(image);}
    if(req.url.includes('/images/collage')) {
      let data='';req.on('data',chunk=>data+=chunk);req.on('end',()=>{
        const body=JSON.parse(data);calls.push(body);
        if(busy>0&&body.mode==='preview'){busy--;res.statusCode=503;res.setHeader('retry-after','1');return res.end('{}');}
        if(fail){res.statusCode=422;res.setHeader('content-type','application/json');return res.end('{"error":"Missing source"}');}
        if(body.mode==='save'){res.setHeader('content-type','application/json');return setTimeout(()=>res.end('{"storageKey":"media/posts/post-fixture/objects/result/derivatives/collage.jpg"}'),100);}
        res.setHeader('content-type','image/jpeg');res.end(image);
      });return;
    }
    res.setHeader('content-type','text/html');res.end(`<meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><div id="root"></div><script>${bundle.outputFiles.find(f=>f.path.endsWith('.js')).text}</script>`);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
  try {
    const page=await browser.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
    for(const width of [320,390,1440]){
      await page.setViewportSize({width,height:900});await page.goto(`http://127.0.0.1:${server.address().port}`);
      await page.getByRole('button',{name:'Ghép ảnh',exact:true}).click();
      const dialog=page.getByRole('dialog',{name:'Ghép ảnh 3×3'});await dialog.getByRole('img',{name:'Bản xem trước ảnh ghép 3×3'}).waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await dialog.getByRole('button',{name:'Chọn ảnh từ kho · 9/9',exact:true}).click();
      await page.getByRole('button',{name:'Dùng 9 ảnh này',exact:true}).click();
      await dialog.getByRole('img',{name:'Bản xem trước ảnh ghép 3×3'}).waitFor();
      await dialog.getByRole('button',{name:'Căn ảnh 2',exact:true}).click();
      await dialog.getByRole('button',{name:'Đưa ảnh về trước',exact:true}).click();
      await page.waitForFunction(()=>document.querySelector('button[aria-label="Căn ảnh 1"]')?.getAttribute('aria-pressed')==='true');
      await dialog.getByRole('img',{name:'Bản xem trước ảnh ghép 3×3'}).waitFor();assert.equal(calls.at(-1).recipe.cells[0].key,keys[1]);
      await dialog.getByRole('slider',{name:'Phóng ảnh',exact:true}).fill('2');await dialog.getByRole('img',{name:'Bản xem trước ảnh ghép 3×3'}).waitFor();
      assert.equal(calls.at(-1).recipe.cells[0].zoom,2);
      await dialog.getByRole('combobox',{name:'Khổ ảnh',exact:true}).selectOption('square');await dialog.getByRole('img',{name:'Bản xem trước ảnh ghép 3×3'}).waitFor();assert.equal(calls.at(-1).recipe.format,'square');
      if(process.env.MEDIA_COLLAGE_SCREENSHOTS){await fs.mkdir(process.env.MEDIA_COLLAGE_SCREENSHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.MEDIA_COLLAGE_SCREENSHOTS,`${width}.png`),fullPage:true});}
      const download=page.waitForEvent('download');await dialog.getByRole('button',{name:'Tải ảnh',exact:true}).click();assert.equal((await download).suggestedFilename(),'vintic-collage-3x3.jpg');
      await dialog.getByRole('button',{name:'Thêm vào bài',exact:true}).click();await page.getByText('media/posts/post-fixture/objects/result/derivatives/collage.jpg',{exact:true}).waitFor();
    }
    await page.getByRole('button',{name:'Ghép ảnh',exact:true}).click();await page.getByRole('img',{name:'Bản xem trước ảnh ghép 3×3'}).waitFor();
    fail=true;await page.getByRole('combobox',{name:'Nền ảnh',exact:true}).selectOption('white');await page.getByRole('alert').waitFor();
    assert.equal(await page.getByRole('button',{name:'Thêm vào bài',exact:true}).isDisabled(),true);
    fail=false;busy=1;await page.getByRole('button',{name:'Thử lại',exact:true}).click();await page.getByRole('img',{name:'Bản xem trước ảnh ghép 3×3'}).waitFor();
    await page.keyboard.press('Escape');await page.getByRole('dialog').waitFor({state:'detached'});assert.deepEqual(errors,[]);
    for(const kind of ['regular','single','theme']) {
      await page.goto(`http://127.0.0.1:${server.address().port}/editor?kind=${kind}`);
      await page.getByRole('button',{name:'Lưu hình ảnh',exact:true}).waitFor();
      assert.equal(await page.getByRole('button',{name:'Ghép ảnh 3×3',exact:true}).count(),kind==='theme'?1:0,kind);
    }
    await page.getByRole('button',{name:'Ghép ảnh 3×3',exact:true}).click();await page.getByRole('dialog',{name:'Ghép ảnh 3×3'}).waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS collage UI: theme-only editor gate; 320/390/1440, reorder, crop, format, download, add, failed preview/retry, Escape.');
  } finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
