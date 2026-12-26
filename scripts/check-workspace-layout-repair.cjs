/* eslint-disable @typescript-eslint/no-require-imports -- Real components with synthetic domain ports. */
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
async function fixture(){
 const root=path.resolve(__dirname,'..'),work=await require('./smoke-work-responsive-ui.cjs').buildFixture();
 const css=(await require('postcss')([require('tailwindcss')({...require('../tailwind.config.js'),content:[path.join(root,'src/**/*.{ts,tsx}')]})]).process(await fs.readFile(path.join(root,'src/app/globals.css'),'utf8'),{from:path.join(root,'src/app/globals.css')})).css+work.css+await fs.readFile(path.join(root,'src/domains/shared/ui/admin-design-contract/AdminAppearance.css'),'utf8');
 const m={exports:{}};new Function('exports',require('typescript').transpileModule(await fs.readFile(path.join(root,'src/domains/shared/ui/admin-design-contract/admin-ui.foundation.ts'),'utf8'),{compilerOptions:{module:1}}).outputText)(m.exports);
 const palettes={dark:m.exports.ADMIN_DARK_COLORS,simple:Object.fromEntries(Object.entries(m.exports.ADMIN_UI_FOUNDATION.colors).map(([k,v])=>[k,v.match(/,\s*([^,)]+)\)$/)?.[1]||v]))};
 return http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname==='/app.js'){res.setHeader('Content-Type','text/javascript');return res.end(work.js);}res.setHeader('Content-Type','text/html;charset=utf-8');const theme=u.searchParams.get('appearance')==='dark'?'dark':'simple';res.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}body{margin:0}</style><main><div id="root"></div></main><script>document.documentElement.dataset.adminAppearance=${JSON.stringify(theme)};for(const[k,v]of Object.entries(${JSON.stringify(palettes[theme])}))document.documentElement.style.setProperty('--admin-color-'+k,v)</script><script src="/app.js"></script>`);});
}
async function main(){
 const server=await fixture();await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});
 await fs.mkdir('.generated/layout-repair',{recursive:true});
 try{for(const width of [320,390,760,768,1024,1440,1920])for(const theme of ['simple','dark']){
  const page=await browser.newPage({viewport:{width,height:900},hasTouch:width<=760}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/admin/personal-work?full=1&section=work&appearance='+theme);
  const pane=page.getByLabel('Khu vực công việc',{exact:true}),heading=pane.getByRole('heading',{name:'Công việc',exact:true});await heading.waitFor();
  const toolbar=pane.locator('[data-work-toolbar]');if(width<=760){assert.equal(await toolbar.isVisible(),false,'mobile tools start collapsed');await heading.locator('xpath=ancestor::header[1]').getByRole('button',{name:'Bộ lọc và thao tác',exact:true}).click();}assert(await toolbar.isVisible(),'work tools are reachable from the header filter');
  if(width<=760){await toolbar.getByRole('combobox',{name:'Trạng thái công việc',exact:true}).selectOption('OVERDUE');await toolbar.getByRole('combobox',{name:'Phạm vi công việc',exact:true}).selectOption('MINE');await toolbar.getByRole('combobox',{name:'Loại công việc',exact:true}).selectOption('GENERAL');await page.keyboard.press('Escape');}else{
  const views=toolbar.getByRole('button',{name:'Hiển thị công việc',exact:true});await views.click();await page.getByRole('menuitem',{name:/^Quá hạn ·/}).click();
  if(width<=760)await heading.locator('xpath=ancestor::header[1]').getByRole('button',{name:'Bộ lọc và thao tác',exact:true}).click();assert.match(await pane.locator('[data-mobile-header-secondary]').first().innerText(),/Quá hạn/);
  await toolbar.getByRole('button',{name:/^Bộ lọc công việc:/}).click();const filters=page.getByRole('group',{name:'Bộ lọc công việc',exact:true});await filters.waitFor();
  await filters.getByLabel('Phạm vi công việc').selectOption('MINE');await filters.getByLabel('Loại công việc').selectOption('GENERAL');
  await page.keyboard.press('Escape');assert.equal(await filters.count(),0);
  }
  const menu=pane.getByRole('button',{name:'Thao tác khu vực',exact:true});if(width<=760){await page.getByRole('button',{name:'Tạo việc nhanh',exact:true}).click();}else{await menu.click();await page.getByRole('button',{name:'Tạo việc',exact:true}).click();}
  await page.getByRole('textbox',{name:'Tên công việc',exact:true}).waitFor();await page.getByRole('textbox',{name:'Tên công việc',exact:true}).fill('Bản nháp giữ khi kéo');
  const separators=page.getByRole('separator');
  if(width>760){
   const header=heading.locator('xpath=ancestor::header'),h=await header.boundingBox(),identity=header.locator('[data-workspace-icon]'),icon=await (await identity.isVisible()?identity:heading).boundingBox();assert.equal(Math.round(icon.x-h.x),20,'First visible Work identity retains20px inset from the divider');const action=await menu.boundingBox();assert(Math.round(h.x+h.width-action.x-action.width)>=20,'overflow action retains20px trailing inset');
   const compact=width<1000;
   if(compact){
    assert.equal(await separators.count(),0,'compact tablet has no inactive resize handles');
    assert.equal(await page.locator('[data-chat-pane="messages"]').isVisible(),false,'Work entry shows one compact content pane');
    await page.setViewportSize({width:1280,height:900});await page.waitForFunction(()=>document.querySelector('[data-chat-workspace]')?.dataset.chatLayout==='wide');
    assert.equal(await page.getByRole('textbox',{name:'Tên công việc',exact:true}).inputValue(),'Bản nháp giữ khi kéo','draft survives widening tablet for resize');
   }
   assert.equal(await separators.count(),2);for(const separator of await separators.all()){
    const before=Number(await separator.getAttribute('aria-valuenow'));await separator.focus();await separator.press((await separator.getAttribute('aria-label')).includes('danh sách')?'ArrowLeft':'ArrowRight');const after=Number(await separator.getAttribute('aria-valuenow'));assert.notEqual(after,before);
    const box=await separator.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+100);await page.mouse.down();await page.mouse.move(box.x+box.width/2-32,box.y+100);await page.mouse.up();
   }
   assert.equal(await page.getByRole('textbox',{name:'Tên công việc',exact:true}).inputValue(),'Bản nháp giữ khi kéo');
   const widths=await separators.evaluateAll(es=>es.map(e=>e.getAttribute('aria-valuenow')));await page.reload();await heading.waitFor();assert.deepEqual(await separators.evaluateAll(es=>es.map(e=>e.getAttribute('aria-valuenow'))),widths,'pane sizes survive reload');
   if(compact){await page.setViewportSize({width,height:900});await page.waitForFunction(()=>document.querySelector('[data-chat-workspace]')?.dataset.chatLayout==='compact');assert.equal(await separators.count(),0,'returning to tablet hides resize handles');}
  }else{
   for(const separator of await separators.all())assert.equal(await separator.isVisible(),false);
   const header=heading.locator('xpath=ancestor::header');const box=await header.boundingBox();assert(Math.abs(box.x)<1&&Math.abs(box.width-width)<1,'mobile header spans viewport');
   const title=await heading.boundingBox(),action=await header.getByRole("button",{name:"Mở tìm kiếm",exact:true}).boundingBox();assert(title.x+title.width<=action.x,'title and actions do not overlap');
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'no viewport overflow');assert.deepEqual(errors,[]);
  if([390,1440].includes(width))await page.screenshot({path:`.generated/layout-repair/work-${width}-${theme}.png`});await page.close();
 }
 console.log('PASS real Work filters/views/create, independent pane drag/keyboard/persistence and draft retention; mobile header/action geometry; 7 widths, both themes');
 }finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});module.exports={fixture};
