/* eslint-disable @typescript-eslint/no-require-imports -- Browser regression for real field recipes and the CSS cascade. */
const fs = require('node:fs/promises');
const assert = require('node:assert/strict');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const postcss = require('postcss'), tailwind = require('tailwindcss');
const {build} = require('./lib/admin-fixture-esbuild.cjs');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const contract = 'src/domains/shared/ui/admin-design-contract/';
const output = '.generated/field-focus';

const fixture = `import React from 'react';import{createRoot}from'react-dom/client';
import{Input,Select,Textarea}from'./src/domains/watch/ui/edit/shared';
import{Input as SharedInput,Select as SharedSelect,Textarea as SharedTextarea}from'./src/domains/shared/ui/form/fields';
import{ADMIN_UI}from'./${contract}admin-ui.tokens';
import{AdminSearchField}from'./${contract}AdminSearchField';
import{AdminButton}from'./${contract}AdminButton';
import{ADMIN_SIMPLE_PALETTES,simplePaletteColors}from'./${contract}AdminSimplePalette';
import chat from './src/domains/internal-chat/ui/InternalChat.module.css';
import surface from './${contract}AdminChatSurface.module.css';
window.fieldFixture={palettes:ADMIN_SIMPLE_PALETTES,colors:simplePaletteColors};
const options=[{value:'classic',label:'Cổ điển'},{value:'sport',label:'Thể thao'}];
function Fields({prefix}){return <section className="fixture-fields">
<label>Model<Input id={prefix+'model'} placeholder="Seamaster / Datejust / Tank..."/></label>
<label>Reference<SharedInput id={prefix+'reference'} placeholder="Reference"/></label>
<label>Phong cách<Select id={prefix+'select'} options={options}/></label>
<label>Chất liệu<SharedSelect id={prefix+'shared-select'} options={options}/></label>
<label>Brand<AdminButton variant="contextual" id={prefix+'brand'} type="button" className="flex h-10 w-full items-center justify-between gap-2 border-0 border-b border-slate-200 bg-transparent px-0 text-left text-sm text-slate-900 outline-none transition hover:border-slate-400 focus-visible:border-blue-500 focus-visible:ring-0">Hamilton</AdminButton></label>
<label>Email<input id={prefix+'boxed'} className={ADMIN_UI.input+' h-10 w-full px-3'} placeholder="email@example.com"/></label>
<label>Ghi chú<Textarea id={prefix+'textarea'} rows={2}/></label>
<label>Mô tả<SharedTextarea id={prefix+'shared-textarea'} rows={2}/></label>
<div><span>Tìm đồng hồ</span><AdminSearchField id={prefix+'search'} aria-label="Tìm đồng hồ" placeholder="Tìm tên, mã tham chiếu..."/></div>
<div className={chat.root}><div className={chat.composer}><textarea id={prefix+'chat'} data-admin-composed-editor className={surface.composerEditor} rows={1} aria-label="Nội dung tin nhắn" placeholder="Nhắn vào Quản trị Vintic..."/></div></div>
<label>Native fallback<input id={prefix+'native'} aria-label="Native fallback"/></label>
<label><input id={prefix+'checkbox'} type="checkbox"/> Nhận thông báo</label>
<button id={prefix+'action'} type="button">Lưu</button>
<Input id={prefix+'disabled'} disabled value="Không thể sửa" readOnly/>
</section>}
createRoot(document.getElementById('root')).render(<main className="admin-ui"><p className="fixture-caption">Kiểm tra field · Dữ liệu mẫu</p><h1>Thông tin đồng hồ</h1><form onSubmit={e=>e.preventDefault()}><Fields prefix="form-"/></form><h2>Trình sửa trong panel</h2><Fields prefix="panel-"/></main>);`;

async function main() {
 await fs.mkdir(output,{recursive:true});
 await build({stdin:{contents:fixture,loader:'tsx',resolveDir:process.cwd()},bundle:true,platform:'browser',format:'iife',jsx:'automatic',outfile:output+'/fixture.js'});
 const cssRoot=process.env.ADMIN_FIELD_CSS_BASELINE;
 const globals=await fs.readFile(cssRoot?path.join(cssRoot,'globals.css'):'src/app/globals.css','utf8');
 const interactions=await fs.readFile(cssRoot?path.join(cssRoot,'AdminSimpleInteractions.css'):contract+'AdminSimpleInteractions.css','utf8');
 const appearance=await fs.readFile(contract+'AdminAppearance.css','utf8');
 const moduleCSS=await fs.readFile(output+'/fixture.css','utf8');
 const script=await fs.readFile(output+'/fixture.js','utf8');
 if(!cssRoot){
  const footer=JSON.parse(execFileSync('python',['-c',`import ast,json;from pathlib import Path;t=ast.parse(Path('scripts/generate-admin-interaction-adapter.py').read_text());print(json.dumps([n.args[0].value for n in ast.walk(t) if isinstance(n,ast.Call) and isinstance(n.func,ast.Attribute) and n.func.attr=='append' and n.args and isinstance(n.args[0],ast.Constant) and isinstance(n.args[0].value,str) and 'data-admin-composed-editor' in n.args[0].value]))`],{encoding:'utf8'}));
  assert.equal(footer.length,1);assert(interactions.endsWith(footer[0]+'\n'),'generated focus policy must match its generator exactly');
 }
 const compiled=(await postcss([tailwind({content:[{raw:fixture,extension:'tsx'},'src/domains/watch/ui/edit/shared.tsx','src/domains/shared/ui/form/fields.tsx',contract+'admin-ui.tokens.ts'],theme:{extend:{}},plugins:[]})]).process(globals,{from:'src/app/globals.css'})).css;
 const layout=`*{transition:none!important;animation:none!important}body{margin:0;background:var(--admin-color-canvas);color:var(--admin-color-text);font:14px/20px Arial}main{padding:24px}.fixture-caption{font-size:12px;color:var(--admin-color-muted)}h1,h2{font-size:18px;margin:20px 0}.fixture-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px 16px;margin-bottom:32px}.fixture-fields>label,.fixture-fields>div{min-width:0}.fixture-fields>label>input,.fixture-fields>label>textarea,.fixture-fields>label>select{display:block}#form-native,#panel-native{border:1px solid #94a3b8;width:100%}@media(max-width:600px){main{padding:16px}.fixture-fields{grid-template-columns:minmax(0,1fr)}}`;
 const browser=await chromium.launch({...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),headless:true,args:['--no-sandbox']});
 let cases=0;
 try {
  for(const mode of ['gray','blue','purple','dark'])for(const width of [1280,390])for(const order of ['global-first','global-last']){
   const page=await browser.newPage({viewport:{width,height:900}});page.setDefaultTimeout(5000);
   const errors=[];page.on('pageerror',error=>errors.push(error.message));
   await page.setContent('<div id="root"></div>');await page.addScriptTag({content:script});
   await page.evaluate(mode=>{
    const f=window.fieldFixture;document.documentElement.dataset.adminAppearance=mode==='dark'?'dark':'simple';document.documentElement.dataset.adminPalette=mode==='dark'?'gray':mode;
    const colors=mode==='dark'?{canvas:'#141c26',text:'#f1f5f9',body:'#d5dfed',muted:'#a4b2c5',softSurface:'#1c2735',divider:'#263447',controlBorder:'#40516a',link:'#93c5fd',focusRing:'#60a5fa'}:{canvas:'#fff',text:'#18283c',body:'#334155',muted:'#64748b',softSurface:'#f6f8fb',divider:'#dce4ee',controlBorder:'#cbd5e1',...f.colors(mode)};
    for(const [name,value]of Object.entries(colors))document.documentElement.style.setProperty('--admin-color-'+name,value);
   },mode);
   await page.addStyleTag({content:(order==='global-first'?compiled+appearance+interactions+moduleCSS:moduleCSS+compiled+appearance+interactions)+layout});
   assert.deepEqual(errors,[],'fixture must render the real controls without browser errors');
   const state=id=>page.locator('#'+id).evaluate(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return{outline:s.outlineStyle,outlineWidth:s.outlineWidth,top:s.borderTopWidth,right:s.borderRightWidth,bottom:s.borderBottomWidth,left:s.borderLeftWidth,color:s.borderBottomColor,shadow:s.boxShadow,width:r.width,height:r.height};});
   const focused=async id=>{await page.locator('#'+id).focus();assert.equal(await page.locator('#'+id).evaluate(e=>e.matches(':focus-visible')),true);return state(id);};
   for(const prefix of ['form-','panel-']){
    for(const field of ['model','reference','select','shared-select','brand']){
     const id=prefix+field,idle=await state(id),active=await focused(id);
     assert.equal(active.outline,'none',`${mode}/${width}/${order}/${id}: no extra rectangle`);
     assert.equal(active.top,'0px');assert.equal(active.left,'0px');assert.equal(active.right,'0px');assert.equal(active.bottom,'1px');
     assert(active.shadow.includes('inset'),'underline has its own second focus pixel');assert.notEqual(active.color,idle.color,'focus line remains distinguishable');
     assert.equal(active.width,idle.width);assert.equal(active.height,idle.height,'focus must not move surrounding fields');
     await page.locator('#'+id).blur();assert.equal((await state(id)).shadow,'none');cases++;
    }
    for(const field of ['boxed','textarea','shared-textarea']){
     const id=prefix+field,idle=await state(id),active=await focused(id);
     assert(['none','solid'].includes(active.outline),JSON.stringify({mode,id,active}));
     const outlineColor=await page.locator('#'+id).evaluate(e=>getComputedStyle(e).outlineColor);
     assert(active.outline==='none'||outlineColor==='rgba(0, 0, 0, 0)'||await page.locator('#'+id).evaluate(e=>getComputedStyle(e).outlineStyle==='none'),`${id}: no forced outer outline`);
     assert.equal(active.top,'1px');assert.equal(active.width,idle.width);assert.equal(active.height,idle.height);assert.notEqual(active.shadow,'none','boxed recipe retains focus ring');cases++;
    }
    for(const field of ['search','chat']){
     const active=await focused(prefix+field);assert.equal(active.top,'0px');assert.equal(active.outlineWidth,'0px');assert.equal(active.shadow,'none','composed field has no inner focus ring');
     const outer=await page.locator('#'+prefix+field).evaluate(e=>{const s=getComputedStyle(e.parentElement);return{outline:s.outlineStyle,color:s.borderTopColor};});
     assert(field==='search'?outer.outline==='solid':outer.color!=='rgba(0, 0, 0, 0)');cases++;
    }
    const native=await focused(prefix+'native');assert(native.outline!=='none'||native.shadow!=='none','unstyled inputs retain native or legacy form focus');
    if(mode!=='dark')for(const field of ['action','checkbox']){const active=await focused(prefix+field);assert.equal(active.outline,'solid');assert.equal(active.outlineWidth,'2px','actions/checks retain shared keyboard outline');}
    await page.locator('#'+prefix+'model').fill('Hamilton Tank');await page.keyboard.press('Tab');assert.equal(await page.locator('#'+prefix+'reference').evaluate(e=>e===document.activeElement),true,'Tab order stays intact');
    assert.equal(await page.locator('#'+prefix+'disabled').isDisabled(),true);
   }
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'fields must fit phone and desktop');
   if(mode==='gray'&&order==='global-last'){
    await page.locator('#form-model').click();assert.equal((await state('form-model')).outline,'none','pointer input has no extra outline');
    await page.screenshot({path:output+(width===1280?'/desktop.png':'/mobile.png'),fullPage:true});
   }
   await page.close();
  }
  console.log(`PASS ${cases} field states: real Watch/shared inputs, selects, textareas, boxed token, search/chat; desktop/phone, 3 Simple palettes/Dark, inside/outside form, both stylesheet orders, keyboard/pointer and native fallback`);
 } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
