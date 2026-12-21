/* eslint-disable @typescript-eslint/no-require-imports -- Isolated synthetic preview of real admin components. */
const {build}=require('../lib/admin-fixture-esbuild.cjs'),http=require('node:http'),path=require('node:path'),fs=require('node:fs');
async function createPolicyPreview(){
 const root=path.resolve(__dirname,'../..');
 const cssDir=path.join(root,'.next/static/css');
 const globalCss=fs.existsSync(cssDir)?fs.readdirSync(cssDir).map(f=>fs.readFileSync(path.join(cssDir,f),'utf8')).find(css=>css.includes('tailwindcss')||css.includes('.text-sm{'))||'':'';
 const stamp=new Date().toISOString(),definitions=[
  ['WORK_ASSIGNED','Được giao công việc','Công việc',true,true,false,true,true],
  ['WORK_REMINDER','Đến giờ nhắc việc','Công việc',true,true,false,true,true],
  ['WORK_UPDATED','Công việc có cập nhật','Công việc',true,true,false,false,false],
  ['watch.image.submitted','Hình ảnh đang chờ duyệt','Media & đồng hồ',true,true,true,true,false],
  ['order.created','Tạo đơn hàng','Đơn hàng & giao nhận',true,true,true,false,false],
  ['technical_issue.vendor_report.submitted','Vendor báo hoàn tất · cần nghiệm thu','Kỹ thuật',true,true,true,true,false],
  ['payment.created','Tạo khoản thanh toán','Thanh toán',true,true,true,false,false],
  ['SYSTEM_STOREFRONT_FAILED','Website cần kiểm tra','Hệ thống',true,true,false,true,true],
 ];
 let data={userId:'preview-admin',rows:definitions.map(([eventKey,label,group,inboxSupported,pushSupported,zaloSupported,inboxEnabled,pushEnabled])=>({eventKey,label,group,inboxSupported,pushSupported,zaloSupported,inboxEnabled,pushEnabled,zaloEnabled:zaloSupported,recipientMode:'ELIGIBLE',roleNames:[],userIds:[],version:0,zaloRuleCount:zaloSupported?1:0})),roles:[{name:'ADMIN',label:'Admin'},{name:'SALE',label:'Bán hàng'},{name:'MEDIA',label:'Media'},{name:'TECHNICIAN',label:'Kỹ thuật'}],users:[{id:'11111111-1111-4111-8111-111111111111',name:'Vi'},{id:'22222222-2222-4222-8222-222222222222',name:'Đạt'}],archivedBefore:stamp,archiveVersion:1,activeUnread:3,archivedCount:482};
 const preferences=new Map();let fail=false;
 const built=await build({stdin:{resolveDir:root,loader:'tsx',contents:`import React,{useState} from'react';import{createRoot}from'react-dom/client';import{SystemIconLibrary}from './src/domains/shared/ui/icons/SystemIconLibrary';import SystemWorkspace from './src/domains/system/client/SystemWorkspace';import{systemEntries}from './src/domains/shared/ui/navigation/section-navigation';import{NotificationPolicyConsole}from'./src/domains/notification/ui/NotificationPolicyConsole';import{NotificationPreferencesDialog}from'./src/domains/notification/ui/NotificationPreferencesDialog';import './src/domains/shared/ui/admin-design-contract/AdminAppearance.css';document.documentElement.dataset.adminAppearance=new URLSearchParams(location.search).get('theme')==='dark'?'dark':'simple';import{ADMIN_DARK_COLORS}from'./src/domains/shared/ui/admin-design-contract/admin-ui.foundation';if(new URLSearchParams(location.search).get('theme')==='dark')for(const[k,v]of Object.entries(ADMIN_DARK_COLORS))document.documentElement.style.setProperty('--admin-color-'+k,v);function Preview(){const[open,setOpen]=useState(true);return new URLSearchParams(location.search).get('screen')==='user'?open?<NotificationPreferencesDialog userId="preview-admin" onClose={()=>setOpen(false)} onChanged={()=>{}}/>:<button onClick={()=>setOpen(true)}>Mở tùy chọn nhận thông báo</button>:<SystemWorkspace entries={systemEntries({roles:["ADMIN"],permissions:[]})} selected={location.pathname.includes("/icons")?"/admin/system/icons":"/admin/system/channels"}>{location.pathname.includes("/icons")?<SystemIconLibrary/>:<NotificationPolicyConsole embedded initialData={${JSON.stringify(data)}}/>}</SystemWorkspace>}createRoot(document.getElementById('root')).render(<Preview/>);`},bundle:true,write:false,format:'iife',jsx:'automatic',plugins:[{name:'preview-navigation',setup(b){b.onResolve({filter:/^next\/navigation$/},()=>({path:'navigation',namespace:'preview-navigation'}));b.onLoad({filter:/.*/,namespace:'preview-navigation'},()=>({contents:'export const useSearchParams=()=>new URLSearchParams(location.search);export const useRouter=()=>({replace:url=>location.assign(url),push:url=>location.assign(url)});'}));}}]});
 const self=()=>({userId:data.userId,archivedBefore:data.archivedBefore,rows:data.rows.filter(r=>r.inboxEnabled||r.pushEnabled).map(r=>({eventKey:r.eventKey,label:r.label,group:r.group,inboxSupported:r.inboxSupported,pushSupported:r.pushSupported,zaloSupported:r.zaloSupported,inboxEnabled:r.inboxEnabled,pushEnabled:r.pushEnabled,...preferences.get(r.eventKey)||{inboxMuted:false,pushMuted:false,version:0}}))});
 const server=http.createServer(async(req,res)=>{try{
  const url=new URL(req.url,'http://localhost'),json=(body,status=200)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(body));};
  if(url.pathname==='/ben/notification-badge-v1.png'){res.setHeader('Content-Type','image/png');return res.end(fs.readFileSync(path.join(root,'public/ben/notification-badge-v1.png')));}
  if(url.pathname==='/global.css'){res.setHeader('Content-Type','text/css');return res.end(globalCss);}
  if(url.pathname==='/app.js'){res.setHeader('Content-Type','text/javascript; charset=utf-8');return res.end(built.outputFiles.find(f=>f.path.endsWith('.js')).text);}
  if(url.pathname==='/__preview/failure'){fail=!fail;return json({fail});}
  if(url.pathname.startsWith('/api/')){
   if(req.method==='GET')return json(url.pathname.endsWith('notification-policy')?data:self());
   if(fail)return json({message:'Không thể lưu lúc này. Thiết lập trước đó vẫn được giữ.'},503);
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw||'{}');
   if(url.pathname.endsWith('notification-policy')){
    if(body.action==='archive'){if(body.input.version!==data.archiveVersion)return json({message:'Mốc lưu trữ đã thay đổi.'},409);data={...data,archiveVersion:data.archiveVersion+1,archivedBefore:new Date().toISOString(),archivedCount:data.archivedCount+data.activeUnread,activeUnread:0};return json({ok:true});}
    const row=data.rows.find(r=>r.eventKey===body.input.eventKey);if(!row||row.version!==body.input.version)return json({message:'Quy tắc đã thay đổi. Vui lòng tải lại.'},409);Object.assign(row,body.input,{version:row.version+1});return json({ok:true});
   }
   const before=preferences.get(body.eventKey);if((before?.version||0)!==body.version)return json({message:'Tùy chọn đã thay đổi.'},409);preferences.set(body.eventKey,{inboxMuted:body.inboxMuted,pushMuted:body.pushMuted,version:body.version+1});return json({...self(),unreadCount:2});
  }
  res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<!doctype html><html lang="vi"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Quy tắc thông báo · Preview</title><link rel="stylesheet" href="/global.css"><style>body{margin:0;background:var(--admin-color-canvas,#fff);color:var(--admin-color-text,#020617);font:14px Arial}*{box-sizing:border-box}.previewBar{display:flex;flex-wrap:wrap;gap:12px;align-items:center;padding:8px 16px;font:12px Arial;border-bottom:1px solid #e2e8f0}.previewBar a{color:inherit}.previewBar button{font:inherit}#root{max-width:1440px;margin:auto}</style><div class="previewBar">Dữ liệu mẫu · Không gửi thông báo thật <a href="/">Admin</a><a href="/?screen=user">User</a><a href="/admin/system/icons">Icon</a><a href="/?theme=dark">Midnight</a><button id="failure">Mô phỏng lỗi lưu</button></div><div id="root"></div><script src="/app.js"></script><script>document.getElementById("failure").onclick=async()=>{const r=await fetch("/__preview/failure",{method:"POST"});document.getElementById("failure").textContent=(await r.json()).fail?"Đang mô phỏng lỗi lưu":"Mô phỏng lỗi lưu"}</script></html>');
 }catch{res.writeHead(500);res.end('Preview unavailable');}});
 return server;
}
if(require.main===module)createPolicyPreview().then(server=>server.listen(Number(process.env.PORT||4087),'127.0.0.1',()=>console.log('Policy preview: http://127.0.0.1:'+Number(process.env.PORT||4087)+' · synthetic data only'))).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={createPolicyPreview};
