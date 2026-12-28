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
    if(mobile){assert((await title.innerText()).startsWith(owner+' - '),'visible creator prefix matches the owner, including another assignee');const box=await row.boundingBox();
     if(index){const geometry=await row.evaluate(e=>{const rect=selector=>e.querySelector(selector).getBoundingClientRect(),body=rect('[class*=body]'),p=rect('[role=progressbar]'),avatar=rect('[class*=mobileIdentity]'),headline=rect('[data-work-headline]');return {p:{x:p.x,w:p.width,y:p.y,h:p.height},center:body.y+body.height/2,avatarCenter:avatar.y+avatar.height/2,headlineRight:headline.right,titleHeight:headline.height};});assert(Math.abs(geometry.p.y+geometry.p.h/2-geometry.center)<1,'progress centered against title and metadata');assert(Math.abs(geometry.avatarCenter-geometry.center)<1,'creator avatar shares the row center');assert(geometry.p.x>=geometry.headlineRight-1,'progress has its own trailing column');assert(geometry.titleHeight<=44,'two-line title bound');}
     assert(box.width<=width,'row fits viewport');
    }else{assert((await title.innerText()).startsWith(owner+' - '),'desktop also shows creator prefix');assert(await row.locator('[class*=mobileIdentity]').isVisible(),'desktop creator identity');}
   }
   if(width===1440){const share=page.locator('[data-work-row="layout-0"]').getByRole('button',{name:'Chia sẻ CV-95: Long',exact:true});assert.equal(await share.locator('svg').count(),1);assert.equal(await share.locator('img').count(),0,'sharing uses an icon rather than another creator photo');await share.click();const popup=page.getByRole('group',{name:'Thông tin thêm CV-95',exact:true});await popup.getByText('Nam',{exact:true}).waitFor();await page.keyboard.press('Escape');}
   if(width===1440)await page.screenshot({path:path.join(out,theme+'-desktop.png')});
   if(mobile){const shared=await page.locator('[data-work-row="layout-0"]').getByRole('button',{name:'Chia sẻ CV-95: Long',exact:true}).boundingBox();assert(shared.width>=44&&shared.height>=44,'sharing icon retains a touch target');}
   if(mobile){
    const row=page.locator('[data-work-row="layout-3"]'),schedule=row.getByRole('button',{name:/^Lịch CV-98:/}),update=row.getByRole('button',{name:/^Có cập nhật:/});
    for(const button of [schedule,update]){const b=await button.boundingBox();assert(b.width>=44&&b.height>=44,'compact metadata retains 44px touch targets');}
    const gaps=await row.evaluate(e=>{const schedule=e.querySelector('[aria-label^="Lịch CV-98:"]'),text=[...schedule.childNodes].find(n=>n.nodeType===Node.TEXT_NODE&&n.textContent.trim()),r=document.createRange();r.selectNodeContents(text);const time=r.getBoundingClientRect(),update=e.querySelector('[aria-label^="Có cập nhật:"] svg').getBoundingClientRect(),file=e.querySelector('[aria-label="3 tệp đính kèm"] svg').getBoundingClientRect();return {timeToUpdate:update.x-time.right,updateToFile:file.x-update.right};});assert(gaps.timeToUpdate<=28&&gaps.updateToFile<=32,'metadata icons stay compact: '+JSON.stringify(gaps));
    if(width===390){await page.mouse.move(0,890);await page.screenshot({path:path.join(out,theme+'-mobile.png')});}
    await schedule.tap();await page.getByText('Lịch công việc',{exact:true}).waitFor();await page.keyboard.press('Escape');await update.tap();await page.getByRole('tooltip').waitFor();await page.keyboard.press('Escape');
   }
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal page overflow');assert.deepEqual(errors,[]);await page.close();
  }
  console.log('PASS mobile creator prefixes, centered progress/avatar, compact icons with 44px targets, long titles/counts and schedule/update popovers; desktop creator prefix/identity; 320/390/405/760/1440px, Simple/Midnight. Synthetic fixtures.');
 }finally{if(browser)await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
})().catch(error=>{console.error(error);process.exitCode=1;});
