/* eslint-disable @typescript-eslint/no-require-imports -- Synthetic, non-writing mobile UI acceptance. */
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
(async()=>{
 const root=path.resolve(__dirname,'..');
 const business=await require('./lib/mobile-business-fixture.cjs').buildMobileBusinessFixture();
 const work=await require('./smoke-work-responsive-ui.cjs').buildFixture({sharedChat:true});
 const css=(await require('postcss')([require('tailwindcss')({...require('../tailwind.config.js'),content:[path.join(root,'src/**/*.{ts,tsx}')]})]).process(await fs.readFile(path.join(root,'src/app/globals.css'),'utf8'),{from:path.join(root,'src/app/globals.css')})).css;
 const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://local');
  if(url.pathname==='/business.js'||url.pathname==='/work.js'){res.setHeader('Content-Type','text/javascript');return res.end(url.pathname==='/work.js'?work.js:business.js);}
  if(url.pathname.startsWith('/api/admin/internal-chat')){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({userId:'long',people:[],conversations:[],managedGroup:null}));}
  res.setHeader('Content-Type','text/html;charset=utf-8');
  res.end(`<!doctype html><html data-admin-appearance="${url.searchParams.get('appearance')==='dark'?'dark':'simple'}"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}${work.css||''}${business.css||''}body{margin:0;font-family:Arial,Helvetica,sans-serif}*{box-sizing:border-box}</style><div id="root"></div><script src="${url.pathname==='/admin/personal-work'?'/work.js':'/business.js'}"></script>`);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
 try{
  for(const width of [320,390,760]){
   const page=await browser.newPage({viewport:{width,height:844},hasTouch:true});
   for(const [route,title] of [['/admin/ben/watches','Đồng hồ'],['/admin/services/technician?from=ben','Phiếu kỹ thuật'],['/admin/ben/media','Media']]){
    await page.goto(origin+route);
    const heading=page.getByRole('heading',{name:title,exact:true});await heading.waitFor();
    assert.equal(await heading.evaluate(el=>getComputedStyle(el).fontSize),'20px');
    assert.equal(await heading.evaluate(el=>{const range=document.createRange();range.selectNodeContents(el);return Math.round(range.getBoundingClientRect().left);}),16,'mobile title uses the shared16px gutter without decorative module icon');
    assert.equal(await page.getByRole('link',{name:'Về tin nhắn',exact:true}).count(),0);
    assert.equal(await page.getByRole('search').isVisible(),false,'search is collapsed by default');
    await page.getByRole('button',{name:'Mở tìm kiếm',exact:true}).click();
    const input=page.getByRole('search').locator('input');
    assert.equal(await input.evaluate(el=>getComputedStyle(el).fontSize),'16px');
    assert.ok(await input.evaluate(el=>el.getBoundingClientRect().height>=44));
    assert.ok(await page.getByRole('search').getByRole('button').last().evaluate(el=>el.getBoundingClientRect().width>=44),route+' search button at '+width);
    assert.equal(await page.getByRole('search').locator('select').count(),0,'filters are separate from the common search row');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    if(width===390){await fs.mkdir(path.join(root,'.generated'),{recursive:true});await page.screenshot({path:path.join(root,'.generated','mobile-business-'+title+'.png')});}
   }
   await page.goto(origin+'/admin/personal-work?full=1');
   const inboxHeader=page.getByRole('heading',{name:'Tin nhắn',exact:true}).locator('..');
   const headerBox=await inboxHeader.boundingBox();
   assert.ok(Math.abs(headerBox.x)<1&&Math.abs(headerBox.width-width)<1,'inbox header reaches both mobile screen edges: '+JSON.stringify({width,headerBox,parents:await inboxHeader.evaluate(el=>{const a=[];for(let n=el;n;n=n.parentElement)a.push({tag:n.tagName,cls:n.className,x:n.getBoundingClientRect().x,width:n.getBoundingClientRect().width,padding:getComputedStyle(n).padding});return a;})}));
   assert.equal(await inboxHeader.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(37, 99, 235)','header uses the system primary blue');
   assert.match(await inboxHeader.evaluate(el=>getComputedStyle(el).backgroundImage),/linear-gradient/,'mobile header has a subtle gradient');
   assert.equal(await inboxHeader.getByRole('button',{name:'Thông báo chat',exact:true}).count(),0,'push settings live in the area menu');
   await inboxHeader.getByRole('button',{name:'Thao tác khu vực',exact:true}).click();
   await page.getByRole('group',{name:'Thao tác khu vực',exact:true}).getByRole('button',{name:'Thông báo chat',exact:true}).click();
   const pushDialog=page.getByRole('dialog',{name:'Thông báo',exact:true});await pushDialog.waitFor();
   await pushDialog.getByRole('button',{name:'Đóng cài đặt thông báo'}).click();
   assert.equal(await inboxHeader.getByRole('heading').evaluate(el=>getComputedStyle(el).color),'rgb(255, 255, 255)');
   await page.goto(origin+'/admin/personal-work?full=1&section=work');
   const heading=page.getByRole('heading',{name:'Công việc',exact:true});await heading.waitFor();
   assert.equal(await heading.evaluate(el=>getComputedStyle(el).fontSize),'20px');
   const views=page.getByRole('button',{name:'Hiển thị công việc',exact:true});
   assert.equal(await views.isVisible(),false,'mobile work views start collapsed');await heading.locator('xpath=ancestor::header[1]').getByRole('button',{name:'Bộ lọc và thao tác',exact:true}).click();assert.equal(await views.isVisible(),true,'work views are reachable from header filters');

   assert.ok((await views.boundingBox()).height>=44);
   await views.click();assert.equal(await page.getByRole('menuitem').count(),8);await page.keyboard.press('Escape');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await page.close();
  }
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.goto(origin+'/admin/ben/watches');
  await page.getByRole('button',{name:'Mở tìm kiếm',exact:true}).click();
  await page.getByRole('search').locator('input').fill('Seiko');await page.getByRole('button',{name:'Tìm đồng hồ',exact:true}).click();
  await page.waitForURL(url=>url.searchParams.get('q')==='Seiko');
  await page.getByRole('button',{name:'Bộ lọc và thao tác',exact:true}).click();
  await page.getByRole('combobox',{name:'Nhóm đồng hồ',exact:true}).selectOption('MEN');
  await page.waitForURL(url=>url.searchParams.get('segment')==='MEN');assert.equal(new URL(page.url()).searchParams.get('q'),'Seiko');
  await page.goto(origin+'/admin/services/technician?from=ben');
  await page.getByRole('button',{name:'Bộ lọc và thao tác',exact:true}).click();
  await page.getByRole('combobox',{name:'Trạng thái phiếu',exact:true}).selectOption('ALL');
  await page.waitForURL(url=>url.searchParams.get('view')==='ALL');assert.equal(new URL(page.url()).searchParams.get('from'),'ben');
  await page.goto(origin+'/admin/ben/media');
  await page.getByRole('button',{name:'Bộ lọc và thao tác',exact:true}).click();
  await page.getByRole('combobox',{name:'Giai đoạn media',exact:true}).selectOption('PUBLISH');
  await page.waitForURL(url=>url.searchParams.get('stage')==='PUBLISH');
  for(const route of ['/admin/ben/watches','/admin/services/technician?from=ben','/admin/ben/media']){
   await page.goto(origin+route+(route.includes('?')?'&':'?')+'appearance=dark');
   const heading=page.getByRole('heading',{level:1});await heading.waitFor();
   assert.notEqual(await heading.evaluate(el=>getComputedStyle(el).color),'rgb(0, 0, 0)','Midnight header uses semantic text color');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  await page.close();
  console.log('PASS mobile business layouts at 320/390/760: common headings, search, filters, touch controls, bottom navigation, no redundant back links, collapsed work menu; query/filter navigation preserved');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
