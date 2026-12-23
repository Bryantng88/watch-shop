/* eslint-disable @typescript-eslint/no-require-imports -- Real mobile chat regression with synthetic messages. */
const assert=require('node:assert/strict'),{createFixture}=require('../notification-conversation/fixture.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
(async()=>{
 const {server}=await createFixture();await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});
 try{for(const width of [320,390,760])for(const theme of ['simple','dark'])for(const windowMode of [false,true]){
  const page=await browser.newPage({viewport:{width,height:844},hasTouch:true});
  await page.goto('http://127.0.0.1:'+server.address().port+'/?theme='+theme+(windowMode?'&window=1':''));
  const row=page.getByRole('button',{name:'Nhắn riêng với Đạt',exact:true});await row.waitFor();
  const box=await row.boundingBox();await page.mouse.move(box.x+20,box.y+20);await page.mouse.down();
  assert.equal(await row.getAttribute('data-mobile-pressed'),'true','row acknowledges pointer down');
  assert.equal(await row.evaluate(e=>getComputedStyle(e).boxShadow),'none','chat row has no old left stripe');
  await page.mouse.up();await page.getByRole('textbox',{name:'Nội dung tin nhắn',exact:true}).waitFor();
  assert.equal(await page.locator('[data-mobile-touch-feedback]').count(),0,'old roster card never floats over the thread');
  const input=page.getByRole('textbox',{name:'Nội dung tin nhắn',exact:true});
  const gutter=async()=>{
   const bubble=page.locator('article[data-own=true] > [class*=messageBody]').last();await bubble.waitFor();
   const {b,thread,css}=await bubble.evaluate(e=>{const a=e.closest('article'),p=a.parentElement;return {b:e.getBoundingClientRect().toJSON(),thread:e.closest('[aria-label="Chat nội bộ"]').getBoundingClientRect().toJSON(),css:{article:a.getBoundingClientRect().toJSON(),messages:p.getBoundingClientRect().toJSON(),padding:getComputedStyle(p).padding,overflow:p.scrollWidth,client:p.clientWidth}};});
   assert(thread.x+thread.width-b.x-b.width>=15.5,'sent bubble retains16px right gutter '+JSON.stringify({width,theme,windowMode,b,thread,css}));
   assert(b.x>=thread.x+15.5,'long sent bubbles retain left reading gutter');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  };
  await gutter();await input.focus();await page.setViewportSize({width,height:460});await gutter();
  await page.evaluate(()=>{Object.defineProperty(visualViewport,'height',{value:420,configurable:true});visualViewport.dispatchEvent(new Event('resize'));});await gutter();
  await input.fill('Tin nhắn dài để kiểm tra lề bên phải khi bàn phím đang mở trên điện thoại.');
  await page.getByRole('button',{name:'Gửi tin nhắn',exact:true}).click();await page.getByText('Tin nhắn dài để kiểm tra lề bên phải khi bàn phím đang mở trên điện thoại.',{exact:true}).last().waitFor();await gutter();
  await page.close();
 }
 console.log('PASS mobile chat:16px sent-bubble gutters with keyboard/visualViewport, short/long messages, workspace/window,320/390/760 both themes; immediate row press without left stripe or detached card');
 }finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1});
