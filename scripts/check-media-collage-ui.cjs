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
  const entry = `import React,{useState} from 'react';import{createRoot}from'react-dom/client';import Collage from './src/domains/media-post/ui/MediaCollageDialog';import Editor from './src/domains/media-post/ui/MediaPostEditor';import {isMultiWatchThemePost} from './src/domains/media-post/shared/media-post-collage-eligibility';const count=Number(new URLSearchParams(location.search).get('count')||9);const images=${JSON.stringify(keys)}.slice(0,count).map(key=>({key}));function App(){const[open,setOpen]=useState(false),[added,setAdded]=useState('');return <main className="p-4"><button onClick={()=>setOpen(true)}>Ghép ảnh</button><p>{added}</p>{open&&<Collage postId="post-fixture" images={images} canAdd onClose={()=>setOpen(false)} onAdd={item=>{setAdded(item.key);setOpen(false)}}/>}</main>}const kind=new URLSearchParams(location.search).get('kind');const thematic=kind==='theme'||kind==='single';const watches=kind==='single'?[{watchId:'w1'}]:[{watchId:'w1'},{watchId:'w2'}];createRoot(document.getElementById('root')).render(location.pathname==='/editor'?<Editor mediaPostId='post-fixture' initialAssets={location.search.includes("withCollage=1")?[{key:"media/posts/p/objects/id/derivatives/collage-v1-abcdef.jpg"},...images]:images} initialContent={{title:'Fixture',hook:'',brief:'',caption:'',body:'',hashtags:'',postTargetIds:[]}} bindingId={null} publishBindingId={null} initialProgress={{content:false,image:true}} postTargets={[]} canComposeCollage={isMultiWatchThemePost(thematic?{theme:{label:'Seiko'}}:{},watches)}/>:<App/>);`;
  const bundle = await esbuild.build({stdin:{contents:entry,loader:'tsx',resolveDir:root},bundle:true,write:false,format:'iife',jsx:'automatic',plugins:[{name:'action-ports',setup(build){
    build.onResolve({filter:/^next\/navigation$|^@\/domains\/media-post\/actions$|^@\/domains\/task\/actions\/task.actions$/},args=>({path:args.path,namespace:'action-ports'}));
    build.onLoad({filter:/.*/,namespace:'action-ports'},args=>({loader:'js',contents:args.path==='next/navigation'?'export const useRouter=()=>({refresh(){}});':'const record=(type,input)=>(window.__postCalls??=[]).push({type,...input});export const removeMediaFromPostAction=async input=>record("remove",input),reorderMediaPostAssetsAction=async input=>record("reorder",input),selectMediaForPostAction=async input=>record("select",input),updateMediaPostContentAction=async()=>{},applyQueueItemManualTransitionAction=async()=>({});'}));
  }}]});
  const css = (await require('postcss')([require('tailwindcss')({...require(path.join(root,'tailwind.config.js')),content:[path.join(root,'src/**/*.{ts,tsx}')],corePlugins:{preflight:true}})]).process(await fs.readFile(path.join(root,'src/app/globals.css'),'utf8'),{from:undefined})).css;
  const rendererBundle=await esbuild.build({stdin:{contents:"export {renderMediaCollage} from './src/domains/media/application/render-media-collage';export {COLLAGE_WORDMARK_SVG} from './src/domains/media/shared/collage-brand';",resolveDir:root,loader:'ts'},bundle:true,platform:'node',format:'cjs',packages:'external',write:false});
  const rendererModule={exports:{}};new Function('require','module','exports',rendererBundle.outputFiles[0].text)(require,rendererModule,rendererModule.exports);
  const {renderMediaCollage}=rendererModule.exports;
  const logo=Buffer.from(rendererModule.exports.COLLAGE_WORDMARK_SVG);
  const pixels=Buffer.alloc(600*400*3);
  for(let y=0;y<400;y++)for(let x=0;x<600;x++){const i=(y*600+x)*3;pixels[i]=Math.round(x/599*255);pixels[i+1]=Math.round(y/399*255);pixels[i+2]=100;}
  const ordinary=await sharp(pixels,{raw:{width:600,height:400,channels:3}}).jpeg({quality:98}).toBuffer();
  const oriented=await sharp(ordinary).withMetadata({orientation:6}).jpeg({quality:98}).toBuffer();
  const sourceFor=key=>key===keys[0]?oriented:ordinary;
  const calls=[],sourceCalls=[];let failSource=false,failExport=false;
  const server=http.createServer((req,res)=>{
    const url=new URL(req.url,'http://fixture');
    if(url.pathname==='/api/media/browse'){res.setHeader('content-type','application/json');return res.end(JSON.stringify({folders:[],files:keys.map(key=>({key,url:'/api/media/sign?key='+encodeURIComponent(key)})),truncated:false}));}
    if(url.pathname==='/vintic-v.svg'){res.setHeader('content-type','image/svg+xml');return res.end(logo);}
    if(url.pathname==='/api/media/sign'){
      const key=url.searchParams.get('key');sourceCalls.push(key);
      if(failSource){res.statusCode=404;return res.end('missing');}
      res.setHeader('content-type','image/jpeg');return res.end(sourceFor(key));
    }
    if(url.pathname.includes('/images/collage')){
      let data='';req.on('data',chunk=>data+=chunk);req.on('end',async()=>{
        const body=JSON.parse(data);calls.push(body);
        if(body.mode==='preview'||failExport){res.statusCode=422;return res.end('{}');}
        if(body.mode==='save'){res.setHeader('content-type','application/json');return res.end('{"storageKey":"media/posts/post-fixture/objects/result/derivatives/collage.jpg"}');}
        res.setHeader('content-type','image/jpeg');res.end(await renderMediaCollage(body.recipe,body.recipe.cells.map(c=>sourceFor(c.key)),logo));
      });return;
    }
    res.setHeader('content-type','text/html');res.end(`<meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><div id="root"></div><script>${bundle.outputFiles.find(f=>f.path.endsWith('.js')).text}</script>`);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`;
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
  async function ready(page){await page.waitForFunction(()=>{const button=[...document.querySelectorAll('button')].find(b=>b.textContent==='Tải ảnh');return button&&!button.disabled});await page.waitForFunction(()=>[...document.querySelectorAll('[aria-label="Bản xem trước ảnh ghép"] img')].every(img=>img.complete&&img.naturalWidth>0));}
  async function mouseDrag(page,from,to){await page.mouse.move(from.x,from.y);await page.mouse.down();await page.mouse.move(to.x,to.y,{steps:12});await page.mouse.up();}
  const order=page=>page.locator('[data-collage-key]').evaluateAll(elements=>elements.map(el=>el.dataset.collageKey));
  try {
    const page=await browser.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
    for(const width of [320,390,1440])for(const count of [4,6,9]){
      await page.setViewportSize({width,height:1000});await page.goto(`${origin}/?count=${count}`);
      await page.getByRole('button',{name:'Ghép ảnh',exact:true}).click();await ready(page);
      const dialog=page.getByRole('dialog',{name:'Ghép ảnh'}),group=page.getByRole('group',{name:'Bản xem trước ảnh ghép'});
      assert.match(await group.getByRole('img',{name:'Vintic',exact:true}).getAttribute('src'),/^data:image\/svg\+xml/);
      const originalLoads=sourceCalls.length,oldCalls=calls.length;
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await group.scrollIntoViewIfNeeded();
      const first=await page.getByRole('button',{name:'Ảnh 1',exact:true}).boundingBox(),second=await page.getByRole('button',{name:'Ảnh 2',exact:true}).boundingBox();
      await mouseDrag(page,{x:first.x+first.width/2,y:first.y+first.height/2},{x:second.x+second.width/2,y:second.y+second.height/2});
      assert.deepEqual((await order(page)).slice(0,2),[keys[1],keys[0]],'drag on the actual preview reorders cells');
      await page.getByRole('button',{name:'Ảnh 2',exact:true}).click();await dialog.getByRole('button',{name:'Căn ảnh',exact:true}).click();
      await dialog.getByRole('slider',{name:'Phóng ảnh',exact:true}).fill('2');
      const selected=page.getByRole('button',{name:'Ảnh 2',exact:true});await selected.scrollIntoViewIfNeeded();
      const before=await selected.locator('img').getAttribute('style'),box=await selected.boundingBox();
      await mouseDrag(page,{x:box.x+box.width/2,y:box.y+box.height/2},{x:box.x+box.width/2+12,y:box.y+box.height/2+10});
      assert.notEqual(await selected.locator('img').getAttribute('style'),before,'panning updates crop immediately');
      await dialog.getByRole('button',{name:'Xong',exact:true}).click();
      await dialog.getByRole('combobox',{name:'Khổ ảnh',exact:true}).selectOption('square');
      await dialog.getByRole('combobox',{name:'Nền ảnh',exact:true}).selectOption('white');
      assert.equal(calls.length,oldCalls,'interactive edits never call Sharp');assert.equal(sourceCalls.length,originalLoads,'editing does not reload originals');
      await group.scrollIntoViewIfNeeded();
      const screenshot=await group.screenshot();
      if(process.env.MEDIA_COLLAGE_SCREENSHOTS){await fs.mkdir(process.env.MEDIA_COLLAGE_SCREENSHOTS,{recursive:true});await fs.writeFile(path.join(process.env.MEDIA_COLLAGE_SCREENSHOTS,`${width}-${count}.png`),screenshot);}
      const download=page.waitForEvent('download');await dialog.getByRole('button',{name:'Tải ảnh',exact:true}).click();const file=await download;
      assert.equal(file.suggestedFilename(),`vintic-collage-${count===4?2:3}x${count===9?3:2}.jpg`);
      const request=calls.at(-1);assert.equal(request.mode,'download');assert.equal(request.recipe.cells[1].zoom,2);assert.notEqual(request.recipe.cells[1].x,50);
      // Compare image interiors against the real Sharp export, including EXIF orientation.
      const actual=await sharp(screenshot).removeAlpha().raw().toBuffer({resolveWithObject:true});
      const exported=await renderMediaCollage(request.recipe,request.recipe.cells.map(c=>sourceFor(c.key)),logo);
      const expected=await sharp(exported).resize(actual.info.width,actual.info.height).removeAlpha().raw().toBuffer();
      const columns=count===4?2:3,rows=count===9?3:2;
      for(let row=0;row<rows;row++)for(let col=0;col<columns;col++)for(const fraction of [0.3,0.6]){
        const x=Math.floor((56+(col+fraction)*((1080-112-(columns-1)*32)/columns)+col*32)/1080*actual.info.width);
        const y=Math.floor((56+(row+fraction)*((1080-112-64-(rows-1)*32)/rows)+row*32)/1080*actual.info.height);
        const index=(y*actual.info.width+x)*3;
        for(let channel=0;channel<3;channel++)assert.ok(Math.abs(actual.data[index+channel]-expected[index+channel])<14,`browser/Sharp crop mismatch at ${width}/${count}/${row}/${col}`);
      }
      await dialog.getByRole('button',{name:'Thêm vào bài',exact:true}).click();await page.getByText('media/posts/post-fixture/objects/result/derivatives/collage.jpg',{exact:true}).waitFor();
    }
    for(const kind of ['regular','single','theme']){
      await page.goto(`${origin}/editor?kind=${kind}`);await page.getByRole('button',{name:'Lưu hình ảnh',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Ghép ảnh',exact:true}).count(),kind==='theme'?1:0);
    }
    await page.goto(`${origin}/editor?kind=theme&count=6&withCollage=1`);await page.getByRole('button',{name:'Ghép ảnh',exact:true}).click();await ready(page);
    await page.getByRole('button',{name:'Chọn ảnh từ kho · 6 ảnh',exact:true}).waitFor();
    assert.deepEqual(await order(page),keys.slice(0,6),'reopened posts exclude the previous composite from source defaults');
    // Add includes every original, including newly selected library photos, through normal Save images.
    await page.goto(`${origin}/editor?kind=theme&count=4`);await page.getByRole('button',{name:'Ghép ảnh',exact:true}).click();await ready(page);
    await page.getByRole('button',{name:'Chọn ảnh từ kho · 4 ảnh',exact:true}).click();
    for(const key of keys.slice(4,6))await page.getByRole('button').filter({has:page.getByRole('img',{name:key,exact:true})}).click();
    await page.getByRole('button',{name:'Dùng ảnh đã chọn',exact:true}).click();await ready(page);
    await page.getByRole('button',{name:'Ảnh 2',exact:true}).click();await page.getByRole('button',{name:'Đưa ảnh về trước',exact:true}).click();
    await page.getByRole('button',{name:'Thêm vào bài',exact:true}).click();
    await page.getByText('Đã xếp ảnh tổng hợp ở đầu, tiếp theo là từng ảnh gốc. Bấm Lưu hình ảnh để xác nhận vào bài post.',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Lưu hình ảnh',exact:true}).click();await page.getByText('Đã lưu media vào workspace riêng của bài post.',{exact:true}).waitFor();
    const postCalls=await page.evaluate(()=>window.__postCalls);
    assert.deepEqual(postCalls.find(call=>call.type==='reorder').storageKeys,['media/posts/post-fixture/objects/result/derivatives/collage.jpg',keys[1],keys[0],...keys.slice(2,6)]);
    assert.deepEqual(postCalls.filter(call=>call.type==='select').map(call=>call.storageKey),['media/posts/post-fixture/objects/result/derivatives/collage.jpg',keys[4],keys[5]]);
    assert.equal(postCalls.filter(call=>call.type==='remove').length,0,'existing originals remain attached');
    await page.goto(`${origin}/?count=5`);await page.getByRole('button',{name:'Ghép ảnh',exact:true}).click();await page.getByText('Chọn 4, 6 hoặc 9 ảnh để xem trước.',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Tải ảnh',exact:true}).isDisabled(),true);await page.keyboard.press('Escape');
    failSource=true;await page.goto(`${origin}/?count=4`);await page.getByRole('button',{name:'Ghép ảnh',exact:true}).click();await page.getByRole('alert').waitFor();assert.equal(await page.getByRole('button',{name:'Tải ảnh',exact:true}).isDisabled(),true);
    failSource=false;await page.getByRole('button',{name:'Thử tải ảnh lại',exact:true}).click();await ready(page);
    failExport=true;await page.getByRole('button',{name:'Thêm vào bài',exact:true}).click();await page.getByRole('alert').waitFor();failExport=false;await page.getByRole('button',{name:'Thêm vào bài',exact:true}).click();await page.getByText('media/posts/post-fixture/objects/result/derivatives/collage.jpg',{exact:true}).waitFor();
    // Quiet native buttons retain an explicit keyboard alternative to pointer sorting.
    await page.goto(`${origin}/?count=4`);await page.getByRole('button',{name:'Ghép ảnh',exact:true}).click();await ready(page);
    await page.getByRole('button',{name:'Ảnh 1',exact:true}).focus();await page.keyboard.press('Space');
    await page.getByRole('button',{name:'Đưa ảnh ra sau',exact:true}).focus();await page.keyboard.press('Space');
    assert.deepEqual((await order(page)).slice(0,2),[keys[1],keys[0]],'keyboard buttons reorder the preview');
    await page.keyboard.press('Escape');
    const touch=await browser.newPage({viewport:{width:390,height:1000},hasTouch:true,isMobile:true});
    await touch.goto(`${origin}/?count=4`);await touch.getByRole('button',{name:'Ghép ảnh',exact:true}).click();await ready(touch);
    await touch.getByRole('group',{name:'Bản xem trước ảnh ghép'}).scrollIntoViewIfNeeded();
    const a=await touch.getByRole('button',{name:'Ảnh 1',exact:true}).boundingBox(),b=await touch.getByRole('button',{name:'Ảnh 2',exact:true}).boundingBox();
    const cdp=await touch.context().newCDPSession(touch),start={x:a.x+a.width/2,y:a.y+a.height/2},end={x:b.x+b.width/2,y:b.y+b.height/2};
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
    await new Promise(resolve=>setTimeout(resolve,300));
    for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start.x+(end.x-start.x)*i/8,y:start.y+(end.y-start.y)*i/8}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.deepEqual((await order(touch)).slice(0,2),[keys[1],keys[0]],'long-press touch sorting');
    const afterLongPress=await order(touch);
    const current=await touch.getByRole('button',{name:'Ảnh 1',exact:true}).boundingBox();
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:current.x+20,y:current.y+60}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:current.x+20,y:current.y+10}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.deepEqual(await order(touch),afterLongPress,'a quick swipe does not sort');
    await touch.close();
    const cleanup=await browser.newPage();
    await cleanup.addInitScript(()=>{
      window.__liveCollageUrls=new Set();
      const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
      URL.createObjectURL=blob=>{const url=create(blob);window.__liveCollageUrls.add(url);return url};
      URL.revokeObjectURL=url=>{window.__liveCollageUrls.delete(url);revoke(url)};
    });
    await cleanup.goto(`${origin}/?count=4`);await cleanup.getByRole('button',{name:'Ghép ảnh',exact:true}).click();await ready(cleanup);
    assert.equal(await cleanup.evaluate(()=>window.__liveCollageUrls.size),4);
    await cleanup.getByRole('button',{name:'Đóng',exact:true}).click();
    assert.equal(await cleanup.evaluate(()=>window.__liveCollageUrls.size),0,'closing releases all bounded previews');await cleanup.close();
    assert.equal(calls.filter(call=>call.mode==='preview').length,0);assert.deepEqual(errors,[]);
    console.log('PASS local collage preview: mouse/touch/keyboard sorting, crop, original cache, 4/6/9, 320/390/1440, EXIF/browser-Sharp parity, export, scope and failures.');
  } finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
