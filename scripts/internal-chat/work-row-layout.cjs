/* eslint-disable @typescript-eslint/no-require-imports -- Real Work rows, synthetic records/HTTP and no live writes. */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const {buildFixture}=require('../smoke-work-responsive-ui.cjs');
(async()=>{
 const root=path.resolve(__dirname,'../..'),out=path.join(root,'.generated/work-row-layout');await fs.mkdir(out,{recursive:true});
 const built=await buildFixture(),palette={exports:{}};
 require('node:vm').runInNewContext(require('typescript').transpileModule(await fs.readFile(path.join(root,'src/domains/shared/ui/admin-design-contract/admin-ui.foundation.ts'),'utf8'),{compilerOptions:{module:require('typescript').ModuleKind.CommonJS}}).outputText,{module:palette,exports:palette.exports});
 const css=(await require('postcss')([require('tailwindcss')({...require(path.join(root,'tailwind.config.js')),content:[path.join(root,'src/**/*.{ts,tsx}')]})]).process(await fs.readFile(path.join(root,'src/app/globals.css'),'utf8'),{from:path.join(root,'src/app/globals.css')})).css;
 const server=http.createServer((req,res)=>{
  if(req.url==='/app.js'){res.setHeader('Content-Type','text/javascript');return res.end(built.js);}
  if(req.url.startsWith('/api/')){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({items:[],canEdit:false,limit:20}));}
  res.setHeader('Content-Type','text/html;charset=utf-8');res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'\n'+built.css+'\nbody{margin:0}#root{height:100dvh}</style><div id="root"></div><script src="/app.js"></script>');
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});const origin='http://127.0.0.1:'+server.address().port;
  for(const width of [320,390,405,760,1440])for(const theme of ['simple','dark']){
   const mobile=width<=760,page=await browser.newPage({viewport:{width,height:900},isMobile:mobile,hasTouch:mobile}),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(({theme,dark})=>document.addEventListener('DOMContentLoaded',()=>{document.documentElement.dataset.adminAppearance=theme;if(theme==='dark')for(const [key,value] of Object.entries(dark))document.documentElement.style.setProperty('--admin-color-'+key,value);}),{theme,dark:palette.exports.ADMIN_DARK_COLORS});
   await page.goto(origin+'/?full=1&section=work');await page.locator('[data-work-row]').first().waitFor();
   await page.evaluate(()=>{
    const data=window.__fixture,seed=data.items[0],vi=data.availableUsers.find(user=>user.id==='vi'),day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date()),due=day+'T23:59:00+07:00';
    const specs=[['mua khóa mã số cho nhà bên Quang Trung',seed.owner,0],['Thông báo nghỉ Tết Dương 31/12 - 1/1',vi,1],['Setup trưng bày Vintic nam',vi,1],['Setup quán cà phê CàLab',vi,14],['Công việc có tiêu đề rất dài cần được giữ rõ ràng trên điện thoại khi có tên người tạo và nhiều đầu việc',seed.owner,100]];
    window.__fixture={...data,items:specs.map(([title,owner,total],index)=>({...seed,id:'layout-'+index,personalWorkNumber:95+index,title,owner,assignee:seed.owner,targets:[],tags:['mẫu'],dueAt:due,scheduledEndAt:null,sharedWith:index===0?seed.sharedWith:[],attachmentCount:index===3?3:0,activities:index?[{...seed.activities[0],occurredAt:new Date(Date.now()-60000).toISOString()}]:[],checklist:Array.from({length:total},(_,i)=>({...seed.checklist[0],id:'step-'+i,isDone:index===3&&i<3})),progressMode:total?'CHECKLIST':'MANUAL',progressPercent:index===3?21:0}))};window.__renderFixture();
   });
   await page.locator('[data-work-row="layout-0"]').waitFor();
   for(const index of [0,1,3,4]){
    const row=page.locator('[data-work-row="layout-'+index+'"]'),owner=index===1||index===3?'Vi':'Long',title=row.locator('[class*=titleText]');
    if(mobile){assert(!(await title.innerText()).startsWith(owner+' - '),'title stays about work');assert.equal(await row.locator('[data-work-responsible]').innerText(),'Long');const box=await row.boundingBox();
     if(index){const geometry=await row.evaluate(e=>{const rect=selector=>e.querySelector(selector).getBoundingClientRect(),body=rect('[class*=body]'),p=rect('[role=progressbar]'),avatar=rect('[class*=mobileIdentity]'),headline=rect('[data-work-headline]');return {p:{x:p.x,w:p.width,y:p.y,h:p.height},center:body.y+body.height/2,avatarCenter:avatar.y+avatar.height/2,headlineRight:headline.right,titleHeight:headline.height};});assert(Math.abs(geometry.p.y+geometry.p.h/2-geometry.center)<1,'progress centered against title and metadata');assert(Math.abs(geometry.avatarCenter-geometry.center)<1,'creator avatar shares the row center');assert(geometry.p.x>=geometry.headlineRight-1,'progress has its own trailing column');assert(geometry.titleHeight<=44,'two-line title bound');}
     assert(box.width<=width,'row fits viewport');
    }else{assert(!(await title.innerText()).startsWith(owner+' - '),'desktop title stays about work');assert(await row.locator('[class*=mobileIdentity]').isVisible(),'desktop creator identity');}
   }
   const contextTrigger=page.locator('[data-work-row="layout-0"]').getByRole('button',{name:/^Ng\u01b0\u1eddi t\u1ea1o/});
   if(mobile){const target=await contextTrigger.boundingBox();assert(target.width>=44&&target.height>=44,'context keeps touch target');}
   await contextTrigger.click();const popup=page.getByRole('group',{name:/CV-95$/});await popup.getByText('Nam',{exact:true}).waitFor();await page.keyboard.press('Escape');
   const row=page.locator('[data-work-row="layout-3"]'),schedule=row.getByRole('button',{name:/^L\u1ecbch CV-98:/});
   await schedule.click();await page.getByText('L\u1ecbch c\u00f4ng vi\u1ec7c',{exact:true}).waitFor();await page.keyboard.press('Escape');
   await row.getByRole('button',{name:/^Ng\u01b0\u1eddi t\u1ea1o/}).click();const info=page.getByRole('group',{name:/CV-98$/});await info.waitFor();assert.match(await info.innerText(),/3 t\u1ec7p/);await page.keyboard.press('Escape');
   if(width===1440||width===390)await page.screenshot({path:path.join(out,theme+'-'+(mobile?'mobile':'desktop')+'.png')});
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal page overflow');assert.deepEqual(errors,[]);await page.close();
  }
  console.log('PASS work titles, centered progress/category icon, 44px context targets, supplementary update/files, schedule popovers and long titles; desktop/mobile; 320/390/405/760/1440px, Simple/Midnight. Synthetic fixtures.');
 }finally{if(browser)await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
})().catch(error=>{console.error(error);process.exitCode=1;});
