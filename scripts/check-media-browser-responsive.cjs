/* eslint-disable @typescript-eslint/no-require-imports -- Actual picker with synthetic NAS responses. */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
async function fixture(){
 const root=path.resolve(__dirname,'..');
 const built=await require('esbuild').build({stdin:{contents:`import React from 'react';import {createRoot} from 'react-dom/client';import Picker from './src/components/media/MediaBrowserDialog';import {AdminButtonProvider} from './src/domains/shared/ui/admin-design-contract/AdminButton';function App(){const [open,setOpen]=React.useState(true);return <AdminButtonProvider><div style={{height:2000}}>Underlying media editor</div><Picker open={open} onClose={()=>{setOpen(false);window.closedPicker=true}} profile="edit" audienceSegment="MEN" selectionMode="multiple" enableRecycle maxSelection={location.search.includes('cover')?1:2} selectedKeys={location.search.includes('cover')?['canonical-draft-outside-folder.png']:[]} disabledKeys={['media/men/edit/watch-0.jpg']} contextImage={{title:'Waltham dây lụa tự động',subtitle:'Ảnh đại diện INLINE của watch hiện tại'}} onSubmit={keys=>window.confirmed=keys}/></AdminButtonProvider>}createRoot(document.getElementById('root')).render(<App/>);`,resolveDir:root,loader:'tsx'},bundle:true,write:false,outfile:'picker.js',format:'iife',define:{'process.env.NODE_ENV':'"production"'}});
 const css=(await require('postcss')([require('tailwindcss')({...require('../tailwind.config.js'),content:[path.join(root,'src/**/*.{ts,tsx}')]} )]).process(await fs.readFile(path.join(root,'src/app/globals.css'),'utf8'),{from:undefined})).css+built.outputFiles.find(f=>f.path.endsWith('.css')).text;
 return {js:built.outputFiles.find(f=>f.path.endsWith('.js')).text,css};
}
async function main(){
 const {js,css}=await fixture();const thumb='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#e2e8f0"/><circle cx="100" cy="100" r="58" fill="#fff" stroke="#64748b" stroke-width="8"/><path d="M100 57v43l30 20" fill="none" stroke="#0f172a" stroke-width="6"/></svg>');
 const server=http.createServer((req,res)=>{if(req.url.startsWith('/api/media/browse')){res.setHeader('content-type','application/json');const more=new URL(req.url,'http://fixture').searchParams.has('cursor');res.end(JSON.stringify({folders:[],files:Array.from({length:more?12:60},(_,i)=>({key:`media/men/edit/watch-${i+(more?60:0)}.jpg`,url:thumb,thumbnailUrl:thumb})),hasMore:!more,nextCursor:more?null:'page2'}));return;}res.setHeader('content-type','text/html');res.end(`<meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${css}</style><div id="root"></div><script>${js.replace(/<\/script/gi,'<\\/script')}</script>`);});
 await new Promise(resolve=>server.listen(process.env.MEDIA_BROWSER_PREVIEW_PORT?Number(process.env.MEDIA_BROWSER_PREVIEW_PORT):0,'0.0.0.0',resolve));
 if(process.env.MEDIA_BROWSER_PREVIEW_PORT){console.log('Picker sample preview port '+server.address().port);return;}
 const browser=await chromium.launch({...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
 try{for(const [width,height] of [[320,568],[390,844],[844,390],[1024,540],[1440,900]]){
 const page=await browser.newPage({viewport:{width,height},isMobile:width<1100,hasTouch:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port);const dialog=page.getByRole('dialog');await dialog.locator('img').first().waitFor();
 const scroll=page.locator('[data-media-grid-scroll]'),box=await scroll.boundingBox();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal page overflow');assert.ok(box.y>=0&&box.y+box.height<=height,'grid stays inside viewport');
 if(width<768||height<=600)assert.ok(box.height>=height*(width>=640&&height<=600?.55:.45),`grid gets most of viewport ${width}x${height}: ${box.height}`);
 assert.equal(await page.evaluate(()=>document.body.style.overflow),'hidden');
 const images=dialog.locator('button').filter({has:page.locator('img')});assert.equal(await images.count(),60);assert.ok(await images.first().isDisabled());await images.nth(1).click();await images.nth(2).click();await images.nth(3).click();await page.getByText('Đã chọn 2 ảnh.',{exact:true}).waitFor();
 const submit=dialog.getByRole('button',{name:'Xác nhận ảnh đã chọn',exact:true}).last();await submit.click();assert.deepEqual(await page.evaluate(()=>window.confirmed),['media/men/edit/watch-1.jpg','media/men/edit/watch-2.jpg']);
 if(width<768||height<=600){await dialog.locator('summary').click();assert.ok(await dialog.locator('details[open] > div').isVisible());assert.ok((await dialog.locator('details[open] > div').textContent()).includes('Chọn nhiều ảnh từ thư viện.'));await dialog.locator('summary').click();}
 await scroll.evaluate(el=>el.scrollTop=el.scrollHeight);await page.waitForFunction(()=>document.querySelectorAll('[data-media-grid-scroll] img').length===72);assert.equal(await page.evaluate(()=>window.scrollY),0);assert.ok(await submit.isVisible());assert.deepEqual(errors,[]);
 await scroll.evaluate(el=>el.scrollTop=0);
 if(process.env.MEDIA_BROWSER_SHOTS){await fs.mkdir(process.env.MEDIA_BROWSER_SHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.MEDIA_BROWSER_SHOTS,`picker-${width}x${height}.png`)});}
 await dialog.getByRole('button',{name:'Đóng thư viện',exact:true}).click();assert.equal(await page.evaluate(()=>document.body.style.overflow),'');await page.close();
 }
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.goto('http://127.0.0.1:'+server.address().port+'/?cover');
 const dialog=page.getByRole('dialog'),images=dialog.locator('button').filter({has:page.locator('img')});
 await images.nth(1).waitFor();await images.nth(1).click();
 await dialog.getByRole('button',{name:'Xác nhận ảnh đã chọn',exact:true}).last().click();
 assert.deepEqual(await page.evaluate(()=>window.confirmed),['media/men/edit/watch-1.jpg'],'replace invisible canonical draft');
 await images.nth(2).click();await dialog.getByRole('button',{name:'Xác nhận ảnh đã chọn',exact:true}).last().click();
 assert.deepEqual(await page.evaluate(()=>window.confirmed),['media/men/edit/watch-2.jpg'],'replace an already selected source');
 await images.nth(2).click();assert.ok(await dialog.getByRole('button',{name:'Xác nhận ảnh đã chọn',exact:true}).last().isDisabled(),'selected image can still be deselected');
 await page.close();
 console.log('PASS media picker at 320/390 portrait, 844/1024 landscape and desktop: grid space, no overflow, selection cap/disabled/order, confirmation, scroll isolation and close');}
 finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
}
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1});
module.exports={fixture};
