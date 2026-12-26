import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { test } from 'node:test';
const source=readFileSync('public/ben-sw.js','utf8');
function worker(fetch, overrides={}){const events={};vm.runInNewContext(source,{self:{location:{origin:'https://example.test'},addEventListener:(name,fn)=>events[name]=fn,skipWaiting(){},clients:{claim(){}},...overrides},URL,Response,fetch,setTimeout,clearTimeout});return events;}

test('work push wakes every open surface with content-free hints after OS display',async()=>{
 const order=[],hints=[];
 const events=worker(undefined,{registration:{showNotification:async()=>order.push('display')},clients:{matchAll:async()=>[
  {postMessage(){throw Error('closed window');}},
  {focused:false,postMessage:data=>{order.push('hint');hints.push(data);}},
  {visibilityState:'hidden',postMessage:data=>hints.push(data)},
 ]}});
 let done;events.push({data:{json:()=>({type:'work',kind:'ASSIGNED',presentation:{version:1,title:'Private fixture',body:'Private body'}})},waitUntil:p=>{done=p;}});await done;
 assert.deepEqual(order,['display','hint']);assert.equal(hints.length,2);
 for(const hint of hints){assert.equal(hint.kind,'ASSIGNED');assert.deepEqual(Object.keys(hint).sort(),['kind','type']);}
});

test('failed window enumeration never prevents a visible delivered notification',async()=>{
 let shown=0,done;
 const events=worker(undefined,{registration:{showNotification:async()=>{shown++;}},clients:{matchAll:async()=>{throw Error('resume');}}});
 events.push({data:{json:()=>({type:'work',kind:'ASSIGNED'})},waitUntil:p=>{done=p;}});await done;assert.equal(shown,1);
});
test('Ben worker leaves APIs and other admin documents untouched',()=>{
 const events=worker(()=>{throw Error('Unexpected fetch');});
 for(const [mode,path] of [['cors','/api/admin/customer-assistant'],['navigate','/admin/watches'],['navigate','/login']])events.fetch({request:{method:"GET",mode,url:'https://example.test'+path},respondWith(){assert.fail('Must not intercept');}});
});
test('Ben navigation stays network-only and shows offline fallback without cached business data',async()=>{
 let response;const events=worker(async()=>{throw Error('offline');});
 events.fetch({request:{method:'GET',mode:'navigate',url:'https://example.test/admin/ben'},respondWith(r){response=r;}});
 const result=await response;assert.equal(result.status,503);assert.equal(result.headers.get('cache-control'),'no-store');assert.match(await result.text(),/Ben đang chờ kết nối/);
});
test('Ben has a distinct install identity and valid local icon entries',()=>{
 const manifest=JSON.parse(readFileSync('public/ben.webmanifest','utf8'));
 assert.equal(manifest.id,'/admin/ben');assert.equal(manifest.start_url,'/admin/ben');assert.equal(manifest.scope,'/admin/');
 for(const icon of manifest.icons)assert.ok(readFileSync('public'+icon.src).length>0);
 assert.ok(manifest.icons.some(icon=>icon.purpose==='maskable'));
});

test('Ben leaves other origins, writes and streamed API data outside the offline fallback',()=>{
 const events=worker(()=>{throw Error('Unexpected fetch');});
 for(const request of [{method:'GET',mode:'navigate',url:'https://other.test/admin/ben'},{method:'POST',mode:'navigate',url:'https://example.test/admin/ben'},{method:'GET',mode:'cors',url:'https://example.test/api/admin/customer-assistant'},{method:'GET',mode:'navigate',url:'https://example.test/admin/ben/extra'}])events.fetch({request,respondWith(){assert.fail('Must not intercept');}});
});
test('successful navigation and HTTP auth failures are returned without caching or masking errors',async()=>{
 for(const status of [200,401,503]){
  const expected=new Response('network result',{status});let promise;
  worker(async()=>expected).fetch({request:{method:'GET',mode:'navigate',url:'https://example.test/admin/ben'},respondWith(r){promise=r;}});
  assert.equal(await promise,expected);
 }
});

test('canonical Ben destination requests its protected manifest with browser credentials', () => {
 const work=readFileSync('src/app/(admin)/admin/personal-work/page.tsx','utf8');
 assert.match(work, /<link rel="manifest" href="\/ben\.webmanifest" crossOrigin="use-credentials"/);
});

test('Ben push ignores malformed payload and opens only a validated internal destination', async () => {
 const shown=[];const opened=[];
 const events=worker(undefined,{
  registration:{showNotification:async (title,options)=>shown.push({title,body:options.body,data:options.data})},
  clients:{matchAll:async()=>[],openWindow:async path=>opened.push(path)},
 });
 let work;
 events.push({data:{json(){throw Error('malformed');}},waitUntil(p){work=p;}});
 await work;
 assert.equal(shown[0].body,'Bạn có công việc mới');
 events.notificationclick({notification:{data:shown[0].data,close(){}},waitUntil(p){work=p;}});
 await work;
 assert.deepEqual(opened,['https://example.test/admin/ben']);
});

test('Ben shows a private generic message for work content updates', async () => {
 let pending;const shown=[];
 const events=worker(undefined,{registration:{showNotification:async(title,options)=>shown.push({title,...options})}});
 events.push({data:{json:()=>({type:'work',kind:'UPDATED',route:'/admin/personal-work?item=updated-work',tag:'update-id',body:'PRIVATE_UPDATE_BODY'})},waitUntil(p){pending=p;}});
 await pending;
 assert.equal(shown[0].body,'Công việc có cập nhật mới');assert.equal(shown[0].tag,'update-id');
 assert.ok(!JSON.stringify(shown).includes('PRIVATE_UPDATE_BODY'));
});

test('system availability push shows its bounded presentation and opens the existing Ben surface', async () => {
 let pending;const shown=[];
 const events=worker(undefined,{registration:{showNotification:async(title,options)=>shown.push({title,...options})}});
 events.push({data:{json:()=>({type:'work',kind:'SYSTEM_STOREFRONT',route:'/admin/ben',tag:'incident-1',presentation:{version:1,title:'Website đang lỗi',body:'Hai lần kiểm tra liên tiếp trả 504',actor:''}})},waitUntil(p){pending=p;}});
 await pending;
 assert.equal(shown[0].title,'Ben · Website đang lỗi');
 assert.equal(shown[0].body,'Hai lần kiểm tra liên tiếp trả 504');
 assert.equal(shown[0].data.route,'/admin/ben');
});

test('detailed updates identify the work and group successive updates without replay inflation',async()=>{
 let pending;const shown=[];let current;
 const events=worker(undefined,{registration:{getNotifications:async()=>current?[current]:[],showNotification:async(title,options)=>{current={title,...options};shown.push(current);}}});
 const push=async(tag,actor,group='work-update:u:cv50:full')=>{events.push({data:{json:()=>({type:'work',kind:'UPDATED',tag,group,route:'/admin/personal-work?item=cv50&entry=step1',presentation:{version:1,title:'CV-50 · CàLab',body:actor+' cập nhật “Lắp Camera”: Đã xong',actor}})},waitUntil(p){pending=p;}});await pending;};
 await push('a','Vi');assert.equal(shown[0].title,'Ben · CV-50 · CàLab');assert.match(shown[0].body,/Vi cập nhật/);assert.equal(shown[0].data.route,'/admin/personal-work?view=list&item=cv50&entry=step1');
 await push('b','Long');assert.equal(shown[1].body,'Vi và Long có 2 cập nhật mới');assert.equal(shown[1].tag,shown[0].tag);
 await push('b','Long');assert.equal(shown.length,3,'every push refreshes a visible card');assert.equal(shown[2].data.grouped.count,2,'replaying the latest activity does not increment the count');assert.equal(shown[2].silent,true);assert.equal(shown[2].renotify,false);
});

test('notification grouping lookup failure still displays the delivered push',async()=>{
 let pending;const shown=[];
 const events=worker(undefined,{registration:{getNotifications:async()=>{throw Error('unavailable')},showNotification:async(title,options)=>shown.push({title,...options})}});
 events.push({data:{json:()=>({type:'work',kind:'UPDATED',tag:'new',group:'work-update:user:work:full',presentation:{version:1,title:'Work',body:'Changed',actor:'User'}})},waitUntil(p){pending=p;}});
 await pending;assert.equal(shown.length,1);assert.equal(shown[0].data.grouped.count,1);
});

test('a failed notification does not poison subsequent delivery',async()=>{
 let attempts=0,pending;const shown=[];
 const events=worker(undefined,{registration:{showNotification:async(title,options)=>{attempts++;if(attempts===1)throw Error('temporary device failure');shown.push({title,...options});}}});
 const push=()=>{events.push({data:{json:()=>({type:'assignment'})},waitUntil(p){pending=p;}});return pending;};
 await assert.rejects(push(),/temporary device failure/);await push();assert.equal(attempts,2);assert.equal(shown.length,1);
});

for(const route of ['/admin/personal-work?entry=e','/admin/personal-work?item=a&entry=../secret','/admin/personal-work?item=a&entry=e&entry=f'])test('invalid entry destination is rejected: '+route,async()=>{
 let pending;const shown=[];const events=worker(undefined,{registration:{showNotification:async(_title,options)=>shown.push(options)}});
 events.push({data:{json:()=>({type:'work',kind:'UPDATED',route})},waitUntil(p){pending=p;}});await pending;assert.equal(shown[0].data.route,'/admin/ben');
});

for (const [route,expected] of [["/admin/personal-work?item=fixture","/admin/personal-work?view=list&item=fixture"],["https://evil.invalid","/admin/ben"],["/admin/ben/work/fixture","/admin/ben/work/fixture"]]) test(`push click validates ${route}`,async()=>{
 let work;const opened=[];const shown=[];
 const events=worker(undefined,{registration:{showNotification:async(t,o)=>shown.push(o)},clients:{matchAll:async()=>[],openWindow:async p=>opened.push(p)}});
 events.push({data:{json:()=>({kind:"REMINDER",route,tag:"stable",title:"private customer data"})},waitUntil(p){work=p;}});await work;
 assert.equal(shown[0].body,"Bạn có lịch công việc hoặc sự kiện cần nhắc");assert.equal(shown[0].tag,"stable");assert.ok(!JSON.stringify(shown).includes("private customer data"));
 events.notificationclick({notification:{data:shown[0].data,close(){}},waitUntil(p){work=p;}});await work;assert.deepEqual(opened,['https://example.test'+expected]);
});

test('legacy assignment notifications open the mobile work list', async () => {
 const opened=[];let work, notification;
 const events=worker(undefined,{
  registration:{showNotification:async (_,options)=>{notification=options}},
  clients:{matchAll:async()=>[],openWindow:async path=>opened.push(path)},
 });
 events.push({data:{json:()=>({type:'assignment'})},waitUntil(p){work=p}});
 await work;
 events.notificationclick({notification:{...notification,close(){}},waitUntil(p){work=p}});
 await work;
 assert.deepEqual(opened,['https://example.test/admin/personal-work?view=list']);
});

async function click(route, clients) {
 let pending, closed=false;
 const events=worker(undefined,{clients});
 events.notificationclick({notification:{data:route===undefined?undefined:{route},close(){closed=true}},waitUntil(p){pending=p}});
 await pending;assert.ok(closed);
}
for(const route of ['/admin/personal-work?view=list&item=item-23','/admin/personal-work?item=item-23&view=list'])test(`canonical list keeps item: ${route}`,async()=>{
 const opened=[];await click(route,{matchAll:async()=>[],openWindow:async url=>{opened.push(url)}});
 assert.deepEqual(opened,['https://example.test/admin/personal-work?view=list&item=item-23']);
});
for(const route of ['//evil.invalid/admin/ben','/admin/personal-work?item=../private','/admin/personal-work?item=a%2Fb','/admin/personal-work?item=a&item=b','/admin/personal-work?view=list&view=list','/admin/personal-work?view=all','/admin/personal-work?next=https://evil.invalid','/admin/personal-work?item=','/admin/personal-work#x','/admin/ben/work/%2e%2e','/admin/ben/work/a%5Cb'])test(`reject unsafe click destination: ${route}`,async()=>{
 const opened=[];await click(route,{matchAll:async()=>[],openWindow:async url=>{opened.push(url)}});
 assert.deepEqual(opened,['https://example.test/admin/ben']);
});
test('old displayed notification without route opens work list',async()=>{
 const opened=[];await click(undefined,{matchAll:async()=>[],openWindow:async url=>{opened.push(url)}});
 assert.deepEqual(opened,['https://example.test/admin/personal-work?view=list']);
});
test('focuses the returned navigated client, preserves item and avoids unrelated windows',async()=>{
 const calls=[];
 await click('/admin/personal-work?item=item-23',{matchAll:async()=>[
 {url:'https://evil.invalid/admin/ben',navigate(){assert.fail('external client')}},
 {url:'invalid',navigate(){assert.fail('invalid client')}},
 {url:'https://example.test/admin/orders/new',navigate(){assert.fail('order draft')}},
 {url:'https://example.test/admin/ben',navigate(){assert.fail('prefer matching list')}},
 {url:'https://example.test/admin/personal-work?view=list&item=old',navigate:async url=>{calls.push(url);return {focus:async()=>calls.push('focused returned client')}},focus(){assert.fail('old client')}}
 ],openWindow(){assert.fail('must reuse client')}});
 assert.deepEqual(calls,['https://example.test/admin/personal-work?view=list&item=item-23','focused returned client']);
});
for(const failure of ['null','navigate rejects','focus rejects'])test(`mobile resume fallback when ${failure}`,async()=>{
 const opened=[];let focused=false;
 await click('/admin/personal-work?item=shared',{matchAll:async()=>[{url:'https://example.test/admin/ben',navigate:async()=>{
 if(failure==='navigate rejects')throw Error('closed');
 return failure==='null'?null:{focus:async()=>{throw Error('vanished')}};
 }}],openWindow:async url=>{opened.push(url);return {focus:async()=>{focused=true}}}});
 assert.deepEqual(opened,['https://example.test/admin/personal-work?view=list&item=shared']);assert.ok(focused);
});
test('cold launch works even if window enumeration fails',async()=>{
 const opened=[];await click('/admin/personal-work',{matchAll:async()=>{throw Error('resume')},openWindow:async url=>{opened.push(url)}});
 assert.deepEqual(opened,['https://example.test/admin/personal-work?view=list']);
});
test('recognized work pushes without route use list and ignore inherited label keys',async()=>{
 for(const payload of [{kind:'SHARED'},{type:'assignment'},{type:'work'},{kind:'toString'},null,5]){
 let pending,shown;const events=worker(undefined,{registration:{showNotification:async(_,o)=>{shown=o}}});
 events.push({data:{json:()=>payload},waitUntil(p){pending=p}});await pending;
 assert.equal(shown.data.route,payload && (payload.kind==='SHARED'||payload.type)?'/admin/personal-work?view=list':'/admin/ben');
 assert.equal(typeof shown.body,'string');
 }
});

// Android masks badge alpha; a fully opaque application logo becomes a square.
test('all Ben push variants use a dedicated Android badge, never an untrusted payload image',async()=>{
 for(const payload of [{},{type:'work',kind:'INTERNAL_CHAT',presentation:{version:1,title:'Chat',body:'Message'},badge:'https://untrusted.invalid/logo.png'}]){
  let pending,shown;const events=worker(undefined,{registration:{showNotification:async(_,options)=>{shown=options}}});
  events.push({data:{json:()=>payload},waitUntil(p){pending=p;}});await pending;
  assert.equal(shown.badge,'/ben/notification-badge-v1.png');assert.equal(shown.icon,'/ben/icon-192.png');assert.notEqual(shown.badge,shown.icon);
 }
});
test('Android badge is a 96px white alpha mask with transparent padding',async()=>{
 const {default:sharp}=await import('sharp');const {data,info}=await sharp('public/ben/notification-badge-v1.png').ensureAlpha().raw().toBuffer({resolveWithObject:true});
 assert.equal(info.width,96);assert.equal(info.height,96);assert.equal(info.channels,4);
 let visible=0,transparent=0;for(let y=0;y<96;y++)for(let x=0;x<96;x++){const i=(y*96+x)*4,a=data[i+3];if(a){visible++;assert.equal(data[i],255);assert.equal(data[i+1],255);assert.equal(data[i+2],255);}else transparent++;if(x<8||x>=88||y<8||y>=88)assert.equal(a,0,'transparent safety margin');}
 assert(visible>500&&transparent>visible,'recognizable glyph without an opaque canvas');
 const library=readFileSync('src/domains/shared/ui/icons/AndroidNotificationBadge.tsx','utf8');assert(library.includes('/ben/notification-badge-v1.png'),'catalog previews the shipped badge');
});
