/* eslint-disable @typescript-eslint/no-require-imports -- Real profile UI with isolated HTTP responses. */
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const esbuild=require('./lib/admin-fixture-esbuild.cjs'),{chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
(async()=>{
 const root=path.resolve(__dirname,'..');
 const entry=`import React from 'react';import{createRoot}from'react-dom/client';import Profile from './src/domains/service/ui/vendor-portal/VendorProfileWorkspace';
 window.__profile={username:'vendor-ti',name:'Tí',email:'',phone:'',bankName:'',bankAcc:'',avatarUrl:null,userVersion:'2026-12-11T00:00:00.000Z',vendorVersion:'2026-12-11T00:00:00.000Z',banks:['Test Bank']};window.__requests=[];
 window.fetch=async(url,options={})=>{if(!options.method)return Response.json({profile:window.__profile});const body=JSON.parse(options.body);window.__requests.push({url,method:options.method,body});if(window.__fail)return Response.json({message:'Email đã được sử dụng.'},{status:409});if(url.endsWith('/password'))return Response.json({ok:true});window.__profile={...window.__profile,...body,...(body.avatar!==undefined?{avatarUrl:body.avatar}:{})};return Response.json({profile:window.__profile});};
 createRoot(document.getElementById('root')).render(<Profile initial={window.__profile}/>);`;
 const bundle=await esbuild.build({stdin:{contents:entry,resolveDir:root,loader:'tsx'},bundle:true,jsx:'automatic',format:'iife',write:false});
 const js=bundle.outputFiles.find(f=>f.path.endsWith('.js')).text;
 const css=(await require('postcss')([require('tailwindcss')({...require(path.join(root,'tailwind.config.js')),content:[path.join(root,'src/domains/service/ui/vendor-portal/*.tsx'),path.join(root,'src/domains/shared/ui/admin-design-contract/*.tsx')]})]).process('@tailwind base;@tailwind components;@tailwind utilities;',{from:undefined})).css;
 const server=http.createServer((_,res)=>{res.setHeader('content-type','text/html;charset=utf-8');res.end('<meta name="viewport" content="width=device-width"><style>'+css+'</style><div id="root"></div><script>'+js+'</script>');});
 await new Promise(r=>server.listen(Number(process.env.VENDOR_PROFILE_PREVIEW_PORT||0),'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 if(process.env.VENDOR_PROFILE_PREVIEW_PORT){console.log('Vendor profile local preview: '+url);return;}
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const width of [390,1440]){
   await page.setViewportSize({width,height:1000});await page.goto(url);
   await page.getByLabel('Số điện thoại',{exact:true}).fill('0901234567');await page.getByLabel('Email',{exact:true}).fill('vendor@example.test');await page.getByLabel('Ngân hàng',{exact:true}).selectOption('Test Bank');await page.getByLabel('Số tài khoản',{exact:true}).fill('0012345678');
   assert(await page.getByRole('button',{name:'Đổi mật khẩu',exact:true}).isDisabled(),'save profile draft before password');
   await page.getByLabel('Ảnh đại diện',{exact:true}).setInputFiles({name:'avatar.png',mimeType:'image/png',buffer:await require('sharp')({create:{width:40,height:40,channels:3,background:'#335588'}}).png().toBuffer()});
   await page.getByRole('button',{name:'Bỏ ảnh',exact:true}).waitFor();await page.getByRole('button',{name:'Lưu hồ sơ',exact:true}).click();await page.getByRole('status').filter({hasText:'Đã lưu hồ sơ.'}).waitFor();
   const saved=await page.evaluate(()=>window.__requests[0]);assert.equal(saved.method,'PATCH');assert.equal(saved.body.bankAcc,'0012345678');assert(saved.body.avatar.startsWith('data:image/jpeg;base64,'));assert(!('vendorId'in saved.body));assert(!('password'in saved.body));
   await page.getByLabel('Mật khẩu hiện tại',{exact:true}).fill('old-pass');await page.getByLabel('Mật khẩu mới',{exact:true}).fill('123456');await page.getByLabel('Nhập lại mật khẩu mới',{exact:true}).fill('654321');await page.getByRole('button',{name:'Đổi mật khẩu',exact:true}).click();await page.getByRole('alert').filter({hasText:'Hai mật khẩu mới chưa khớp.'}).waitFor();assert.equal(await page.evaluate(()=>window.__requests.length),1);
   await page.getByLabel('Mật khẩu mới',{exact:true}).fill('12345');await page.getByLabel('Nhập lại mật khẩu mới',{exact:true}).fill('12345');await page.getByRole('button',{name:'Đổi mật khẩu',exact:true}).click();assert.equal(await page.evaluate(()=>window.__requests.length),1,'five characters blocked before request');
   await page.getByLabel('Mật khẩu mới',{exact:true}).fill('123456');await page.getByLabel('Nhập lại mật khẩu mới',{exact:true}).fill('123456');await page.getByRole('button',{name:'Đổi mật khẩu',exact:true}).click();await page.getByRole('status').filter({hasText:'Đã đổi mật khẩu.'}).waitFor();assert.equal(await page.getByLabel('Mật khẩu hiện tại',{exact:true}).inputValue(),'');
   const password=await page.evaluate(()=>window.__requests.at(-1));assert.equal(password.url,'/api/vendor/profile/password');assert.equal(password.body.password,'123456');
   await page.evaluate(()=>window.__fail=true);await page.getByLabel('Số điện thoại',{exact:true}).fill('0909999999');await page.getByRole('button',{name:'Lưu hồ sơ',exact:true}).click();await page.getByRole('alert').filter({hasText:'Email đã được sử dụng.'}).waitFor();assert.equal(await page.getByLabel('Số điện thoại',{exact:true}).inputValue(),'0909999999','server failure keeps draft');
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no mobile overflow');
   if(process.env.VENDOR_PROFILE_SCREENSHOTS){await fs.mkdir(process.env.VENDOR_PROFILE_SCREENSHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.VENDOR_PROFILE_SCREENSHOTS,'vendor-profile-'+width+'.png'),fullPage:true});}
  }
  assert.deepEqual(errors,[]);console.log('Vendor profile mobile/desktop, avatar selection, contact/bank save, failure draft retention, password confirmation and six-character minimum passed.');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
