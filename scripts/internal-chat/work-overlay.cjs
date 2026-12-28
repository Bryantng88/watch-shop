/* eslint-disable @typescript-eslint/no-require-imports -- Real Work/chat composition with synthetic work actions and HTTP ports. */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const {buildFixture}=require('../smoke-work-responsive-ui.cjs');
(async()=>{
 const root=path.resolve(__dirname,'../..'),out=path.join(root,'.generated/work-overlay');await fs.mkdir(out,{recursive:true});
 const built=await buildFixture();
 const foundation={exports:{}};
 require('node:vm').runInNewContext(require('typescript').transpileModule(await fs.readFile(path.join(root,'src/domains/shared/ui/admin-design-contract/admin-ui.foundation.ts'),'utf8'),{compilerOptions:{module:require('typescript').ModuleKind.CommonJS}}).outputText,{module:foundation,exports:foundation.exports});
 const globalCss=(await require('postcss')([require('tailwindcss')({...require(path.join(root,'tailwind.config.js')),content:[path.join(root,'src/**/*.{ts,tsx}') ]})]).process(await fs.readFile(path.join(root,'src/app/globals.css'),'utf8'),{from:path.join(root,'src/app/globals.css')})).css;
 const server=http.createServer((req,res)=>{
  if(req.url==='/app.js'){res.setHeader('Content-Type','text/javascript');return res.end(built.js);}
  if(req.url.startsWith('/api/')){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({items:[],canEdit:false,limit:20}));}
  res.setHeader('Content-Type','text/html;charset=utf-8');res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+globalCss+'\n'+built.css+'\nbody{margin:0}#root{height:100dvh}</style><div id="root"></div><script src="/app.js"></script>');
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
  const origin='http://127.0.0.1:'+server.address().port;
  for(const width of [1200,1440,1920,768,390])for(const theme of ['simple','dark']){
   const page=await browser.newPage({viewport:{width,height:900},isMobile:width<761,hasTouch:width<761}),errors=[];page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(({theme,dark})=>{document.addEventListener('DOMContentLoaded',()=>{document.documentElement.dataset.adminAppearance=theme;if(theme==='dark')for(const [key,value] of Object.entries(dark))document.documentElement.style.setProperty('--admin-color-'+key,value);});},{theme,dark:foundation.exports.ADMIN_DARK_COLORS});
   await page.goto(origin+'/?full=1&section=work');
   const work=page.locator('[data-chat-pane="work"]'),row=work.locator('[data-work-row="item-29"]');await row.waitFor();
   const separator=page.getByRole('separator',{name:'Điều chỉnh độ rộng công việc',exact:true});let seam=null;const seams=[];
   if(width>=1200){
    await separator.waitFor();const previous=Number(await separator.getAttribute('aria-valuenow'));
    await separator.focus();await separator.press('ArrowLeft');await page.waitForFunction(value=>Number(document.querySelector('[aria-label="Điều chỉnh độ rộng công việc"]').getAttribute('aria-valuenow'))>value,previous);
    const r=await separator.boundingBox();await page.mouse.move(r.x+r.width/2,r.y+80);await page.mouse.down();await page.mouse.move(r.x+r.width/2-30,r.y+80);await page.mouse.up();
    const current=Number(await separator.getAttribute('aria-valuenow'));assert(current>previous,'drag and keyboard resizing remain usable');
    assert.equal(await page.evaluate(()=>Number(localStorage.getItem('admin:chat:work-width:v1'))),current,'resize persistence retained');
    seam=await separator.boundingBox();
    seams.push(seam,await page.getByRole('separator',{name:'Điều chỉnh độ rộng danh sách hội thoại',exact:true}).boundingBox());
   }
   await row.getByRole('button',{name:/^Mở CV-29:/}).click();const dialog=page.getByRole('dialog');await dialog.waitFor();
   if(width===1200&&theme==='simple')await page.screenshot({path:path.join(out,process.env.CHAT_OVERLAY_BASELINE?'before.png':'desktop.png')});
   for(const divider of seams){
    const x=divider.x+divider.width/2;
    for(const y of [50,450,750])assert.equal(await page.evaluate(({x,y})=>Boolean(document.elementFromPoint(x,y)?.closest('[role="separator"]')),{x,y}),false,'background divider must stay below modal and backdrop');
    const box=await dialog.boundingBox();if(x>box.x&&x<box.x+box.width)assert(await dialog.evaluate((element,{x,y})=>element.contains(document.elementFromPoint(x,y)),{x,y:box.y+box.height/2}),'modal fields retain pointer access where the seam crosses');
   }
   if(!seam)assert.equal(await separator.isVisible(),false,'compact/phone have no resize seam');
   const note=dialog.getByPlaceholder('Ghi lại kết quả, vấn đề hoặc bước tiếp theo...');await note.fill('Kiểm tra lớp hiển thị');assert.equal(await note.inputValue(),'Kiểm tra lớp hiển thị');await note.fill('');
   await dialog.getByRole('button',{name:'Đóng',exact:true}).click();await dialog.waitFor({state:'hidden'});
   if(seam){await separator.focus();const current=Number(await separator.getAttribute('aria-valuenow'));await separator.press('ArrowRight');await page.waitForFunction(value=>Number(document.querySelector('[aria-label="Điều chỉnh độ rộng công việc"]').getAttribute('aria-valuenow'))<value,current);}
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow');assert.deepEqual(errors,[]);await page.close();
  }
  console.log('PASS real Work/chat modal above both resize seams and backdrop; editable update/close; keyboard/drag/persistence before and after closing; 390/768/1200/1440/1920px, Simple/Midnight. Synthetic work/HTTP ports.');
 }finally{if(browser)await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
})().catch(error=>{console.error(error);process.exitCode=1;});
