/* eslint-disable @typescript-eslint/no-require-imports -- Real CSS cascade and browser focus regression. */
const fs=require('node:fs/promises'),assert=require('node:assert/strict'),{build}=require('esbuild'),{chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const root='src/domains/shared/ui/admin-design-contract/';
(async()=>{
 await fs.mkdir('.generated/composer-focus',{recursive:true});
 await build({stdin:{contents:`import chat from './src/domains/internal-chat/ui/InternalChat.module.css';import surface from './${root}AdminChatSurface.module.css';import{ADMIN_SIMPLE_PALETTES}from'./${root}AdminSimplePalette';window.composerFixture={chat,surface,palettes:ADMIN_SIMPLE_PALETTES};`,loader:'js',resolveDir:process.cwd()},bundle:true,platform:'browser',format:'iife',outfile:'.generated/composer-focus/fixture.js'});
 const moduleCSS=await fs.readFile('.generated/composer-focus/fixture.css','utf8'),script=await fs.readFile('.generated/composer-focus/fixture.js','utf8');
 const globals=await fs.readFile('src/app/globals.css','utf8'),appearance=await fs.readFile(root+'AdminAppearance.css','utf8'),interactions=await fs.readFile(root+'AdminSimpleInteractions.css','utf8');
 const oldInteractions=interactions.replace(/:not\(:where\(\[data-admin-topbar\] \*,\[data-admin-preserve-colors\] \*,\[data-admin-composed-editor\].*?\)\):not\(:disabled\)/, ':not(:where([data-admin-topbar] *,[data-admin-preserve-colors] *)):not(:disabled)');
 assert.notEqual(oldInteractions,interactions,'fixture must reproduce the old generic focus selector');
 const footer=JSON.parse(require('node:child_process').execFileSync('python',['-c',`import ast,json;from pathlib import Path;t=ast.parse(Path('scripts/generate-admin-interaction-adapter.py').read_text());print(json.dumps([n.args[0].value for n in ast.walk(t) if isinstance(n,ast.Call) and isinstance(n.func,ast.Attribute) and n.func.attr=='append' and n.args and isinstance(n.args[0],ast.Constant) and isinstance(n.args[0].value,str) and 'data-admin-composed-editor' in n.args[0].value]))`],{encoding:'utf8'}));
 assert.equal(footer.length,1);const generatedFocus=footer[0].split('\n').find(line=>line.includes(':is(a,button,input,textarea')&&line.includes(':focus-visible'));assert(interactions.includes(generatedFocus),'generator must retain the composed-editor focus exception');
 assert((await fs.readFile('src/domains/internal-chat/ui/InternalChatPanel.tsx','utf8')).includes('data-admin-composed-editor'));

 const browser=await chromium.launch({...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),headless:true,args:['--no-sandbox']});let cases=0;
 try{
  for(const mode of ['gray','blue','purple','dark'])for(const width of [1280,390])for(const host of ['workspace','dock'])for(const order of ['global-last','global-first']){
   const page=await browser.newPage({viewport:{width,height:820}});await page.setContent('<style>*{transition:none!important;animation:none!important}</style><div id="root"></div>');await page.addScriptTag({content:script});
   await page.evaluate(({mode,host})=>{
    const{chat:c,surface:s,palettes}=window.composerFixture,p=palettes[mode]||palettes.gray;
    const colors=mode==='dark'?{canvas:'#141c26',text:'#f1f5f9',muted:'#a4b2c5',softSurface:'#1c2735',divider:'#263447',controlBorder:'#40516a',link:'#93c5fd',focusRing:'#60a5fa'}:{canvas:'#fff',text:'#18283c',muted:'#64748b',softSurface:'#f6f8fb',divider:'#dce4ee',controlBorder:'#cbd5e1',link:p.accent,focusRing:p.ring};
    document.documentElement.dataset.adminAppearance=mode==='dark'?'dark':'simple';document.documentElement.dataset.adminPalette=mode==='dark'?'gray':mode;for(const[key,value]of Object.entries(colors))document.documentElement.style.setProperty('--admin-color-'+key,value);
    document.body.style.margin='16px';document.body.style.background=colors.canvas;
    const composer=(id,reply)=>`<div class="${c.composer}">${reply?`<div class="${c.quote} ${c.composeQuote}"><b>Trả lời Long</b><p>@Đạt nay có qua không</p><button type="button" aria-label="Bỏ trả lời">×</button></div>`:''}<textarea id="${id}" class="${s.composerEditor}" data-admin-composed-editor rows="1" aria-label="Nội dung tin nhắn" placeholder="Nhắn vào Quản trị Vintic…"></textarea></div>`;
    const content=(prefix)=>`<section class="${c.root} ${host==='workspace'?c.workspaceChat:c.dock}">${composer(prefix+'reply',true)}${composer(prefix+'normal',false)}</section>`;
    document.getElementById('root').innerHTML=`<div class="admin-ui"><form>${content('form-')}<label>Bình thường<input id="ordinary-input"/><textarea id="ordinary-textarea"></textarea></label></form>${content('outside-')}</div>`;
    return {colors};
   },{mode,host});
   const style=await page.addStyleTag({content:order==='global-last'?moduleCSS+globals+appearance+interactions:globals+appearance+interactions+moduleCSS});
   const state=async id=>page.locator('#'+id).evaluate(e=>{const s=getComputedStyle(e);return{border:s.borderTopWidth,outline:s.outlineWidth,outlineStyle:s.outlineStyle,shadow:s.boxShadow,background:s.backgroundColor,color:s.color}});
   const ordinary={};for(const id of ['ordinary-input','ordinary-textarea']){await page.locator('#'+id).focus();ordinary[id]=await state(id);assert(ordinary[id].shadow!=='none'||ordinary[id].outlineStyle!=='none','ordinary fields retain native/form focus');}
   await style.evaluate((e,content)=>{e.textContent=content},order==='global-last'?moduleCSS+globals+appearance+oldInteractions:globals+appearance+oldInteractions+moduleCSS);
   await page.locator('#form-reply').focus();const old=await state('form-reply');if(mode!=='dark')assert(Number.parseFloat(old.outline)>0,'pre-fix Simple focus must reproduce the inner outline');
   await style.evaluate((e,content)=>{e.textContent=content},order==='global-last'?moduleCSS+globals+appearance+interactions:globals+appearance+interactions+moduleCSS);
   for(const id of ['form-reply','form-normal','outside-reply','outside-normal']){
    await page.locator('#'+id).blur();const idle=await state(id);assert.equal(idle.border,'0px');assert.equal(idle.outline,'0px');
    const before=await page.locator('#'+id).evaluate(e=>getComputedStyle(e.parentElement).borderTopColor);
    await page.locator('#'+id).focus();const focused=await state(id);assert.equal(focused.border,'0px');assert.equal(focused.outline,'0px');assert.equal(focused.shadow,'none');assert.equal(focused.background,'rgba(0, 0, 0, 0)');
    const outer=await page.locator('#'+id).evaluate(e=>{const s=getComputedStyle(e.parentElement);return{width:s.borderTopWidth,color:s.borderTopColor}});assert.equal(outer.width,'1px');assert.notEqual(outer.color,before,'outer composer must retain a visible focus indicator');cases++;
   }
   for(const id of ['ordinary-input','ordinary-textarea']){await page.locator('#'+id).focus();assert.deepEqual(await state(id),ordinary[id],'ordinary field focus must remain unchanged');}
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'composer must not cause horizontal overflow');
   if(mode==='gray'&&width===1280&&host==='workspace'&&order==='global-last'){await page.locator('#form-reply').focus();await page.screenshot({path:'.generated/composer-focus/desktop-reply.png',fullPage:true});}
   await page.close();
  }
  console.log(`PASS ${cases} composer states: reply/plain, workspace/dock, inside/outside form, desktop/phone, 3 Simple palettes/Dark, both stylesheet orders; ordinary fields and outer focus preserved`);
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
