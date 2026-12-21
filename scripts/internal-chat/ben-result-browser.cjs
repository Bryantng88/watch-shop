/* eslint-disable @typescript-eslint/no-require-imports -- Real request-scoped UI, isolated HTTP only. */
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
(async()=>{
 const root=path.resolve(__dirname,'../..'),messageId='clicked-reply',review={kind:'ben-access',revision:1,token:'b'.repeat(64)};
 const draft={requestId:'11111111-1111-4111-8111-111111111111',revision:1,sourceMessageId:'22222222-2222-4222-8222-222222222222',userId:'c123456789012345678901234',name:'Người dùng mẫu',email:'fixture@example.com',hostname:'ben.vinticwatches.vn',snapshot:'a'.repeat(64),expiresAt:new Date(Date.now()+900000).toISOString()};
 const base={id:'exact-request',title:'Find watch glass',context:null,messages:[{id:'m1',role:'assistant',text:'Đã tạo việc tìm kính.'}],steps:[],tasks:[],approved:false,updatedAt:new Date().toISOString(),revision:1,runStatus:'NEEDS_INFO'};
 const entry=`import React from'react';import{createRoot}from'react-dom/client';import{ChatBenResult}from'./src/domains/internal-chat/ui/ChatBenResult';function App(){const[open,setOpen]=React.useState(true);return <><p>Cuộc trao đổi đang mở</p>{open&&<ChatBenResult messageId='${messageId}' onClose={()=>setOpen(false)}/>}</>}createRoot(document.getElementById('root')).render(<App/>);`;
 const built=await require('../lib/admin-fixture-esbuild.cjs').build({stdin:{contents:entry,loader:'tsx',resolveDir:root},bundle:true,write:false,format:'iife',jsx:'automatic'});
 let protectedMode=false,approved=false,deny=false,posts=0;const reads=[];
 const result=()=>({sourceText:'Tạo việc tìm kính cho chiếc Seiko xanh',conversation:protectedMode?{...base,messages:[{id:'m2',role:'assistant',text:'Kiểm tra đúng tài khoản trước khi cấp quyền.'}],...(approved?{benAccessJob:{draft,approvedBy:'fixture-admin',approvedAt:new Date().toISOString(),status:'SUCCEEDED',attempts:1,retryAt:new Date().toISOString()}}:{benAccessDraft:draft,pendingReview:review})}:base});
 const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/app.js'){res.setHeader('Content-Type','text/javascript');return res.end(built.outputFiles.find(f=>f.path.endsWith('.js')).text);}
  if(url.pathname==='/api/admin/internal-chat'){
   res.setHeader('Content-Type','application/json');
   if(deny){res.statusCode=403;return res.end(JSON.stringify({message:'Quyền xem đã thay đổi.'}));}
   if(req.method==='POST'){let raw='';for await(const chunk of req)raw+=chunk;const command=JSON.parse(raw);assert.equal(command.action,'benResult');assert.equal(command.messageId,messageId);assert.equal(command.text,'Xác nhận');assert.deepEqual(command.reviewApproval,review);assert.match(command.requestKey,/^[a-f0-9-]{36}$/);posts++;approved=true;return res.end(JSON.stringify(result()));}
   assert.equal(url.searchParams.get('benResult'),messageId,'read must use clicked reply, not latest assistant');reads.push(url.search);return res.end(JSON.stringify(result()));
  }
  res.setHeader('Content-Type','text/html;charset=utf-8');res.end(`<meta name='viewport' content='width=device-width,initial-scale=1'><style>body{margin:0;font:14px Arial;overflow-wrap:anywhere}button,textarea{font:inherit}${built.outputFiles.find(f=>f.path.endsWith('.css'))?.text||''}</style><main id='root'></main><script src='/app.js'></script>`);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const browser=await chromium.launch({args:['--no-sandbox']}),origin='http://127.0.0.1:'+server.address().port;
 try{
  for(const width of [320,390,1280]){
   protectedMode=false;approved=false;const page=await browser.newPage({viewport:{width,height:844}});await page.goto(origin);
   const panel=page.getByRole('dialog',{name:'Yêu cầu với Ben'});await panel.getByText('Đã tạo việc tìm kính.',{exact:true}).waitFor();assert.equal(await panel.getByRole('button',{name:/Duyệt|Xác nhận/}).count(),0,'routine results have no second approval');assert.equal(posts,0);assert.ok(!(await page.locator('body').innerText()).includes('Quản lý công việc'));
   assert.ok(await panel.evaluate(node=>node.scrollWidth<=node.clientWidth+1),'mobile sheet must fit viewport');await page.getByRole('button',{name:'Đóng hộp thoại',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});await page.getByText('Cuộc trao đổi đang mở',{exact:true}).waitFor();await page.close();
  }
  protectedMode=true;approved=false;const page=await browser.newPage({viewport:{width:390,height:844}});await page.goto(origin);const approve=page.getByRole('button',{name:'Xác nhận cấp quyền Ben',exact:true});await approve.waitFor();assert.equal(posts,0,'opening an Admin review never executes it');await approve.click();await page.getByText('Đã xác nhận quyền truy cập Ben.',{exact:true}).waitFor();assert.equal(posts,1);await page.close();
  deny=true;const denied=await browser.newPage();await denied.goto(origin);await denied.getByRole('alert').getByText('Quyền xem đã thay đổi.',{exact:true}).waitFor();assert.equal(await denied.getByText('fixture@example.com',{exact:false}).count(),0);await denied.close();assert.ok(reads.length>=4);
  console.log('PASS exact Ben result sheet: 320/390/1280, no routine approval, explicit bound Admin review, denied payload and no retired workspace/navigation');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
