/* eslint-disable @typescript-eslint/no-require-imports -- Exercise the real Media editor with synthetic storage and processing ports. */
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const esbuild = require('esbuild');
const sharp = require('sharp');
const root = path.resolve(__dirname, '..');
(async () => {
  const built = await esbuild.build({stdin: {contents: `import React,{useState} from 'react';import{createRoot}from'react-dom/client';import{AdminButtonProvider}from'@/domains/shared/ui/admin-design-contract/AdminButton';import Editor from './src/domains/media/client/SharpMediaDialog';const images=[{key:'one.jpg',name:'Ảnh một'},{key:'two.jpg',name:'Ảnh hai'}];function App(){const[open,setOpen]=useState(true);return <AdminButtonProvider><button onClick={()=>setOpen(true)}>Mở Media</button><Editor open={open} processUrl={location.search.includes('post=1')?'/api/admin/media-posts/fixture/sharp':'/api/admin/watches/fixture/gallery/sharp'} images={images} onClose={()=>setOpen(false)} onBeforeApply={async replacements=>{window.__before=[...replacements.keys()]}} onApply={replacements=>{window.__applied=[...replacements.entries()]}}/></AdminButtonProvider>}createRoot(document.getElementById('root')).render(<App/>);`,resolveDir: root,loader:'tsx'},bundle:true,jsx:'automatic',format:'iife',write:false,outdir:'/tmp/sharp-media-ui',plugins:[{name:'ports',setup(b){
    b.onResolve({filter:/^@\/lib\/media-profile$/},()=>({path:'preview',namespace:'port'}));
    b.onLoad({filter:/.*/,namespace:'port'},()=>({contents:`export const resolveMediaPreviewSrc=key=>key?'/image?key='+encodeURIComponent(key):null`,loader:'js'}));
    b.onResolve({filter:/^@\//},a=>({path:['.ts','.tsx','/index.ts'].map(ext=>path.join(root,'src',a.path.slice(2))+ext).find(file=>fs.existsSync(file))}));
  }}]});
  const code=built.outputFiles.find(f=>f.path.endsWith('.js')).text;
  const css=(process.env.COVER_EDITOR_GLOBAL_CSS?fs.readFileSync(process.env.COVER_EDITOR_GLOBAL_CSS,'utf8'):'')+'\n'+built.outputFiles.filter(f=>f.path.endsWith('.css')).map(f=>f.text).join('\n');
  const image=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="640"><rect width="480" height="640" fill="#f4eee4"/><rect x="204" y="52" width="72" height="536" rx="18" fill="#795749"/><circle cx="240" cy="320" r="116" fill="#aab0b6"/><circle cx="240" cy="320" r="103" fill="#fdfbf5" stroke="#727980" stroke-width="5"/><path d="M240 320V244M240 320L286 347" stroke="#273445" stroke-width="7" stroke-linecap="round"/></svg>')).png().toBuffer();
  const writes=[];let concurrent=0,peak=0,failKey=null;
  const server=http.createServer(async(req,res)=>{
    if(req.url.startsWith('/image')){res.setHeader('content-type','image/png');return res.end(image);}
    if(req.method==='POST'){
      let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);
      if(req.url.endsWith('/preview')){res.setHeader('content-type','image/png');return res.end(image);}
      writes.push(body);concurrent++;peak=Math.max(peak,concurrent);await new Promise(resolve=>setTimeout(resolve,120));concurrent--;
      res.setHeader('content-type','application/json');if(body.storageKey===failKey){res.statusCode=500;return res.end(JSON.stringify({error:'Fixture: thử lại ảnh'}));}
      return res.end(JSON.stringify({data:{storageKey:'sharp-'+body.storageKey,sourceStorageKey:body.storageKey,cached:false}}));
    }
    res.setHeader('content-type','text/html;charset=utf-8');res.end('<!doctype html><html lang="vi"><meta name="viewport" content="width=device-width"><style>body{margin:0}*{box-sizing:border-box}'+css+'</style><div id="root"></div><script>'+code+'</script></html>');
  });
  await new Promise(resolve=>server.listen(Number(process.env.MEDIA_PREVIEW_PORT||0),'127.0.0.1',resolve));
  if(process.env.MEDIA_EDITOR_PREVIEW){console.log('MEDIA_EDITOR_PREVIEW http://127.0.0.1:'+server.address().port);return;}
  let browser;
  try{
    const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
    for(const width of [320,390,768,1440]){
      writes.length=0;peak=0;failKey=null;await page.setViewportSize({width,height:1000});await page.goto('http://127.0.0.1:'+server.address().port);
      const dialog=page.getByRole('dialog',{name:'Xử lý Sharp cho Gallery',exact:true});await dialog.waitFor();
      await dialog.getByRole('button',{name:'Ảnh đang chỉnh',exact:true}).click();
      await dialog.getByRole('slider',{name:'Độ sáng toàn ảnh',exact:true}).fill('12');
      await dialog.getByRole('combobox',{name:'Tỉ lệ crop',exact:true}).selectOption('portrait');
      await dialog.getByRole('button',{name:'Lấy vùng trên trái',exact:true}).click();
      await dialog.getByText('Màu dial · thử nghiệm',{exact:true}).click();
      await dialog.getByRole('checkbox',{name:'Bật chỉnh màu dial',exact:true}).check();
      await dialog.getByRole('slider',{name:'Tâm ngang',exact:true}).fill('32');
      await dialog.getByRole('button',{name:'Chỉnh ảnh 2: Ảnh hai',exact:true}).click();
      assert.equal(await dialog.getByRole('checkbox',{name:'Bật chỉnh màu dial',exact:true}).isChecked(),false,'dial mask is private to image');
      assert.equal(await dialog.getByRole('slider',{name:'Độ sáng toàn ảnh',exact:true}).inputValue(),'0');
      await dialog.getByRole('button',{name:'Chỉnh ảnh 1: Ảnh một',exact:true}).click();
      assert.equal(await dialog.getByRole('slider',{name:'Độ sáng toàn ảnh',exact:true}).inputValue(),'12');
      await dialog.getByRole('button',{name:'Xử lý 2 ảnh đã chọn',exact:true}).click();
      await dialog.getByRole('button',{name:'Áp dụng vào Gallery',exact:true}).waitFor();
      await page.waitForFunction(()=>document.querySelector('dialog button[data-admin-button="primary"]')?.disabled===false);
      assert.equal(peak,1,'batch remains sequential');assert.equal(writes.length,2);assert.equal(writes[0].preset.brightness,12);assert.equal(writes[0].preset.cropAspect,'portrait');assert.equal(writes[0].preset.cropOffsetX,-100);assert.equal(writes[0].preset.cropOffsetY,-100);assert.equal(writes[1].preset.brightness,0);assert.equal(writes[0].preset.dialColor.x,32);assert.equal(writes[1].preset.dialColor,undefined);
      assert.equal(await page.evaluate(()=>window.__applied),undefined,'processing cannot apply replacements');
      await dialog.getByRole('button',{name:'Xem lớn ảnh 1',exact:true}).click();const large=page.getByRole('dialog',{name:'Ảnh một',exact:true});await large.waitFor();await large.getByRole('button',{name:'Phóng lớn',exact:true}).click();await large.getByRole('button',{name:'125%',exact:true}).waitFor();await page.keyboard.press('Escape');await large.waitFor({state:'detached'});await dialog.waitFor();
      assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'dialog does not overflow '+width);
      await dialog.getByRole('button',{name:'Áp dụng vào Gallery',exact:true}).click();await dialog.waitFor({state:'detached'});
      assert.deepEqual(await page.evaluate(()=>window.__before),['one.jpg','two.jpg']);assert.equal((await page.evaluate(()=>window.__applied)).length,2);
    }
    await page.reload();const dialog=page.getByRole('dialog',{name:'Xử lý Sharp cho Gallery',exact:true});await dialog.waitFor();
    await dialog.getByText('Màu dial · thử nghiệm',{exact:true}).click();
    await dialog.getByRole('checkbox',{name:'Bật chỉnh màu dial',exact:true}).check();
    const mask=dialog.getByLabel('Vùng mặt số đã chọn',{exact:true});await mask.waitFor();await page.waitForFunction(()=>document.querySelector('svg[aria-label="Vùng mặt số đã chọn"]')?.style.cursor==='crosshair');
    const rect=await mask.boundingBox();assert.ok(Math.abs(rect.width/rect.height-.75)<.01,'ellipse overlay matches contained image, not letterboxed stage');
    await mask.click({position:{x:rect.width*.25,y:rect.height*.75}});
    assert.ok(Math.abs(Number(await dialog.getByRole('slider',{name:'Tâm ngang',exact:true}).inputValue())-25)<1);
    assert.ok(Math.abs(Number(await dialog.getByRole('slider',{name:'Tâm dọc',exact:true}).inputValue())-75)<1);
    await dialog.getByRole('slider',{name:'Độ sáng toàn ảnh',exact:true}).fill('5');
    await dialog.getByRole('button',{name:'Chỉnh ảnh 2: Ảnh hai',exact:true}).click();
    assert.equal(await dialog.getByRole('checkbox',{name:'Bật chỉnh màu dial',exact:true}).isChecked(),false,'batch tone updates never copy another image mask');
    await dialog.getByRole('button',{name:'Chỉnh ảnh 1: Ảnh một',exact:true}).click();
    assert.equal(await dialog.getByRole('checkbox',{name:'Bật chỉnh màu dial',exact:true}).isChecked(),true);
    await dialog.getByRole('slider',{name:'Xoay',exact:true}).fill('90');
    assert.equal(await dialog.getByRole('checkbox',{name:'Bật chỉnh màu dial',exact:true}).isChecked(),false,'geometry changes invalidate the mask');
    await page.reload();await dialog.waitFor();
    await dialog.getByRole('button',{name:'Tăng sáng 15%',exact:true}).click();await dialog.getByRole('button',{name:'Chỉnh ảnh 2: Ảnh hai',exact:true}).click();assert.equal(await dialog.getByRole('slider',{name:'Độ sáng toàn ảnh',exact:true}).inputValue(),'15');
    await dialog.getByRole('button',{name:'Đặt lại',exact:true}).click();assert.equal(await dialog.getByRole('slider',{name:'Chi tiết kim loại',exact:true}).inputValue(),'6');
    failKey='two.jpg';await dialog.getByRole('button',{name:'Xử lý 2 ảnh đã chọn',exact:true}).click();await dialog.getByRole('button',{name:'Thử lại',exact:true}).waitFor();failKey=null;await dialog.getByRole('button',{name:'Thử lại',exact:true}).click();await dialog.getByRole('button',{name:'Thử lại',exact:true}).waitFor({state:'detached'});
    await page.goto('http://127.0.0.1:'+server.address().port+'/?post=1');await dialog.waitFor();await dialog.getByText('Xem trước nhanh là mô phỏng.',{exact:false}).waitFor();await dialog.getByRole('button',{name:'Tạo preview ảnh này',exact:true}).click();await page.waitForFunction(()=>document.querySelector('dialog button[data-admin-button="primary"]')?.disabled===false);assert.equal(writes.at(-1).storageKey,'one.jpg');
    await page.reload();await dialog.waitFor();writes.length=0;await dialog.getByRole('checkbox',{name:'Chọn ảnh 1',exact:true}).uncheck();await dialog.getByRole('button',{name:'Xử lý 1 ảnh đã chọn',exact:true}).click();await page.waitForFunction(()=>document.querySelector('dialog button[data-admin-button="primary"]')?.disabled===false);assert.equal(writes.length,1);assert.equal(writes[0].storageKey,'two.jpg');await dialog.getByRole('button',{name:'Tạo preview ảnh này',exact:true}).click();await page.waitForFunction(()=>document.querySelector('dialog button[data-admin-button="primary"]')?.disabled===false);assert.equal(writes.at(-1).storageKey,'one.jpg','explicit active preview may process an unchecked image');
    assert.deepEqual(errors,[]);console.log('PASS Sharp Media editor: responsive dialog, per-image/batch settings, crop payload, sequential processing, retry, large preview and explicit apply hooks.');
  }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
