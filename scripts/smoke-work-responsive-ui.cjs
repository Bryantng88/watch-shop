/* eslint-disable @typescript-eslint/no-require-imports -- Real-component browser fixture and isolated synthetic action ports. */
// Production PersonalWorkClient with synthetic work and stubbed server actions only.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const esbuild = require('./lib/admin-fixture-esbuild.cjs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
async function buildFixture({ realFeedback = false, realDialogs = false, sharedChat = false, shellHeading = sharedChat } = {}) {
  const root = path.resolve(__dirname, '..');
  const photo='data:image/jpeg;base64,'+(await fs.readFile(path.join(root,'public/temp_watch.jpg'))).toString('base64');
  const entry = `import {AdminShellHeadingProvider} from "./src/domains/shared/ui/admin-design-contract/AdminShellHeading";import BenPushControls from "./src/domains/ai-assistant/BenPushControls";import {MobileBusinessProvider} from "./src/domains/shared/ui/navigation/MobileBusinessNavigation";import {WATCHSHOP_WORK_KINDS} from './src/domains/personal-work/shared/watchshop-work-kinds';import {AppDialogProvider,useAppDialog as useFixtureDialog} from './src/domains/shared/feedback/AppDialogProvider';import {checklistScheduleRange} from './src/domains/personal-work/shared/checklist-schedule';import React from 'react';import {createRoot} from 'react-dom/client';import {PersonalWorkClient} from './src/domains/personal-work/ui/PersonalWorkClient';import {AppToastProvider} from './src/domains/shared/feedback/AppToastProvider';import {checklistOnlyWork} from './src/domains/personal-work/shared/checklist-share-projection';import {matchesWorkList,compareWorkList} from './src/domains/personal-work/shared/work-list-query';
// Work-focused fixtures keep chat empty; scripts/internal-chat/browser.cjs covers its transport.
const fixtureFetch=window.fetch.bind(window);if(!${sharedChat})window.fetch=(url,init)=>{if(String(url).startsWith('/api/admin/internal-chat')){const params=new URL(String(url),location.origin).searchParams;const result=params.has('conversationId')?{items:[],hasOlder:false,hasNewer:false,readStates:[],recipientIds:[]}:params.has('notifications')?[]:{userId:'long',people:[],conversations:[{id:'fixture-common',kind:'COMMON',name:'Chung',other:null,latestSequence:'0',lastReadSequence:'0',muted:false,unreadCount:0,lastMessage:null}]};return Promise.resolve(Response.json(result));}return fixtureFetch(url,init);};
const workObject={type:'WATCH',id:'watch-fixture',label:'Seiko Diver',secondary:'SEI-001',href:'/admin/watches/product-fixture',imageUrl:${JSON.stringify(photo)}};
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date());const yesterday=new Date(Date.parse(today+'T00:00:00Z')-86400000).toISOString().slice(0,10);const now=Date.now();
const sampleAvatar='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#dce7ed"/><path d="M7 80c0-23 13-34 33-34s33 11 33 34" fill="#334155"/><ellipse cx="40" cy="32" rx="18" ry="23" fill="#e6b493"/><path d="M21 31C15 4 62 0 59 31l-10-9-18 2z" fill="#302b2a"/><path d="M34 43q6 4 12 0" fill="none" stroke="#9b6452" stroke-width="2"/></svg>');
const owner={id:'long' ,name:'Long',email:'long@example.invalid',avatarUrl:sampleAvatar};const vi={id:'vi',name:'Vi',email:'vi@example.invalid',avatarUrl:null};
const nam={id:'nam',name:'Nam',email:'nam@example.invalid',avatarUrl:null};const hoa={id:'hoa',name:'Hoa',email:'hoa@example.invalid',avatarUrl:null};
const general={key:'GENERAL',label:'Cá nhân',domain:'GENERAL',color:'#64748b',isDefault:true};const work={key:'WATCHSHOP',label:'WatchShop',domain:'WATCHSHOP',color:'#f43f5e',isDefault:true};
const specs=[['Tính tiền phí dịch vụ đồng hồ của An, Nam',23,'08:00',0,2],['Làm lại UI phiếu nhập WatchShop và tối ưu thao tác cho màn hình nhỏ với tiêu đề rất dài',28,'10:00',1,4],['Hoàn thành tối ưu web push cho PWA WatchShop',24,'10:00',3,5],['Tự động kết nối nhà vận chuyển',29,'14:00',0,0],['Nâng cấp vận hành cho Ben ở điện thoại',32,'09:00',0,1],['Tối ưu performance của trang quản lý công việc',31,'09:00',0,1],['GVU vs DK',26,'19:00',0,0],['GVU JR vs TCP',27,'20:00',0,0]];
const data={currentUserId:'long',availableUsers:[vi,nam,hoa],categories:[general,work,...WATCHSHOP_WORK_KINDS],canManageDefaultCategories:false,codex:{ready:false,reason:'Dữ liệu mẫu',canDispatch:false},calendar:{configured:false,connected:false,accountEmail:null,lastSyncedAt:null,events:[],loadError:null},items:specs.map(([title,number,time,done,total],i)=>({id:'item-'+number,title,personalWorkNumber:number,createdAt:new Date(now-7*86400000).toISOString(),updatedAt:new Date(now-20*60000).toISOString(),note:'Ghi chú đầy đủ của công việc mẫu',status:'TODO',priority:'MEDIUM',dueAt:(i<2?yesterday:today)+'T'+time+':00+07:00',scheduledEndAt:i<2?(i===0?today:yesterday)+'T17:00:00+07:00':null,estimatedDays:i<2?2:1,completedAt:null,domain:i>=6?'GENERAL':'WATCHSHOP',category:i>=6?general:work,workType:i>=6?'EVENT':'GENERAL_TASK',targets:i===0?[{type:'ORDER',id:'order',label:'OD-MẪU',secondary:'Đơn hàng liên quan',href:'/admin/orders/order'}]:i===1?[workObject]:[],progressPercent:total?Math.round(done/total*100):0,progressMode:total?'CHECKLIST':'MANUAL',checklistLockedAt:null,activities:[{id:'activity-'+i,title:'Cập nhật tiến độ',body:'Đã kiểm tra dữ liệu · Chờ xác nhận từ người phụ trách',occurredAt:new Date(now-20*60000).toISOString(),actor:owner}],checklist:Array.from({length:total},(_,n)=>({id:'step-'+i+'-'+n,title:'Đầu việc '+(n+1),isDone:n<done,updatedAt:new Date(now-20*60000).toISOString(),startAt:(i<2?yesterday:today)+'T'+time+':00+07:00',deadlineAt:i<2?(i===0?today:yesterday)+'T17:00:00+07:00':(i<2?yesterday:today)+'T'+time+':00+07:00',...(n===0?{object:workObject,mediaContext:{productId:'product-fixture',label:'Seiko Diver',secondary:'SEI-001',href:'/admin/watches/product-fixture/edit?mode=media&focus=image',request:'Chụp ảnh'}}:{})})),tags:i===0?['media','theo dõi']:[],calendar:{synced:false,htmlLink:null,lastSyncedAt:null},owner,assignee:owner,access:'OWNER',sharedWith:i===0?[{user:vi,accessLevel:'EDITOR'},{user:nam,accessLevel:'VIEWER'},{user:hoa,accessLevel:'VIEWER'}]:[]}))};
data.items.push(checklistOnlyWork({...data.items[0],id:'shared',personalWorkNumber:40,title:'Đầu việc được chia sẻ chỉ xem',owner:vi},[{id:'visible-step',title:'Đầu việc của bạn',isDone:false,access:new URLSearchParams(location.search).has('entryEditor')?'EDITOR':'VIEWER'}]));
if(new URLSearchParams(location.search).has('calendarFault'))Object.assign(data.calendar,{configured:true,connected:true,accountEmail:'fixture@example.invalid'});
if(new URLSearchParams(location.search).has('fullShare'))data.items.push({...data.items[0],id:'shared-full',personalWorkNumber:41,title:'Theo dõi khách hàng được chia sẻ',owner:vi,access:'VIEWER',assignedToMe:false,checklistOnly:false,checklist:[],sharedWith:[]});
if(new URLSearchParams(location.search).has('pagination')){
 const base=data.items[3];window.__fullItems=Array.from({length:96},(_,i)=>({...base,id:'paged-'+i,title:'Việc phân trang '+i,personalWorkNumber:100+i,createdAt:new Date(now-i*1000).toISOString(),updatedAt:new Date(now-i*1000).toISOString(),dueAt:today+'T18:00:00+07:00',scheduledEndAt:null,status:i>=88?'DONE':'TODO',checklist:[],targets:[],activities:[],tags:[]}));
 if(new URLSearchParams(location.search).has('tiny'))window.__fullItems=window.__fullItems.slice(0,2);
 data.pagination=true;data.items=window.__fullItems.map(item=>({...item,detailsLoaded:false}));
 if(new URLSearchParams(location.search).has('preloaded')){const query={view:new URLSearchParams(location.search).has('full')?'TODAY':'ALL',scope:'ALL',domain:'ALL',day:today};const rows=window.__fullItems.filter(item=>matchesWorkList(item,query)).sort(compareWorkList);data.initialList={query,page:{items:rows.slice(0,30).map(item=>({...item,detailsLoaded:false})),nextCursor:rows.length>30?rows[29].id:null,total:rows.length}};}
 window.__pageAction=async input=>{const delay=window.__pageDelay||50;await new Promise(r=>setTimeout(r,delay));if(window.__pageFail)throw Error('Synthetic page failure');const rows=window.__fullItems.filter(item=>matchesWorkList(item,input)).sort(compareWorkList);const start=input.cursor?rows.findIndex(item=>item.id===input.cursor)+1:0;return {items:rows.slice(start,start+30).map(item=>({...item,detailsLoaded:true})),nextCursor:start+30<rows.length?rows[start+29].id:null,total:rows.length,restart:false};};
}
if(window.__persistPreview)try{const created=JSON.parse(sessionStorage.getItem('work-create-preview-v1')||'[]');data.items=[...data.items,...created.filter(item=>!data.items.some(row=>row.id===item.id))];}catch{}
if(window.__persistPreview)try{const saved=JSON.parse(sessionStorage.getItem('checklist-preview-v1')||'{}');window.__checklistPreviewChanges=saved.changes||{};window.__checklistPreviewHistory=saved.history||{};data.items=data.items.map(item=>{const checklist=item.checklist.map(entry=>({...entry,...saved.changes?.[item.id+':'+entry.id]}));const history=checklist.flatMap(entry=>saved.history?.[item.id+':'+entry.id]||[]);return {...item,checklist,activities:[...history,...item.activities].sort((a,b)=>Date.parse(b.occurredAt)-Date.parse(a.occurredAt)).slice(0,20),...(checklist.length?checklistScheduleRange(checklist):{})};});}catch{}
const FixtureDialogBridge=()=>{const api=useFixtureDialog();React.useEffect(()=>{window.__dialogApi=api;},[api]);return null;};window.__fixture=data;const FixtureDialogProvider=${realDialogs}?AppDialogProvider:React.Fragment;const root=createRoot(document.getElementById('root'));window.__renderFixture=()=>root.render(<AppToastProvider><FixtureDialogProvider>${realDialogs?'<FixtureDialogBridge/>':''}<MobileBusinessProvider pushControls={${sharedChat}?<BenPushControls label="Thông báo chat" menuItem/>:undefined} permissions={${sharedChat}? ["TASK_VIEW","PRODUCT_VIEW","SERVICE_VIEW"]:["TASK_VIEW"]} admin={false}>${shellHeading?'<AdminShellHeadingProvider pathname="/admin/personal-work">':''}<PersonalWorkClient data={window.__fixture}/>${shellHeading?'</AdminShellHeadingProvider>':''}</MobileBusinessProvider></FixtureDialogProvider></AppToastProvider>);window.__renderFixture();`;
  const bundle = await esbuild.build({ stdin: { contents: entry, loader: 'tsx', resolveDir: root }, outfile: '/tmp/work-responsive/app.js', bundle: true, platform: 'browser', jsx: 'automatic', write: false, define: { 'process.env.NODE_ENV': '"production"' }, plugins: [{ name: 'fixture', setup(build) {
    build.onResolve({ filter: /^next\/(navigation|link|image)$/ }, args => ({ path: args.path, namespace: 'fixture' }));
    build.onResolve({ filter: /^@\/domains\/shared\/feedback$/ }, () => ({ path: 'feedback', namespace: 'fixture' }));
    build.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: args.path === 'feedback' ? realDialogs ? `export {useAppDialog} from '@/domains/shared/feedback/AppDialogProvider';` : `const dialog={confirm:async()=>true,alert:async()=>{}};export const useAppDialog=()=>dialog;` : args.path.endsWith('navigation') ? `const params=new URLSearchParams(location.search);if(${sharedChat})params.set('full','1');if(!params.has('full'))params.set('view','list');const router={refresh(){window.__refreshed=true;window.__renderFixture?.()},push(path){window.__route=path},replace(){}};export const useRouter=()=>router;export const useSearchParams=()=>params;` : args.path.endsWith('link') ? `import React from 'react';export default function Link({children,href,...props}){return <a href={href} {...props} onClick={e=>{props.onClick?.(e);if(e.defaultPrevented)return;e.preventDefault();window.__route=href;if(${sharedChat})location.href=href}}>{children}</a>}` : `import React from 'react';export default function Image({unoptimized,...props}){return <img {...props}/>}`, loader: 'tsx', resolveDir: root }));
    build.onLoad({ filter: /[\\/]personal-work\.actions\.ts$/ }, async args => { const source = await fs.readFile(args.path, 'utf8'); return { contents: "import {checklistScheduleRange} from '../shared/checklist-schedule';\n" + [...source.matchAll(/export async function (\w+)/g)].map(m => `export async function ${m[1]}(input){if('${m[1]}'==='listWorkCommentsAction')return {items:[],nextCursor:null};if('${m[1]}'==='loadPersonalEventAudienceAction')return [{key:'CHAT:fixture',kind:'CHAT',label:'Nhóm thử nghiệm',userIds:['fixture-recipient']}];(window.__actions??=[]).push({name:'${m[1]}',input});if('${m[1]}'==='addPersonalWorkChecklistItemAction'){await new Promise(resolve=>setTimeout(resolve,window.__checklistAddDelay||0));if(window.__checklistAddError)throw Error('Synthetic checklist add failure');const item={id:'added-'+Date.now(),title:input.title,isDone:false};window.__fixture={...window.__fixture,items:window.__fixture.items.map(work=>work.id===input.taskItemId?{...work,checklist:[...work.checklist,item]}:work)};return {ok:true,item};}if('${m[1]}'==='createPersonalWorkAction'){
 if(window.__createFail)throw Error('Synthetic create error');
 const base=window.__fixture.items.find(item=>item.access==='OWNER')||window.__fixture.items[0],stamp=new Date().toISOString(),id='created-work-'+Date.now();
 const item={...base,...input,id,personalWorkNumber:Math.max(0,...window.__fixture.items.map(row=>row.personalWorkNumber||0))+1,title:input.title,note:null,status:'TODO',progressMode:'MANUAL',progressPercent:0,checklist:[],checklistOnly:false,checklistLockedAt:null,completedAt:null,cancelledAt:null,cancellationReason:null,sharedWith:[],access:'OWNER',createdAt:stamp,updatedAt:stamp,category:window.__fixture.categories.find(row=>row.key===input.categoryKey)||base.category,activities:[],calendar:{synced:false,htmlLink:null,lastSyncedAt:null}};
 if(item.category.parentKey){item.workKind=item.category;item.category=window.__fixture.categories.find(row=>row.key===item.workKind.parentKey);}
 window.__fixture={...window.__fixture,items:[...window.__fixture.items,item]};
 if(window.__persistPreview)try{const saved=JSON.parse(sessionStorage.getItem('work-create-preview-v1')||'[]');sessionStorage.setItem('work-create-preview-v1',JSON.stringify([...saved,item]));}catch{}
 return {ok:true,id};}if('${m[1]}'==='savePersonalWorkCategoryAction'){const key=input.key||'CUSTOM_'+Date.now(),previous=window.__fixture.categories.find(row=>row.key===key);const category={...previous,key,label:input.label,color:input.color,parentKey:input.parentKey||null,domain:input.parentKey||'GENERAL',isDefault:false};window.__fixture={...window.__fixture,categories:[...window.__fixture.categories.filter(row=>row.key!==key),category]};return {ok:true};}if('${m[1]}'==='deletePersonalWorkCategoryAction'){window.__fixture={...window.__fixture,categories:window.__fixture.categories.filter(row=>row.key!==input.key)};return {ok:true};}if('${m[1]}'==='loadPersonalWorkPageAction')return window.__pageAction(input);if('${m[1]}'==='loadPersonalWorkDetailAction'){await new Promise(r=>setTimeout(r,window.__detailDelay||0));if(window.__detailError)throw Error('Synthetic detail read failure');const item=(window.__fullItems||window.__fixture.items).find(x=>x.id===input);if(!item)throw Error('Not found');return {...item,detailsLoaded:true};}if('${m[1]}'==='personalChecklistHistoryAction'){if(window.__historyFail)throw Error('Synthetic history failure');return window.__checklistPreviewHistory?.[input.taskItemId+':'+input.checklistItemId]||[];}if('${m[1]}'==='editPersonalChecklistAction'){
 if(window.__childSaveError)throw Error('Đầu việc đã được người khác sửa');
 const key=input.taskItemId+':'+input.checklistItemId,stamp=new Date().toISOString();
 const previous=window.__fixture.items.find(item=>item.id===input.taskItemId)?.checklist.find(entry=>entry.id===input.checklistItemId);
 const patch={title:input.title,startAt:input.startAt,deadlineAt:input.deadlineAt,updatedAt:stamp,latestUpdate:input.updateBody?.trim()?{body:input.updateBody.trim(),occurredAt:stamp}:previous?.latestUpdate??null};
 if(input.updateBody?.trim()){const record={id:'update-'+Date.now(),title:'Cập nhật đầu việc · '+input.title,body:input.updateBody.trim(),occurredAt:stamp,actor:window.__fixture.items.find(item=>item.id===input.taskItemId)?.owner};window.__checklistPreviewHistory={...window.__checklistPreviewHistory,[key]:[record,...(window.__checklistPreviewHistory?.[key]||[])].slice(0,30)};}
 window.__checklistPreviewChanges={...window.__checklistPreviewChanges,[key]:patch};
 if(window.__persistPreview)try{sessionStorage.setItem('checklist-preview-v1',JSON.stringify({changes:window.__checklistPreviewChanges,history:window.__checklistPreviewHistory}));}catch{}
 window.__fixture={...window.__fixture,items:window.__fixture.items.map(item=>{if(item.id!==input.taskItemId)return item;const checklist=item.checklist.map(entry=>entry.id===input.checklistItemId?{...entry,...patch}:entry);return {...item,checklist,activities:[...(window.__checklistPreviewHistory?.[key]||[]).filter(row=>!item.activities.some(old=>old.id===row.id)),...item.activities].slice(0,20),...checklistScheduleRange(checklist)};})};return {ok:true,calendarSync:'NOT_LINKED'};}if('${m[1]}'==='previewPersonalMediaMergeAction')return window.__mergePreview||{ok:false,error:'Chỉ gộp việc media Watch'};if('${m[1]}'==='mergePersonalMediaWorkAction')return window.__mergeResult||{ok:false,error:'Cần cấu hình kết quả thử'};if(input?.status&&'${m[1]}'!=='completePersonalWorkAction'||'${m[1]}'==='finalizePersonalWorkChecklistAction'){await new Promise(resolve=>setTimeout(resolve,window.__completionDelay||150));if(window.__completionError)throw new Error('Không thể hoàn thành công việc. Vui lòng thử lại.');}if('${m[1]}'==='completePersonalWorkAction'){
 if(window.__completionBlocked)return {ok:false,code:'PURCHASE_REQUEST_RESULT_REQUIRED',error:'Hãy lập đơn hoặc chốt kết quả yêu cầu khách hàng trước khi hoàn tất công việc.'};
 await new Promise(r=>setTimeout(r,window.__completionDelay||150));if(window.__completionError)throw Object.assign(Error('An error occurred in the Server Components render.'),{digest:'synthetic'});
 window.__fixture={...window.__fixture,items:window.__fixture.items.map(item=>item.id===input.id?{...item,status:input.status,completedAt:input.status==='DONE'?new Date().toISOString():null,checklistLockedAt:input.finalizeChecklist?new Date().toISOString():null}:item)};
 return {ok:true,calendarSync:window.__calendarStatus||'NOT_LINKED'};
 }if('${m[1]}'==='updatePersonalWorkAction'&&window.__saveError)throw Object.assign(new Error('An error occurred in the Server Components render.'),{digest:'synthetic'});if(('${m[1]}'==='cancelPersonalWorkAction'||'${m[1]}'==='restorePersonalWorkAction')&&window.__fixture){window.__fixture={...window.__fixture,items:window.__fixture.items.map(item=>item.id===input.id?{...item,status:'${m[1]}'==='cancelPersonalWorkAction'?'CANCELLED':item.workType==='CONTINUOUS'?'IN_PROGRESS':'TODO',cancelledAt:'${m[1]}'==='cancelPersonalWorkAction'?new Date().toISOString():null,cancellationReason:'${m[1]}'==='cancelPersonalWorkAction'?input.reason:null,cancelledBy:item.owner,activities:[...item.activities,{id:'lifecycle-'+Date.now(),title:'${m[1]}'==='cancelPersonalWorkAction'?'Hủy công việc':'Mở lại công việc',body:input.reason||null,occurredAt:new Date().toISOString(),actor:item.owner}]}:item)};return {ok:true,calendarCleanupFailed:false};}if('${m[1]}'==='updatePersonalWorkAction'&&input?.id&&window.__fixture){window.__fixture={...window.__fixture,items:window.__fixture.items.map(item=>item.id===input.id?{...item,...input}:item)}}if('${m[1]}'==='deletePersonalWorkChecklistItemAction')window.__fixture={...window.__fixture,items:window.__fixture.items.map(item=>item.id===input.taskItemId?{...item,checklist:item.checklist.filter(entry=>entry.id!==input.checklistItemId)}:item)};if('${m[1]}'==='finalizePersonalWorkChecklistAction')window.__fixture={...window.__fixture,items:window.__fixture.items.map(item=>item.id===input?{...item,status:'DONE',checklistLockedAt:new Date().toISOString()}:item)};if('${m[1]}'==='renamePersonalWorkChecklistItemAction')window.__fixture={...window.__fixture,items:window.__fixture.items.map(item=>item.id===input.taskItemId?{...item,checklist:item.checklist.map(entry=>entry.id===input.checklistItemId?{...entry,title:input.title}:entry)}:item)};if('${m[1]}'==='togglePersonalWorkChecklistItemAction')window.__fixture={...window.__fixture,items:window.__fixture.items.map(item=>item.id===input.taskItemId?{...item,checklist:item.checklist.map(entry=>entry.id===input.checklistItemId?{...entry,isDone:input.isDone}:entry)}:item)};if('${m[1]}'==='updatePersonalWorkAction'||'${m[1]}'==='finalizePersonalWorkChecklistAction')return {ok:true,calendarSync:window.__calendarStatus||'NOT_LINKED'};return [];}`).join('\n'), loader: 'js' }; });
    if(!realFeedback)build.onLoad({ filter: /[\\/]AppToastProvider\.tsx$/ }, () => ({ contents: `export const TOAST_PUSH_EVENT="app:toast:push";export const TOAST_DISMISS_EVENT="app:toast:dismiss";const notify={success(){},warning(){},error(x){window.__toastError=x}};export const useNotify=()=>notify;export const AppToastProvider=({children})=>children;`, loader: 'js' }));
  } }] });
  return { js: bundle.outputFiles.find(f => f.path.endsWith('.js')).text, css: bundle.outputFiles.find(f => f.path.endsWith('.css'))?.text || '' };
}
module.exports = { buildFixture };
if (require.main === module) (async () => {
  const root=path.resolve(__dirname,'..');
  const built = await buildFixture();
  if (process.env.WORK_RESPONSIVE_EXPORT) { await fs.writeFile(process.env.WORK_RESPONSIVE_EXPORT + '.js', built.js); await fs.writeFile(process.env.WORK_RESPONSIVE_EXPORT + '.css', built.css); return; }
  const globalCss=process.env.WORK_RESPONSIVE_CSS?await fs.readFile(process.env.WORK_RESPONSIVE_CSS,'utf8'):(await require('postcss')([require('tailwindcss')({...require('../tailwind.config.js'),content:[path.join(root,'src/**/*.{ts,tsx}')]})]).process(await fs.readFile(path.join(root,'src/app/globals.css'),'utf8'),{from:path.join(root,'src/app/globals.css')})).css;
  const css = globalCss + '\n' + built.css;
  const server = http.createServer((req, res) => { if(new URL(req.url,'http://fixture').searchParams.has('embedded')){res.setHeader('content-type','text/html');res.end('<p>Media fixture</p>');return;} if (req.url.startsWith('/api/admin/personal-work/images') || req.url.startsWith('/api/admin/personal-work/files')) { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({items:[],canEdit:false,limit:20})); return; } if (req.url === '/app.js') { res.setHeader('content-type', 'text/javascript'); res.end(built.js); } else { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(`<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}\nbody{margin:0;font-family:Arial,sans-serif}</style><div id="root"></div><script src="/app.js"></script>`); } });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox'] });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Bangkok' });
    const page = await context.newPage(); page.setDefaultTimeout(12000);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    if (process.env.WORK_LOADING_ONLY || process.argv.includes('--loading-only')) {
    // Deferred detail opens in-place, supports retry, and ignores late responses.
    await page.goto(origin+'/?view=list&pagination=1&preloaded=1&tiny=1');
    const detailRow=page.locator('[data-work-row="paged-0"]');
    await detailRow.waitFor();
    await page.evaluate(()=>{window.__detailDelay=600;window.__detailError=true;});
    await detailRow.getByRole('button',{name:/^Mở CV-100:/}).click();
    let opening=page.locator('dialog[open]');
    await opening.waitFor();
    assert.equal(await opening.locator('[data-admin-skeleton]').count(),1);
    assert.equal(await page.locator('p[role="status"]').filter({hasText:'Đang mở chi tiết công việc'}).count(),0);
    await opening.getByRole('alert').waitFor();
    await page.evaluate(()=>{window.__detailError=false;});
    await opening.getByRole('button',{name:'Thử lại',exact:true}).click();
    await page.locator('[role="dialog"] #personal-task-detail-title').waitFor();
    await page.getByRole('button',{name:'← Danh sách công việc',exact:true}).click();
    await page.evaluate(()=>{window.__detailDelay=900;});
    await detailRow.getByRole('button',{name:/^Mở CV-100:/}).click();
    await page.locator('dialog[open]').waitFor();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1100);
    assert.equal(await page.locator('dialog[open], [role="dialog"]').count(),0,'late read must not reopen a closed detail');
    await detailRow.getByRole('button',{name:/^Mở CV-100:/}).click();
    await page.locator('dialog[open]').waitFor();
    await page.getByRole('button',{name:'Đóng chi tiết công việc',exact:true}).click();
    await page.waitForTimeout(1100);
    assert.equal(await page.locator('dialog[open], [role="dialog"]').count(),0);
    assert.deepEqual(errors, []);
      console.log('PASS: deferred detail skeleton, failure/retry, Escape/close and stale read cancellation.');
      return;
    }
    await page.goto(origin);
    await page.locator('[data-work-row]').first().waitFor();
    assert.equal(await page.locator('[data-work-row]').count(), 9);
    const row = code => page.locator(`[data-work-row="item-${code}"]`);
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `page overflow ${width}`);
      assert.ok(await page.locator('[data-work-row]').evaluateAll(rows => rows.every(row => row.scrollWidth <= row.clientWidth + 1 && row.querySelector('[data-work-meta]').scrollWidth <= row.querySelector('[data-work-meta]').clientWidth + 1 && row.querySelector('[data-work-headline]').getBoundingClientRect().height <= 48)), `row overflow or more than two title lines ${width}`);
      const filter = page.getByRole('button', { name: /^Bộ lọc công việc:/ });
      assert.ok(await filter.isVisible());
      const ref = await row(28).locator('[data-work-code]').textContent(); assert.equal(ref, 'CV-28');
      assert.equal(await row(28).locator('[data-work-headline] [data-work-code]').count(), 0);
      if (process.env.WORK_RESPONSIVE_SHOTS) { await fs.mkdir(process.env.WORK_RESPONSIVE_SHOTS, { recursive: true }); await page.screenshot({ path: path.join(process.env.WORK_RESPONSIVE_SHOTS, `work-${width}.png`), fullPage: true }); }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('combobox', { name: 'Hiển thị công việc' }).selectOption('EVENTS');
    assert.equal(await page.locator('[data-work-row]').count(), 2); assert.equal(await page.getByRole('button', { name: /^Đánh dấu hoàn thành/ }).count(), 0);
    await page.getByRole('combobox', { name: 'Hiển thị công việc' }).selectOption('ALL');
    await row(23).getByRole('button', { name: /^Lịch CV-23:/ }).click();
    const schedule = page.getByRole('group', { name: 'Lịch CV-23', exact: true }); await schedule.waitFor();
    assert.ok(await schedule.getByText('Thời lượng: 2 ngày', { exact: true }).count());
    await page.keyboard.press('Escape'); await schedule.waitFor({ state: 'hidden' });
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')?.startsWith('Lịch CV-23:'),null,{timeout:3000});
    assert.equal(await row(23).getByRole('button', { name: /^Lịch CV-23:/ }).evaluate(el => el === document.activeElement), true);
    const sharing = row(23).getByRole('button', { name: 'Người tạo Long. Thông tin thêm CV-23', exact: true });
    await page.mouse.click(8,8);
    await sharing.hover();
    assert.equal(await page.getByRole('group', { name: 'Thông tin thêm CV-23', exact: true }).count(), 0);
    assert.equal(await sharing.getByLabel('Long', { exact: true }).count(), 1);
    assert.equal(await sharing.locator('img').evaluate(img => img.complete && img.naturalWidth > 0), true);
    assert.equal(await sharing.getByText('+1', { exact: true }).count(), 0);
    await sharing.click();
    const info = page.getByRole('group', { name: 'Thông tin thêm CV-23', exact: true }); await info.waitFor();
    assert.equal(await info.getByText('Có thể sửa', { exact: true }).count(), 1);
    assert.equal(await info.getByText('Chỉ xem', { exact: true }).count(), 2);
    assert.equal(await info.getByText('Long', { exact: true }).count(), 1);
    assert.equal(await info.getByRole('link', { name: /OD-MẪU/ }).getAttribute('href'), '/admin/orders/order');
    await page.mouse.click(8,8); await info.waitFor({ state: 'hidden' });
    await row(24).getByRole('button', { name: /^Có cập nhật:/ }).hover();
    const hint = page.getByRole('tooltip'); await hint.waitFor();
    assert.ok((await hint.innerText()).includes('20 phút trước')); await page.keyboard.press('Escape'); await hint.waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: /^Bộ lọc công việc:/ }).click();
    await page.getByRole('button', { name: 'Đóng hộp thoại', exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Đóng hộp thoại', exact: true }).evaluate(el => el === document.activeElement), true);
    await page.keyboard.press('Tab');
    assert.equal(await page.getByRole('combobox', { name: 'Phạm vi công việc', exact: true }).evaluate(el => el === document.activeElement), true);
    await page.getByRole('combobox', { name: 'Phạm vi công việc', exact: true }).selectOption('SHARED');
    assert.equal(await page.locator('[data-work-row]').count(), 1); assert.equal(await page.getByRole('button', { name: 'Đánh dấu hoàn thành CV-40' }).count(),0);
    await page.getByRole('combobox', { name: 'Phạm vi công việc', exact: true }).selectOption('MINE');
    await page.getByRole('combobox', { name: 'Loại công việc', exact: true }).selectOption('WATCHSHOP');
    assert.equal(await page.locator('[data-work-row]').count(), 6);
    await page.keyboard.press('Escape');
    await row(29).getByRole('button', { name: /^Mở CV-29:/ }).click();
    await page.getByRole('dialog').getByRole('button',{name:'Hoàn thành',exact:true}).click();
    await page.waitForFunction(() => window.__actions?.some(a => a.name === 'completePersonalWorkAction'));
    const action = await page.evaluate(() => window.__actions.find(a => a.name === 'completePersonalWorkAction')); assert.deepEqual(action.input, { id: 'item-29', status: 'DONE', finalizeChecklist:false });
    await page.getByRole('dialog').getByRole('button',{name:'Đóng',exact:true}).click();
    await row(28).getByRole('button', { name: /^Mở CV-28:/ }).click();
    await page.getByRole('button', { name: 'Đóng', exact: true }).waitFor();
    assert.equal(await page.getByRole('dialog').getByRole('img', {name:'Ảnh Seiko Diver',exact:true}).count(), 1);
    await page.getByRole('dialog').getByRole('button', {name:'Thêm thao tác cho Đầu việc 1',exact:true}).click();
    await page.getByRole('menuitem', {name:'Mở media',exact:true}).click();
    assert.equal(await page.evaluate(()=>window.__route), undefined);await page.getByRole('button',{name:'Đóng xử lý media',exact:true}).waitFor();assert.match(await page.locator('dialog iframe').getAttribute('src'),/embedded=1/);await page.getByRole('button',{name:'Đóng xử lý media',exact:true}).click();
    assert.equal(await page.getByRole('dialog').getByText('Ghi chú', {exact:true}).count(), 0);
    assert.equal(await page.getByRole('button', {name:'← Danh sách công việc', exact:true}).getAttribute('data-admin-button'), 'contextual');
    assert.equal(await page.getByRole('dialog').getByPlaceholder('Ví dụ: báo cáo, codex (ngăn cách bằng dấu phẩy)').isVisible().catch(()=>false), false);

    assert.equal((await page.evaluate(() => window.__actions)).filter(a => a.name === 'completePersonalWorkAction').length, 1); // Opening never mutates work.
    await page.getByRole('button', { name: 'Đóng', exact: true }).click();
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(origin + '/?full=1');
    await page.locator('[data-work-row]').first().waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.equal(await page.locator('#personal-google-calendar-agenda').count(), 0);
    await page.getByRole('region',{name:'Chat nội bộ',exact:true}).waitFor();
    const leftHeading = await page.getByRole('complementary', { name: 'Menu hội thoại' }).getByRole('heading').boundingBox();
    const contentHeading = await page.getByRole('heading', { name: 'Công việc', exact: true }).boundingBox();
    assert.ok(Math.abs(leftHeading.y - contentHeading.y) <= 8, 'Pane headings align: '+JSON.stringify({leftHeading,contentHeading}));
    if (process.env.WORK_RESPONSIVE_SHOTS) await page.screenshot({ path: path.join(process.env.WORK_RESPONSIVE_SHOTS, 'work-workspace-desktop.png'), fullPage: true });
    const chatWidth = (await page.getByRole('region',{name:'Chat nội bộ',exact:true}).boundingBox()).width;
    const listWidth = (await page.getByRole('list', { name: 'Công việc', exact: true }).boundingBox()).width;
    assert.ok(chatWidth >= 350 && listWidth >= 280, 'Work list and shared chat both receive usable desktop width');
    if (process.env.WORK_RESPONSIVE_SHOTS) await page.screenshot({ path: path.join(process.env.WORK_RESPONSIVE_SHOTS, 'work-calendar-desktop.png'), fullPage: true });
    const navigation = page.getByRole('button', { name: 'Hiển thị công việc',exact:true });
    const chooseView=async label=>{if(page.viewportSize().width<=760){const select=page.getByRole('combobox',{name:'Trạng thái công việc',exact:true});if(!await select.isVisible())await page.getByRole('button',{name:'Bộ lọc và thao tác',exact:true}).click();const option=select.locator('option').filter({hasText:label}).first();await select.selectOption(await option.getAttribute('value'));await page.keyboard.press('Escape');}else{if(!await navigation.isVisible())await page.getByRole('button',{name:/^(Tìm kiếm và lọc|Bộ lọc và thao tác)$/}).click();await navigation.click();await page.getByRole('menuitem',{name:new RegExp('^'+label+' · \\d+$')}).click();}};
    await chooseView('Tất cả');
    assert.match(await page.locator('[data-mobile-header-secondary]').first().innerText(),/^Tất cả/);
    assert.equal(await page.getByRole('separator', { name: 'Điều chỉnh độ rộng menu công việc' }).count(),0);
    await page.locator('[aria-label="Khu vực công việc"]').getByRole('button',{name:'Thao tác khu vực',exact:true}).click();await page.getByRole('button',{name:'Tạo việc',exact:true}).click();
    await page.getByPlaceholder('Việc cần làm...').fill('Bản nháp đang nhập');
    await chooseView('Quá hạn');
    await row(28).waitFor(); assert.equal(await row(31).count(), 0);
    await chooseView('Sự kiện');
    await row(26).waitFor(); assert.equal(await row(28).count(), 0);
    await chooseView('Tất cả');
    assert.equal(await page.getByPlaceholder('Việc cần làm...').inputValue(), 'Bản nháp đang nhập');
    assert.equal(await page.evaluate(() => (window.__actions || []).length), 0);
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await page.getByRole('link',{name:'Công việc',exact:true}).first().click();

      await chooseView('Quá hạn'); await row(28).waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      if (process.env.WORK_RESPONSIVE_SHOTS) await page.screenshot({ path: path.join(process.env.WORK_RESPONSIVE_SHOTS, 'work-workspace-' + width + '.png'), fullPage: true });

      await chooseView('Tất cả');
    }
    await page.setViewportSize({ width: 1440, height: 1000 });

    await row(31).getByRole('button', { name: /^Lịch CV-31:/ }).click();
    const lastSchedule = page.getByRole('group', { name: 'Lịch CV-31', exact: true }); await lastSchedule.waitFor();
    const box = await lastSchedule.boundingBox(); assert.ok(box.x >= 0 && box.y >= 0 && box.y + box.height <= 1000);
    const touch = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Bangkok', hasTouch: true });
    const phone = await touch.newPage(); await phone.goto(origin + '/?entryEditor=1');
    await phone.locator('[data-work-row="shared"]').getByRole('button',{name:/^Mở CV-40:/}).waitFor();
    assert.equal(await phone.getByRole('button', { name: 'Đánh dấu hoàn thành CV-40' }).count(),0);
    const updateHint=phone.locator('[data-work-row="item-31"]').getByRole('button', { name: /^Có cập nhật:/ });
    // Touch focus must not open the tooltip before click toggles it.
    await updateHint.evaluate(el=>{el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'touch'}));el.focus();});
    assert.equal(await phone.getByRole('tooltip').count(),0,'pointer focus waits for the activation click');
    await updateHint.tap();
    await phone.getByRole('tooltip').waitFor(); await phone.touchscreen.tap(phone.viewportSize().width-2,2); await phone.getByRole('tooltip').waitFor({ state: 'hidden' });
    await phone.locator('[data-work-row="item-23"]').getByRole('button', { name: 'Người tạo Long. Thông tin thêm CV-23', exact: true }).tap();
    const recipients = phone.getByRole('group', { name: 'Thông tin thêm CV-23', exact: true });
    await recipients.waitFor();
    for (const name of ['Vi', 'Nam', 'Hoa']) assert.equal(await recipients.getByText(name, { exact: true }).count(), 1);
    await phone.touchscreen.tap(phone.viewportSize().width-2,2);
    for (const id of ['item-23', 'shared']) {
      await phone.goto(origin + '/?view=list&item=' + id);
      await phone.getByRole('dialog').waitFor();
      assert.equal(await phone.getByRole('dialog').getByRole('heading', { level: 2 }).innerText(), id === 'shared' ? 'Đầu việc được chia sẻ' : 'Tính tiền phí dịch vụ đồng hồ của An, Nam');

      await phone.getByRole('button', { name: '← Danh sách công việc', exact: true }).tap();
    }
    await phone.locator('[data-work-row="shared"]').getByRole('button', { name: 'Người tạo Vi. Thông tin thêm CV-40', exact: true }).tap();
    const scopedSharing = phone.getByRole('group', { name: 'Thông tin thêm CV-40', exact: true });
    await scopedSharing.waitFor();
    assert.equal(await scopedSharing.getByText('Vi', { exact: true }).count(), 1);
    assert.equal(await scopedSharing.getByText('Bạn · Xem đầu việc', { exact: true }).count(), 1);
    assert.equal(await scopedSharing.getByText('Nam', { exact: true }).count(), 0);
    // Saved work must close its editor even when optional Google sync failed.
    await phone.goto(origin+'/?view=list&item=item-29');
    await phone.getByRole('dialog').waitFor();
    await phone.evaluate(()=>{window.__calendarStatus='FAILED'});
    await phone.getByLabel(/^Nội dung cập nhật/).fill('500.000');
    await phone.getByRole('button',{name:'Lưu thay đổi',exact:true}).tap();
    await phone.getByRole('dialog').waitFor({state:'hidden'});
    assert.ok(await phone.getByText('Đã lưu công việc. Chưa đồng bộ Google Calendar; bạn có thể thử lại.',{exact:true}).isVisible());
    await phone.getByRole('button',{name:'Thử đồng bộ lại',exact:true}).tap();
    await phone.getByRole('button',{name:'Thử đồng bộ lại',exact:true}).waitFor({state:'hidden'});
    const saveCalls=await phone.evaluate(()=>window.__actions);
    assert.equal(saveCalls.filter(a=>a.name==='updatePersonalWorkAction').length,1);
    assert.equal(saveCalls.filter(a=>a.name==='syncPersonalWorkCalendarAction').length,1);
    assert.equal(saveCalls.find(a=>a.name==='updatePersonalWorkAction').input.updateBody,'500.000');
    const patch=saveCalls.find(a=>a.name==='updatePersonalWorkAction').input;
    assert.equal(patch.note,undefined,'unchanged note is not resent');
    assert.equal(patch.tags,undefined,'unchanged tags are not rewritten');
    assert.equal(patch.targets,undefined,'unchanged bindings are not reconciled');
    assert.equal(saveCalls.filter(a=>a.name==='replacePersonalWorkSharesAction').length,0,'unchanged shares create no extra save request');
    assert.equal(await phone.evaluate(()=>window.__fixture.items.find(item=>item.id==='item-29').note),'Ghi chú đầy đủ của công việc mẫu','patch save retains the stored note');
    await phone.goto(origin+'/?view=list&item=item-29');
    await phone.getByRole('dialog').waitFor();
    await phone.evaluate(()=>{window.__saveError=true});
    await phone.getByLabel(/^Nội dung cập nhật/).fill('Giữ nội dung khi lỗi');
    await phone.getByRole('button',{name:'Lưu thay đổi',exact:true}).tap();
    await phone.getByRole('dialog').getByRole('alert').waitFor();
    assert.match(await phone.getByRole('dialog').getByRole('alert').innerText(),/tải lại danh sách/);
    assert.equal(await phone.getByLabel(/^Nội dung cập nhật/).inputValue(),'Giữ nội dung khi lỗi');
    await touch.close();
    // Calendar agenda/settings were replaced by shared chat; schedule editing above remains covered.
    await page.goto(origin+'/?full=1');
    assert.equal(await page.getByRole('button',{name:'Cài đặt Google Calendar',exact:true}).count(),0);
    await page.goto(origin+'/?view=list&fullShare=1');
    const sharedFull=page.locator('[data-work-row="shared-full"]');
    await sharedFull.waitFor();
    assert.ok(await page.getByRole('button',{name:'Bộ lọc công việc: Tất cả',exact:true}).isVisible());
    assert.equal(await sharedFull.getByRole('button',{name:'Đánh dấu hoàn thành CV-41',exact:true}).count(),0);
    await page.getByRole('button',{name:/^Bộ lọc công việc:/}).click();
    const scopeControl=page.getByRole('combobox',{name:'Phạm vi công việc',exact:true});
    await scopeControl.selectOption('MINE');await sharedFull.waitFor({state:'hidden'});
    await scopeControl.selectOption('ALL');await sharedFull.waitFor();
    await page.reload();await page.locator('[data-work-row="shared-full"]').waitFor();
    assert.deepEqual(errors, []);
    console.log('PASS: actual personal-work client at 320/390/768/1440; category/title and reference placement; view/scope/category filters; event and viewer restrictions; schedule/context/update popovers; completion payload and read-only open; desktop shared-chat layout.');
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(e => { console.error(e); process.exitCode = 1; });



