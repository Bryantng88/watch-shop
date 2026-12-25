/* eslint-disable @typescript-eslint/no-require-imports -- Real PersonalWorkClient with isolated synthetic server actions. */
const fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
(async()=>{
 const root=path.resolve(__dirname,'..'),built=await require('./smoke-work-responsive-ui.cjs').buildFixture({realDialogs:true,shellHeading:true});
 const foundation={exports:{}};new Function('module','exports',require('esbuild').buildSync({entryPoints:[path.join(root,'src/domains/shared/ui/admin-design-contract/admin-ui.foundation.ts')],bundle:true,format:'cjs',write:false}).outputFiles[0].text)(foundation,foundation.exports);
 const dark=foundation.exports.ADMIN_DARK_COLORS;
 const css=(await require('postcss')([require('tailwindcss')({content:[path.join(root,'src/**/*.{ts,tsx}')],corePlugins:{preflight:true}})]).process(await fs.readFile(path.join(root,'src/app/globals.css'),'utf8'),{from:path.join(root,'src/app/globals.css')})).css;
 const server=http.createServer((req,res)=>{
  if(req.url==='/app.js'){res.setHeader('content-type','text/javascript');return res.end(built.js)}
  if(req.url.startsWith('/api/')){res.setHeader('content-type','application/json');return res.end(JSON.stringify({items:[],total:0,canEdit:false,limit:20}))}
  const theme=new URL(req.url,'http://fixture').searchParams.get('theme')||'simple';
  res.setHeader('content-type','text/html;charset=utf-8');res.end(`<meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}\n${built.css}body{margin:0;font-family:Arial,sans-serif}</style><div id="root"></div><script>document.documentElement.dataset.adminAppearance=${JSON.stringify(theme)};if(${JSON.stringify(theme)}==='dark')for(const[k,v]of Object.entries(${JSON.stringify(dark)}))document.documentElement.style.setProperty('--admin-color-'+k,v);</script><script src="/app.js"></script>`);
 });
 await new Promise(r=>server.listen(Number(process.env.WORK_CHROME_PREVIEW_PORT||0),'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 if(process.env.WORK_CHROME_PREVIEW_PORT){console.log(origin+'/?full=1&section=work');return;}
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const width of [320,390,768,1024,1440])for(const theme of ['simple','dark']){
   await page.setViewportSize({width,height:900});await page.goto(origin+'/?full=1&section=work&theme='+theme);
   const header=page.locator('[data-workspace-header]');await header.waitFor();
   assert.equal(await header.locator('[data-system-icon]').getAttribute('data-system-icon'),'work');
   const view=page.getByRole('button',{name:'Hiển thị công việc',exact:true});const openTools=async()=>{if(!await page.locator('[data-work-toolbar]').isVisible())await header.getByRole('button',{name:/^(Tìm kiếm và lọc|Bộ lọc và thao tác)$/}).click();};await openTools();
   if(width>760){
    assert.equal(Math.round((await header.boundingBox()).height),64,'Work header height');
    assert.equal(await header.evaluate(e=>getComputedStyle(e).borderBottomWidth),'1px');
    assert.equal(await header.getByRole('heading',{name:'Công việc',exact:true}).evaluate(e=>getComputedStyle(e).fontSize),'16px');
    const button=await view.boundingBox(),h=await header.boundingBox();assert(button.y>=h.y&&button.y+button.height<=900,'grouped controls stay in inline header or bounded disclosure');
   }else{assert.equal(await header.getByRole('heading',{name:'Công việc',exact:true}).evaluate(e=>getComputedStyle(e).fontSize),'20px');}
   if(width<=760){const tools=page.locator('[data-work-toolbar]');await tools.getByRole('combobox',{name:'Trạng thái công việc',exact:true}).selectOption('OVERDUE');await tools.getByRole('combobox',{name:'Phạm vi công việc',exact:true}).selectOption('MINE');await page.keyboard.press('Escape');await openTools();assert.equal(await tools.getByRole('combobox',{name:'Phạm vi công việc',exact:true}).inputValue(),'MINE');await page.keyboard.press('Escape');}else{
   await view.click();await page.getByRole('menuitem',{name:/^Quá hạn ·/}).click();await openTools();assert.match(await header.locator('[data-mobile-header-secondary]').innerText(),/Quá hạn/);
   await openTools();
   const filter=page.getByRole('button',{name:/^Bộ lọc công việc:/});await filter.click();
   const panel=page.getByRole('group',{name:'Bộ lọc công việc',exact:true});await panel.waitFor();
   const box=await panel.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width,'filter stays in viewport');
   await panel.getByRole('combobox',{name:'Phạm vi công việc',exact:true}).selectOption('MINE');
   await page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});assert.equal(await filter.getAttribute('aria-expanded'),'false');
   await openTools();await filter.click();assert.equal(await page.getByRole('group',{name:'Bộ lọc công việc',exact:true}).getByRole('combobox',{name:'Phạm vi công việc',exact:true}).inputValue(),'MINE');await page.keyboard.press('Escape');
   }
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'no overflow '+width);
   if(process.env.WORKSPACE_SCREENSHOT_DIR&&width===1440){await fs.mkdir(process.env.WORKSPACE_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.WORKSPACE_SCREENSHOT_DIR,'work-header-'+theme+'.png')});}
  }
  assert.deepEqual(errors,[]);console.log('PASS real PersonalWorkClient: 64px lined header, work identity, grouped view/filter actions, view selection, filter persistence, Escape, mobile panel, both themes at 320/390/768/1024/1440; no overflow');
 }finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1});
