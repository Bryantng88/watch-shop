/* eslint-disable @typescript-eslint/no-require-imports -- Real roster geometry and portaled group actions. */
const {build}=require('../lib/admin-fixture-esbuild.cjs'),{chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright'),assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
(async()=>{
 const root=path.resolve(__dirname,'../..');
 const baseCss=(await require('postcss')([require('tailwindcss')({content:[path.join(root,'src/app/(admin)/admin/_client/**/*.{ts,tsx}'),path.join(root,'src/domains/shared/ui/admin-design-contract/**/*.{ts,tsx}')],corePlugins:{preflight:true}})]).process('@tailwind base;@tailwind utilities;',{from:undefined})).css;
 const built=await build({stdin:{resolveDir:root,loader:'tsx',contents:`import React from'react';import{AdminNavigationProfileProvider}from'./src/domains/shared/ui/admin-design-contract/AdminNavigationProfile';import Topbar from'./src/app/(admin)/admin/_client/AdminTopBar';import{AdminTopNavigation}from'./src/app/(admin)/admin/_client/AdmidSideBar';import{AdminNavigationHistoryProvider}from'./src/domains/shared/ui/navigation/AdminNavigationHistory';import{AdminShellHeadingProvider}from'./src/domains/shared/ui/admin-design-contract/AdminShellHeading';import{AdminManagementPage}from'./src/domains/shared/ui/admin-design-contract/AdminManagement';import{ADMIN_CHAT_WORKSPACE_FRAME}from'./src/domains/shared/ui/admin-design-contract/AdminWorkspaceFrame';import workStyles from'./src/domains/personal-work/ui/PersonalWorkList.module.css';import{createRoot}from'react-dom/client';import{WorkChatLayout}from'./src/domains/internal-chat/ui/WorkChatLayout';import{MobileBusinessProvider}from'./src/domains/shared/ui/navigation/MobileBusinessNavigation';import{ADMIN_DARK_COLORS}from'./src/domains/shared/ui/admin-design-contract/admin-ui.foundation';localStorage.setItem('admin:navigation-profile:v1:owner',location.search.includes('dark')?'dark':'simple');if(location.search.includes('dark'))for(const[k,v]of Object.entries(ADMIN_DARK_COLORS))document.documentElement.style.setProperty('--admin-color-'+k,v);createRoot(document.getElementById('root')).render(<MobileBusinessProvider permissions={[]} admin><AdminNavigationProfileProvider userId="owner"><AdminNavigationHistoryProvider><AdminShellHeadingProvider><div style={{height:"100dvh",display:"flex",flexDirection:"column"}}><div className="desktopTopbar"><Topbar user={{id:"owner",name:"Long",roles:["ADMIN"]}} navigation={<AdminTopNavigation user={{permissions:[],roles:["ADMIN"]}}/>}/></div><main className={ADMIN_CHAT_WORKSPACE_FRAME} style={{flex:1,minHeight:0,overflow:"hidden"}}><AdminManagementPage title="Quản lý công việc" className={workStyles.workspacePage} hideHeadingOnMobile><WorkChatLayout userId="owner"><p>Công việc</p></WorkChatLayout></AdminManagementPage></main></div></AdminShellHeadingProvider></AdminNavigationHistoryProvider></AdminNavigationProfileProvider></MobileBusinessProvider>);`},bundle:true,write:false,format:'iife',jsx:'automatic',plugins:[{name:'next-fixture',setup(b){b.onResolve({filter:/^next\/(navigation|image)$/},a=>({path:a.path,namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},a=>({loader:'tsx',resolveDir:root,contents:a.path.endsWith('navigation')?'const params=new URLSearchParams(location.search);export const useSearchParams=()=>params;export const usePathname=()=>"/admin/personal-work";const router={push:()=>{},replace:()=>{},prefetch:()=>{}};export const useRouter=()=>router;':`import React from'react';import{AdminNavigationProfileProvider}from'./src/domains/shared/ui/admin-design-contract/AdminNavigationProfile';import Topbar from'./src/app/(admin)/admin/_client/AdminTopBar';import{AdminTopNavigation}from'./src/app/(admin)/admin/_client/AdmidSideBar';import{AdminNavigationHistoryProvider}from'./src/domains/shared/ui/navigation/AdminNavigationHistory';import{AdminShellHeadingProvider}from'./src/domains/shared/ui/admin-design-contract/AdminShellHeading';import{AdminManagementPage}from'./src/domains/shared/ui/admin-design-contract/AdminManagement';import{ADMIN_CHAT_WORKSPACE_FRAME}from'./src/domains/shared/ui/admin-design-contract/AdminWorkspaceFrame';import workStyles from'./src/domains/personal-work/ui/PersonalWorkList.module.css';export default function Image({unoptimized,...props}){return <img {...props}/>} `}));}}]});
 const people=['Long','Đạt','Vi','An','Ngân'].map((name,i)=>({id:i?'peer'+i:'owner',name,active:true,avatarUrl:'/fixture-avatar.svg'}));
 const message={senderId:'peer1',senderName:'Đạt',body:'Tin mới nhất',createdAt:new Date().toISOString()};
 const group={id:'group',kind:'COMMON',name:'Quản trị Vintic',memberIds:people.map(p=>p.id),accessRevision:'group:1',version:1,latestSequence:'0',lastReadSequence:'0',unreadCount:0,lastMessage:message,muted:false};
 const rooms=[group,{...group,id:'direct',kind:'DIRECT',other:people[1],name:'Đạt'},{...group,id:'vault',kind:'DIRECT',other:people[0],isVault:true,name:'Kho riêng',lastMessage:{...message,senderId:null,isBen:true,body:'Ben đã trả lời'}}];
 const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');const json=value=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value));};
  if(u.pathname==='/app.js'){res.setHeader('Content-Type','text/javascript');return res.end(built.outputFiles.find(f=>f.path.endsWith('.js')).text);}
  if(u.pathname.endsWith('.svg')||u.pathname==='/ben/avatar.jpg'){res.setHeader('Content-Type','image/svg+xml');return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#a3b8cb"/><circle cx="32" cy="24" r="12" fill="#edf3fb"/><path d="M8 64a24 24 0 0148 0" fill="#edf3fb"/></svg>');}
  if(u.pathname.startsWith('/api/')){
   if(u.pathname==='/api/admin/notifications')return json({userId:'owner',unreadCount:0});
   if(req.method==='POST')return json({ok:true});
   if(u.searchParams.has('conversationId'))return json({items:[],hasOlder:false,hasNewer:false,readStates:[],recipientIds:people.map(p=>p.id),typing:[]});
   return json({userId:'owner',people,conversations:rooms,canCreateGroup:true,managedGroups:[group],managedGroup:group});
  }
  res.setHeader('Content-Type','text/html');res.end('<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+baseCss+'</style><style>body{margin:0;font:14px Arial;background:var(--admin-color-canvas,#fff);color:var(--admin-color-text,#18283c)}*{box-sizing:border-box}#root{height:100dvh}@media(max-width:760px){.desktopTopbar{display:none}}</style><div id="root"></div><script src="/app.js"></script>');
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});
 try{for(const width of [320,390,760,768,1024,1440,1920])for(const theme of ['simple','dark']){
  const p=await browser.newPage({viewport:{width,height:844}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+'/?'+theme);
  const nav=p.getByRole('navigation',{name:'Danh sách hội thoại'}),vault=nav.getByRole('button',{name:'Kho riêng',exact:true}),groupRow=nav.getByRole('button',{name:group.name,exact:true}),peer=nav.getByRole('button',{name:'Nhắn riêng với Đạt',exact:true});await peer.waitFor();
  const identities=[];for(const row of [vault,groupRow,peer]){const identity=await row.locator('[class*=navAvatar]').boundingBox();identities.push(identity);assert.equal(identity.width,width>760?36:56);assert.equal(identity.height,identity.width);}
  assert.equal(await peer.locator('[class*=navTop] b').evaluate(e=>getComputedStyle(e).fontSize),width>760?'14px':'15px');
  const normal=await peer.locator('[class*=avatar]').last().boundingBox(),ben=await vault.locator('img').boundingBox();assert.equal(ben.width,normal.width);assert.equal(ben.height,normal.height);
  const bounds=identities[1],cluster=await groupRow.locator('[class*=groupAvatar]').first().boundingBox();assert.equal(cluster.width,bounds.width);assert.equal(cluster.height,bounds.height);for(const child of await groupRow.locator('[class*=groupAvatar] > *').all()){const b=await child.boundingBox();assert(b.width>10&&b.height>10,'group tiles remain visible');assert(b.x>=bounds.x-.5&&b.y>=bounds.y-.5&&b.x+b.width<=bounds.x+bounds.width+.5&&b.y+b.height<=bounds.y+bounds.height+.5,'group tiles stay inside one square slot');}
  const copyX=await Promise.all([vault,groupRow,peer].map(row=>row.locator('[class*=navCopy]').boundingBox().then(b=>b.x)));assert(copyX.every(x=>Math.abs(x-copyX[0])<1),'identity labels share one leading alignment');
  if(width>760){
    await peer.click();
    const shell=p.locator('.desktopTopbar header').first(),shellBounds=await shell.boundingBox();assert.equal(shellBounds.height,49,'compact topbar is 48px plus border');
    const workspace=p.locator('[data-chat-workspace]'),panel=workspace.locator(':scope > [class*=workPanel]'),thread=panel.locator(':scope > [class*=workspaceChat]'),work=workspace.getByLabel('Khu vực công việc',{exact:true});
    const compact=width<1000;
    if(compact)assert.equal(await work.isVisible(),false,"compact starts with chat visible");else await work.waitFor();
    const whole=await workspace.boundingBox(),side=await workspace.locator(':scope > aside').boundingBox(),room=await panel.locator('[class*=roomHeader]').boundingBox();
    assert(Math.abs(whole.y-(shellBounds.y+shellBounds.height))<1,'workspace seams meet the global header');
    assert(Math.abs(whole.y-side.y)<1&&Math.abs(side.y+side.height-(whole.y+whole.height))<1,'roster divider spans workspace height');
    assert(Math.abs(whole.y+whole.height-844)<1,'pane dividers reach viewport bottom');
    const rosterHeader=await workspace.locator('[data-admin-navigation-header]').boundingBox(),firstRow=await nav.getByRole('button',{name:'Thông báo',exact:true}).boundingBox();assert.equal(rosterHeader.height,64,'roster heading shares workspace height');assert(Math.abs(firstRow.y-rosterHeader.y-rosterHeader.height-12)<1,'first conversation follows heading without a blank band');const title=await workspace.locator('[data-admin-navigation-header] h2').boundingBox();assert(Math.abs(title.x-(await nav.getByRole('button',{name:'Thông báo',exact:true}).locator('img, [class*=avatar]').first().boundingBox()).x)<2,'heading aligns with leading identity');
    assert(Math.abs(room.x-(side.x+side.width))<1,'chat header divider meets roster divider');
    if(compact){
      const rosterWidth=(await nav.boundingBox()).width;
      assert.equal(await workspace.getAttribute('data-chat-layout'),'compact');
      assert(Math.abs(room.x+room.width-whole.x-whole.width)<1,'compact chat fills available content track');
      await p.getByRole('button',{name:'Hiển thị công việc',exact:true}).click();await work.waitFor({state:'visible'});
      assert.equal(await panel.isVisible(),false,'compact Work replaces chat rather than squeezing it');
      const workBox=await work.boundingBox();assert(Math.abs(workBox.x-side.x-side.width)<1,'compact Work meets roster seam');assert(Math.abs(workBox.x+workBox.width-whole.x-whole.width)<1,'compact Work fills available content');
      await peer.click();await panel.waitFor({state:'visible'});assert.equal(await work.isVisible(),false);
      const chat=await thread.boundingBox(),composer=await panel.locator('[class*=composerArea]').boundingBox();
      assert(Math.abs(chat.x+chat.width-whole.x-whole.width)<1,'returning compact chat fills the track');
      assert(Math.abs(composer.x+composer.width-whole.x-whole.width)<1,'compact composer fills the track');
      assert(Math.abs(chat.height-whole.height)<1,'compact chat fills workspace height');
      assert(composer.y+composer.height<=whole.y+whole.height+1,'compact composer stays within viewport');
      assert(Math.abs((await nav.boundingBox()).width-rosterWidth)<1,'compact switching preserves roster width');
    }else{
    assert(Math.abs(room.x+room.width-(await work.boundingBox()).x)<1,'chat header divider meets Work divider');
    const split=await panel.boundingBox(),rosterWidth=(await nav.boundingBox()).width;
    await p.getByRole('button',{name:'Ẩn công việc',exact:true}).click();await p.waitForFunction(()=>document.querySelector('[data-chat-workspace]')?.getAttribute('data-work-visible')==='false');
    assert.equal(await work.isVisible(),false);
    const frame=await workspace.boundingBox(),expanded=await panel.boundingBox(),chat=await thread.boundingBox(),composer=await panel.locator('[class*=composerArea]').boundingBox();
    assert(expanded.width>split.width+100,'hidden Work gives its full track back to chat');
    assert(Math.abs(chat.x+chat.width-(frame.x+frame.width))<1,'chat reaches the available right edge without a leftover gutter');
    assert(Math.abs(composer.x+composer.width-(frame.x+frame.width))<1,'composer grows with the chat');
    assert(Math.abs(chat.height-frame.height)<1,'chat fills the bounded workspace height');
    assert(composer.y+composer.height<=frame.y+frame.height+1,'composer stays inside the current display limit');
    const afterRosterWidth=(await nav.boundingBox()).width;assert(Math.abs(afterRosterWidth-rosterWidth)<1,'roster width stays steady when work is toggled '+JSON.stringify({width,theme,rosterWidth,afterRosterWidth,layout:await workspace.getAttribute('data-chat-layout'),style:await workspace.getAttribute('style')}));
    if(width===1920&&theme==='dark'){await fs.mkdir(path.join(root,'.generated/roster-262'),{recursive:true});await p.screenshot({path:path.join(root,'.generated/roster-262','desktop-expanded-1920.png')});}
    await p.getByRole('button',{name:'Hiển thị công việc',exact:true}).click();await work.waitFor({state:'visible'});assert(Math.abs((await panel.boundingBox()).width-split.width)<1,'opening Work restores the split layout');
    }
    await groupRow.click();
  }
  for(const [name,title]of [['Tạo nhóm','Tạo nhóm'],['Các nhóm bạn quản lý','Các nhóm bạn quản lý']]){
   const trigger=p.getByRole('button',{name:name==='Tạo nhóm'?'Thao tác khu vực':'Thao tác khu vực',exact:true});if(name!=='Tạo nhóm'){await p.mouse.move(0,840);const circle=await trigger.evaluate(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return {radius:s.borderRadius,width:r.width,height:r.height,background:s.backgroundColor,viewport:innerWidth,expanded:e.getAttribute("aria-expanded"),header:e.closest("header")?.className,variable:s.getPropertyValue("--workspace-overflow-background"),active:s.getPropertyValue("--workspace-overflow-active")};});assert(circle.radius==='50%'&&Math.abs(circle.width-circle.height)<1&&(width<=760?circle.background==='rgba(0, 0, 0, 0)':circle.background!=='rgba(0, 0, 0, 0)'),'mobile overflow is transparent; desktop retains its filled circle '+JSON.stringify({width,theme,...circle}));}await trigger.click();const button=p.getByRole('button',{name,exact:true});await p.mouse.move(0,840);const before=await button.evaluate(e=>getComputedStyle(e).backgroundColor);await button.hover();await p.waitForTimeout(160);const after=await button.evaluate(e=>getComputedStyle(e).backgroundColor);assert.notEqual(after,before,'group tools show hover feedback');
   assert(await button.evaluate(e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===e;}),'group tool is not covered');
   await button.click();const dialog=p.getByRole('dialog',{name:title,exact:true});await dialog.waitFor();if(name==='Tạo nhóm')await dialog.getByRole('textbox',{name:'Tên nhóm'}).fill('Nhóm thử');else await dialog.getByRole('button',{name:/Quản trị Vintic/}).waitFor();
   await dialog.getByRole('button',{name:'Đóng cửa sổ',exact:true}).click();await dialog.waitFor({state:'detached'});await p.keyboard.press('Tab');await trigger.focus();assert(await trigger.evaluate(e=>getComputedStyle(e).outlineStyle!=='none'),'group tools expose keyboard focus');await trigger.blur();
  }
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(errors,[]);
  if(width===1440&&theme==='dark'||width===390&&theme==='simple'){await fs.mkdir(path.join(root,'.generated/roster-262'),{recursive:true});await p.evaluate(()=>document.activeElement?.blur());await p.screenshot({path:path.join(root,'.generated/roster-262',`${theme}-${width}.png`)});}
  await p.close();
 }console.log('PASS compact shell, continuous pane seams, desktop 36px identities/readable copy, unchanged mobile slots, full-width/full-height chat on Work collapse and split restore, bounded groups and header actions at 320/390/760/768/1024/1440/1920 in Simple/Midnight');}finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(error=>{console.error(error);process.exitCode=1});
