/* eslint-disable @typescript-eslint/no-require-imports -- Actual compact work UI with synthetic action transport. */
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {buildFixture}=require('./smoke-work-responsive-ui.cjs');const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
(async()=>{
 const root=path.resolve(__dirname,'..'),built=await buildFixture();
 const css=(await require('postcss')([require('tailwindcss')({...require('../tailwind.config.js'),content:[path.join(root,'src/**/*.{ts,tsx}')]} )]).process(await fs.readFile(path.join(root,'src/app/globals.css'),'utf8'),{from:undefined})).css+built.css;
 const server=http.createServer((req,res)=>{res.setHeader('content-type','text/html;charset=utf-8');res.end(`<meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${css}</style><div id="root"></div><script>${built.js.replace(/<\/script/gi,'<\\/script')}</script>`);});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const browser=await chromium.launch({...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
 try{for(const width of [320,360,375,390,414,640,768]){
  const page=await browser.newPage({viewport:{width,height:width===640?360:667},isMobile:width<=640,hasTouch:width<=640});page.setDefaultTimeout(12000);const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port+'/?view=list');
  const assertFits=async()=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page fits horizontally');for(const scope of [form,page.getByRole('group',{name:'Lịch thực hiện',exact:true})]){if(!await scope.isVisible())continue;assert.ok(await scope.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'form/popup has no horizontal overflow');}};
  const form=page.locator('#personal-work-quick-create'),trigger=page.getByRole('button',{name:'Tạo việc',exact:true});assert.ok(await trigger.isVisible());assert.equal(await form.isVisible(),false);
  await trigger.click();const title=form.getByRole('textbox',{name:'Tên công việc',exact:true});assert.ok(await title.evaluate(el=>el===document.activeElement));await title.fill('Gọi khách xác nhận lịch');await title.press('Escape');assert.equal(await form.isVisible(),false);assert.ok(await trigger.evaluate(el=>el===document.activeElement));await trigger.click();assert.equal(await title.inputValue(),'Gọi khách xác nhận lịch');
  if(width<=640){
   const summary=form.getByRole('button',{name:'Lịch và phân loại',exact:true});
   assert.equal(await form.getByLabel('Ngày bắt đầu',{exact:true}).isVisible(),false);
   assert.ok((await form.boundingBox()).height<200,'mobile create starts with two compact rows plus tabs');
   const submit=await form.getByRole('button',{name:'Thêm việc',exact:true}).boundingBox(),summaryBox=await summary.boundingBox();
   assert.ok(Math.abs(submit.y-summaryBox.y)<8,'summary and submit share the action row');
   await summary.click();
   assert.ok(await form.getByRole('combobox',{name:'Nhóm công việc',exact:true}).isVisible());
   assert.ok(await form.getByRole('button',{name:/^Lịch thực hiện:/}).isVisible());

   await summary.click();assert.equal(await form.getByLabel('Ngày bắt đầu',{exact:true}).isVisible(),false);
  }
  if(width<=640)await form.getByRole('button',{name:'Lịch và phân loại',exact:true}).click();
  const categorySelect=form.getByRole('combobox',{name:'Nhóm công việc',exact:true});
  assert.equal(await categorySelect.locator('option[value="WATCHSHOP"]').count(),1);
  assert.equal(await categorySelect.locator('option[value="CODEX_WORK"]').count(),0);
  await categorySelect.selectOption('WATCHSHOP');
  const kind=form.getByRole('combobox',{name:'Dạng việc',exact:true});
  assert.equal(await kind.locator('option[value="WATCHSHOP_MEDIA"]').count(),1);
  await kind.selectOption('WATCHSHOP_ORDER');
  assert.equal(await categorySelect.inputValue(),'WATCHSHOP');
  if(width<=640)await form.getByRole('button',{name:'Lịch và phân loại',exact:true}).click();
  if(width<=640)await form.getByRole('button',{name:'Lịch và phân loại',exact:true}).click();
  const scheduleTrigger=form.getByRole('button',{name:/^Lịch thực hiện:/});
  await scheduleTrigger.click();const schedule=page.getByRole('group',{name:'Lịch thực hiện',exact:true});await schedule.waitFor();
  const scheduleSurface=width<=760?page.getByRole('dialog',{name:'Lịch thực hiện',exact:true}):schedule;
  await scheduleSurface.waitFor();
  await scheduleSurface.evaluate(el=>Promise.all(el.getAnimations().map(animation=>animation.finished)));
  const bounds=await scheduleSurface.boundingBox();assert.ok(bounds.x>=0&&bounds.x+bounds.width<=width,'schedule editor fits viewport');assert.ok(bounds.y>=0&&bounds.y+bounds.height<=page.viewportSize().height,'schedule fits short viewport vertically');await assertFits();
  if(width<=760){
   assert.ok(await schedule.evaluate(el=>['auto','scroll'].includes(getComputedStyle(el.parentElement).overflowY)),'shared schedule body scrolls vertically');
   const done=schedule.getByRole('button',{name:'Xong',exact:true});await done.scrollIntoViewIfNeeded();const doneBounds=await done.boundingBox();
   assert.ok(doneBounds.y>=bounds.y&&doneBounds.y+doneBounds.height<=bounds.y+bounds.height,'schedule confirmation remains reachable inside the visible sheet');
  }
  await page.keyboard.press('Escape');assert.equal(await schedule.count(),0);assert.ok(await form.isVisible(),'Escape closes schedule without collapsing create');
  await scheduleTrigger.click();await schedule.getByLabel('Ngày bắt đầu',{exact:true}).fill(new Date(Date.now()+86400000).toLocaleDateString('en-CA'));
  await schedule.getByLabel('Giờ bắt đầu',{exact:true}).fill('');assert.equal(await schedule.getByLabel('Làm trong (giờ)',{exact:true}).isDisabled(),true);
  await schedule.getByLabel('Giờ bắt đầu',{exact:true}).fill('23:30');
  await schedule.getByLabel('Làm trong (giờ)',{exact:true}).fill('2');await schedule.getByRole('button',{name:'Xong',exact:true}).click();
  const actionsBefore=await page.evaluate(()=>window.__actions?.length||0);await form.getByRole('button',{name:'Thêm việc',exact:true}).click();
  await schedule.waitFor();assert.equal(await page.evaluate(()=>window.__actions?.length||0),actionsBefore,'invalid range never submits');
  await schedule.getByLabel('Giờ bắt đầu',{exact:true}).fill('09:00');await schedule.getByLabel('Làm trong (giờ)',{exact:true}).fill('1.5');await schedule.getByRole('button',{name:'Xong',exact:true}).click();
  assert.ok((await scheduleTrigger.textContent()).includes('Ngày mai · 09:00–10:30'));
  if(width<=640)await form.getByRole('button',{name:'Lịch và phân loại',exact:true}).click();
  assert.equal(await form.getByRole('button',{name:'Tùy chọn tạo việc',exact:true}).count(),0,'one shared schedule/options control');
  if(width<=640)await form.getByRole('button',{name:'Lịch và phân loại',exact:true}).click();
  await scheduleTrigger.click();assert.equal(await page.getByText('Gắn tag codex',{exact:true}).count(),0);
  await schedule.getByLabel('Ngày kết thúc',{exact:true}).fill(new Date(Date.now()+2*86400000).toLocaleDateString('en-CA'));assert.equal(await schedule.getByLabel('Giờ bắt đầu',{exact:true}).count(),0);
  assert.equal(await schedule.getByLabel('Nhắc lịch',{exact:true}).count(),0);
  await schedule.getByLabel('Nhãn bổ sung',{exact:true}).fill('gấp');await assertFits();
  await schedule.getByRole('button',{name:'Xong',exact:true}).click();
  if(width<=640)await form.getByRole('button',{name:'Lịch và phân loại',exact:true}).click();

  if(process.env.WORK_MOBILE_CREATE_SCREENSHOTS){await fs.mkdir(process.env.WORK_MOBILE_CREATE_SCREENSHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.WORK_MOBILE_CREATE_SCREENSHOTS,`create-${width}.png`),fullPage:true});}
  await page.evaluate(()=>window.__createFail=true);await form.getByRole('button',{name:'Thêm việc',exact:true}).click();await page.getByRole('alert').waitFor();assert.ok(await form.isVisible());assert.equal(await title.inputValue(),'Gọi khách xác nhận lịch');await page.evaluate(()=>window.__createFail=false);await form.getByRole('button',{name:'Thêm việc',exact:true}).click();await form.waitFor({state:'hidden'});
  const created=await page.evaluate(()=>window.__actions.filter(action=>action.name==='createPersonalWorkAction').at(-1).input);
  assert.equal(created.categoryKey,'WATCHSHOP_ORDER');assert.equal(created.domain,'WATCHSHOP');assert.equal(created.workType,'GENERAL_TASK');assert.deepEqual(created.targets,[]);assert.equal(created.estimatedDays,2);assert.equal(created.reminderMinutes,60);assert.deepEqual(created.tags,['gấp']);
  assert.ok(created.dueAt.endsWith('T16:59:59.999Z'));assert.equal(created.scheduledEndAt,null);
  await trigger.click();await title.fill('Việc chưa đặt lịch');if(width<=640)await form.getByRole('button',{name:'Lịch và phân loại',exact:true}).click();
  await scheduleTrigger.click();await schedule.getByRole('button',{name:'Bỏ lịch',exact:true}).click();assert.ok((await scheduleTrigger.textContent()).includes('Chưa có lịch'));
  await form.getByRole('button',{name:'Thêm việc',exact:true}).click();await form.waitFor({state:'hidden'});assert.equal(await page.evaluate(()=>window.__actions.filter(action=>action.name==='createPersonalWorkAction').at(-1).input.dueAt),null);
  for(const [kind,label,inputName,submit] of [['EVENT','Sự kiện','Tên sự kiện','Gửi sự kiện'],['CONTINUOUS','Duy trì','Tên việc duy trì','Thêm việc duy trì']]){
   await trigger.click();await form.getByRole('group',{name:'Kiểu mục',exact:true}).getByRole('button',{name:label,exact:true}).click();await form.getByRole('textbox',{name:inputName,exact:true}).fill('Tạo '+label);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await assertFits();if(kind==='EVENT'){assert.equal(await form.locator('input[type=date]').count(),0);await form.getByRole('textbox',{name:'Nội dung sự kiện',exact:true}).fill('Thông báo nghỉ lễ');await form.getByRole('button',{name:'Nhóm thử nghiệm · 1',exact:true}).click();}await form.getByRole('button',{name:submit,exact:true}).click();await form.waitFor({state:'hidden'});const call=await page.evaluate(()=>window.__actions.filter(a=>a.name==='createPersonalWorkAction').at(-1).input);assert.equal(call.workType,kind);if(kind==='EVENT'){assert.deepEqual(call.eventAudienceKeys,['CHAT:fixture']);assert.deepEqual(call.targets,[]);assert.equal(call.dueAt,null);assert.ok(call.eventRequestId);}if(kind==='CONTINUOUS'){assert.equal(call.dueAt,null);assert.equal(call.scheduledEndAt,null);assert.equal(call.reminderMinutes,null);}
  }
  if(width<=760){assert.equal(await page.getByRole('button',{name:'Loại việc & màu',exact:true}).isVisible(),false,'category administration stays on desktop');}else{
  const filters=page.getByRole('button',{name:/^Bộ lọc công việc:/});if(!await filters.isVisible())await page.getByRole('button',{name:'Bộ lọc và thao tác',exact:true}).click();await filters.click();await page.getByRole('button',{name:'Loại việc & màu',exact:true}).click();
  const manager=page.getByRole('dialog',{name:'Nhóm, dạng việc & màu',exact:true});
  await manager.getByRole('button',{name:'Thêm dạng việc',exact:true}).click();
  assert.equal(await manager.getByRole('combobox',{name:'Thuộc nhóm',exact:true}).inputValue(),'WATCHSHOP');
  await manager.getByRole('textbox',{name:'Tên loại công việc',exact:true}).fill('Xử lý bảo hành');
  await manager.getByRole('button',{name:'Lưu',exact:true}).click();await manager.getByText('Đã thêm loại công việc',{exact:true}).waitFor();
  const categoryCall=await page.evaluate(()=>window.__actions.filter(action=>action.name==='savePersonalWorkCategoryAction').at(-1).input);
  assert.equal(categoryCall.parentKey,'WATCHSHOP');assert.equal(categoryCall.label,'Xử lý bảo hành');
  await manager.getByRole('button',{name:'Đóng quản lý loại công việc',exact:true}).click();
  }
  assert.deepEqual(errors,[]);await page.close();
 }console.log('PASS compact touch mobile create 320/360/375/390/414/640 landscape/768: visible action, focus, collapsed draft, failure/retry and task/event/continuous payloads');}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
