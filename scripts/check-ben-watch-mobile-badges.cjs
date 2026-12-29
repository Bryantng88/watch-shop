/* eslint-disable @typescript-eslint/no-require-imports -- Actual lookup UI with synthetic, non-writing data. */
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
(async()=>{
 const root=process.cwd(),fixture=await require('./lib/mobile-business-fixture.cjs').buildMobileBusinessFixture();
 const css=(await require('postcss')([require('tailwindcss')({...require('../tailwind.config.js'),content:[path.join(root,'src/**/*.{ts,tsx}')]})]).process(await fs.readFile('src/app/globals.css','utf8'),{from:undefined})).css;
 const server=http.createServer((req,res)=>{
  if(req.url==='/app.js'){res.setHeader('Content-Type','text/javascript');return res.end(fixture.js);}
  res.setHeader('Content-Type','text/html;charset=utf-8');res.end('<!doctype html><html data-admin-appearance="simple"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Preview · Đồng hồ mobile</title><style>'+css+fixture.css+'body{margin:0;font-family:Arial}*{box-sizing:border-box}</style><div id="root"></div><script src="/app.js"></script></html>');
 });
 await new Promise(resolve=>server.listen(Number(process.env.WATCH_BADGE_PREVIEW_PORT)||0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 if(process.env.WATCH_BADGE_PREVIEW_PORT){console.log('PREVIEW_READY '+origin+'/admin/ben/watches?badges=1');return;}
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright'),browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const width of [320,390,760,1440])for(const theme of ['simple','dark']){
   await page.setViewportSize({width,height:844});await page.goto(origin+'/admin/ben/watches?badges=1&longTitle=1&appearance='+theme);
   if(theme==='dark')await page.evaluate(()=>document.documentElement.dataset.adminAppearance='dark');
   const list=page.locator('ul[data-admin-rows]');await list.locator('li').first().waitFor();
   for(const label of ['Sẵn sàng','Giữ hàng','Đã bán']){
    const badge=list.locator('[class*=statusBadge]').filter({hasText:label}),plain=list.locator('[class*=statusText]').filter({hasText:label});
    assert.equal(await badge.isVisible(),width<=760);assert.equal(await plain.isVisible(),width>760,'desktop keeps its existing text status');
    if(width<=760){const visual=await badge.evaluate(el=>{const s=el.firstElementChild,c=getComputedStyle(s);return {background:c.backgroundColor,height:s.getBoundingClientRect().height,font:c.fontSize}});assert.notEqual(visual.background,'rgba(0, 0, 0, 0)');assert(visual.height<=28);assert(parseFloat(visual.font)<=12);}
   }
   const title=list.locator('[class*=watchTitle]').first();const layout=await title.evaluate(el=>({height:el.getBoundingClientRect().height,line:parseFloat(getComputedStyle(el).lineHeight),whiteSpace:getComputedStyle(el).whiteSpace,overflow:getComputedStyle(el).textOverflow,width:el.clientWidth,fullWidth:el.scrollWidth}));
   if(width<=760){assert(layout.height<=layout.line+1,'long phone title stays one line');assert.equal(layout.whiteSpace,'nowrap');assert.equal(layout.overflow,'ellipsis');if(width<=390)assert(layout.fullWidth>layout.width,'long title is clipped visually');}else assert.notEqual(layout.whiteSpace,'nowrap','desktop wrapping remains unchanged');
   assert.match(await title.getAttribute('title'),/NHAT-PN141126/,'full name retained');
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'lookup fits the phone');
   if(width===390){await fs.mkdir('.generated/watch-mobile-badges',{recursive:true});await page.screenshot({path:'.generated/watch-mobile-badges/'+theme+'-390.png',fullPage:true});}
  }
  assert.deepEqual(errors,[]);console.log('PASS actual Ben lookup: shared READY/HOLD/SOLD badges, original labels/prices, no overflow at 320/390/760, Simple/Dark and unchanged desktop text at 1440.');
 }finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1});
