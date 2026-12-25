/* eslint-disable @typescript-eslint/no-require-imports -- Real mention renderer, sender-label ownership and stylesheet cascade regression. */
const fs=require('node:fs/promises'),assert=require('node:assert/strict'),ts=require('typescript');
const {build}=require('../lib/admin-fixture-esbuild.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const postcss=require('postcss'),tailwind=require('tailwindcss');
const contract='src/domains/shared/ui/admin-design-contract/';

(async()=>{
 const source=await fs.readFile('src/domains/internal-chat/ui/InternalChatPanel.tsx','utf8');
 const tree=ts.createSourceFile('panel.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),renderers=[];
 function visit(node){if(ts.isVariableDeclaration(node)&&node.name.getText(tree)==='renderText')renderers.push(node.initializer.getText(tree));ts.forEachChild(node,visit);}visit(tree);
 assert.equal(renderers.length,1,'exercise the production mention renderer, not a copy');
 const fixture=`import React from'react';import{createRoot}from'react-dom/client';import styles from'./src/domains/internal-chat/ui/InternalChat.module.css';import{simplePaletteColors,ADMIN_SIMPLE_PALETTES}from'./${contract}AdminSimplePalette';import{ADMIN_DARK_COLORS}from'./${contract}admin-ui.foundation';
 window.mentionFixture={styles,palettes:ADMIN_SIMPLE_PALETTES,colors:simplePaletteColors,dark:ADMIN_DARK_COLORS};
 const people=[{id:'dat',name:'Đạt'},{id:'vi',name:'Vi'},{id:'an',name:'Nguyễn Văn An'}];const renderText=${renderers[0]};
 const messages=[{id:'own',body:'@Đạt nay có qua không',mentionedUserIds:['dat'],own:true},{id:'incoming',body:'@Vi kiểm tra giúp mình nhé',mentionedUserIds:['vi'],senderName:'Đạt (Kỹ thuật)'},{id:'names',body:'Nhờ @Nguyễn Văn An và @Vi kiểm tra.',mentionedUserIds:['an','vi']},{id:'caption',body:'@Vi cái này sao rồi',mentionedUserIds:['vi'],own:true,photo:true},{id:'incoming-photo',body:'@Đạt ảnh kiểm tra đây',mentionedUserIds:['dat'],photo:true,senderName:'Vi (Quản lý bán hàng)'},{id:'plain',body:'@Vi là chữ thường khi chưa chọn người nhận.',mentionedUserIds:[]},{id:'ben',body:'@Ben giúp mình tìm đồng hồ',mentionedUserIds:[]}];
 const host=window.mentionHost||'workspace';createRoot(document.getElementById('root')).render(<main className="admin-ui"><p className="fixture-note">Tên người gửi và mention · Dữ liệu mẫu</p><section className={styles.root+' '+(host==='dock'?styles.dock:styles.workspaceChat)} style={{position:'relative',width:'100%',height:'auto',minHeight:0,margin:0,inset:'auto'}}><div className={styles.messages}>{messages.map(message=><article className={styles.message} data-own={message.own||undefined} data-media={message.photo||undefined} data-message-id={message.id} key={message.id}><div className={styles.messageBody}>{!message.own&&<span className={styles.senderLabel}>{message.senderName||"Nguyễn Văn An"}</span>}{message.photo&&<div className="fixture-photo" aria-label="Ảnh đính kèm mẫu"/>}<div className={styles.body}>{renderText(message)}</div><time className={styles.bubbleStamp}>16:11</time></div></article>)}</div></section></main>);`;
 await fs.mkdir('.generated/mention-colors',{recursive:true});
 const built=await build({stdin:{contents:fixture,loader:'tsx',resolveDir:process.cwd()},bundle:true,write:false,platform:'browser',format:'iife',jsx:'automatic'});
 const js=built.outputFiles.find(file=>file.path.endsWith('.js')).text;
 const moduleCSS=built.outputFiles.find(file=>file.path.endsWith('.css')).text;
 const globals=(await postcss([tailwind({content:[{raw:fixture,extension:'tsx'}],theme:{extend:{}},plugins:[]})]).process(await fs.readFile('src/app/globals.css','utf8'),{from:'src/app/globals.css'})).css;
 const sharedCSS=globals+await fs.readFile(contract+'AdminAppearance.css','utf8')+await fs.readFile(contract+'AdminSimpleInteractions.css','utf8');
 const layout='body{margin:0;background:var(--admin-color-canvas,#fff);font:14px Arial;color:var(--admin-color-text,#18283c)}main{max-width:900px;margin:auto;padding:20px}.fixture-note{font:12px Arial;color:var(--admin-color-muted,#64748b);margin-bottom:20px}.fixture-photo{width:220px;max-width:100%;height:100px;background:#dbe5ef;border-radius:6px;margin-bottom:8px}*{animation:none!important;transition:none!important}@media(max-width:760px){main{padding:12px}}';
 const rgb=value=>value.match(/[\d.]+/g).slice(0,3).map(Number),luminance=value=>rgb(value).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0),contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});let cases=0;
 try{
  for(const palette of ['gray','blue','purple','dark'])for(const width of [1280,390])for(const host of ['workspace','dock'])for(const order of ['global-first','global-last']){
   const page=await browser.newPage({viewport:{width,height:960},isMobile:width===390,hasTouch:width===390});page.setDefaultTimeout(5000);const errors=[];page.on('pageerror',error=>errors.push(error.message));
   await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div>');await page.evaluate(host=>{window.mentionHost=host;},host);
   await page.addScriptTag({content:js});await page.locator('[data-message-id="own"]').waitFor();
   await page.evaluate(({palette,width,host})=>{
    const f=window.mentionFixture,dark=palette==='dark';document.documentElement.dataset.adminAppearance=dark?'dark':'simple';if(!dark&&width>760)document.documentElement.dataset.adminPalette=palette;else document.documentElement.removeAttribute('data-admin-palette');
    const light={canvas:'#fff',text:'#18283c',body:'#334155',muted:'#64748b',softSurface:'#f6f8fb',divider:'#dce4ee',controlBorder:'#cbd5e1',link:'#1d4ed8',focusSurface:'#edf3fb',...(!dark&&width>760?f.colors(palette):{})};
    const colors=dark?{...f.dark}:light;
    for(const [key,value]of Object.entries(colors))document.documentElement.style.setProperty('--admin-color-'+key,value);
    const root=document.querySelector('section');root.classList.toggle(f.styles.dock,host==='dock');root.classList.toggle(f.styles.workspaceChat,host!=='dock');
   },{palette,width,host});
   await page.addStyleTag({content:(order==='global-first'?sharedCSS+moduleCSS:moduleCSS+sharedCSS)+layout});
   await page.locator('[data-message-id="own"]').waitFor();assert.deepEqual(errors,[]);
   const expected=palette==='dark'?'rgb(147, 197, 253)':'rgb(29, 78, 216)';
   for(const id of ['own','incoming','names','caption','incoming-photo','ben']){
    const mentions=page.locator('[data-message-id="'+id+'"] [class*="mention"]');assert.equal(await mentions.count(),id==='names'?2:1);
    for(const mention of await mentions.all()){
     const state=await mention.evaluate(e=>{const s=getComputedStyle(e),body=e.closest('[class*=body]'),bubble=e.closest('[class*=messageBody]');return{color:s.color,body:getComputedStyle(body).color,background:getComputedStyle(body).backgroundColor==='rgba(0, 0, 0, 0)'?getComputedStyle(bubble).backgroundColor:getComputedStyle(body).backgroundColor,weight:s.fontWeight,text:e.textContent,tabindex:e.getAttribute('tabindex')};});
     assert.equal(state.color,expected,`${palette}/${width}/${host}/${order}/${id}: confirmed mention keeps semantic blue`);assert.notEqual(state.color,state.body);assert.equal(state.weight,'500');assert.equal(state.tabindex,null);assert(state.text.startsWith('@'));
     if(!state.background.includes('0, 0, 0, 0'))assert(contrast(state.color,state.background)>=4.5,'mention contrast against its message surface');cases++;
    }
   }
   const labels=page.locator('[class*=senderLabel]');assert.equal(await labels.count(),5);
   for(const label of await labels.all()){
    const state=await label.evaluate(e=>{const s=getComputedStyle(e),stamp=e.parentElement.querySelector('time');return{color:s.color,metadata:getComputedStyle(stamp).color,weight:s.fontWeight,size:s.fontSize,text:e.textContent};});
    assert.equal(state.color,state.metadata,'sender names retain the neutral metadata color');assert.notEqual(state.color,expected,'sender names are distinct from blue mentions');assert.equal(state.weight,'500');assert.equal(state.size,'11px');assert(state.text.length);cases++;
   }
   assert.equal(await page.locator('[data-message-id="plain"] [class*="mention"]').count(),0,'typing @name without confirmed mention metadata stays plain text');
   assert.equal(await page.locator('[data-message-id="plain"] [class*=body]').innerText(),'@Vi là chữ thường khi chưa chọn người nhận.');
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   if(palette==='gray'&&host==='workspace'&&order==='global-last')await page.screenshot({path:width===1280?'.generated/chat-mention-desktop.png':'.generated/chat-mention-mobile.png',fullPage:true});
   await page.close();
  }
  console.log(`PASS ${cases} sender/mention states: neutral sender labels inside bubbles and above photos, existing blue mentions preserved, production renderer and plain-text exclusion, desktop/phone/workspace/dock, 3 Simple palettes/Midnight, both CSS orders and readable mention contrast`);
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
